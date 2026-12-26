import type * as THREE from 'three';
import type { LatLng, PackagePalette, PieceShape } from '../data/seasonPackages';

/**
 * Adornos del paquete de temporada en la ciudad estilizada (#212, propuesta T del #445): líneas finas
 * en oro y focos como puntos con halo suave, sobre el mapa de siempre. No cambia la luz ni la hora de
 * la escena: de día se ven las líneas doradas y de noche brillan los focos.
 *
 * La geometría sale de funciones puras (probadas en seasonPieces.test.ts); la clase solo la vuelve
 * dos mallas de three.js: una de puntos y una de segmentos.
 */

type Three = typeof THREE;
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}
type Project = (lat: number, lng: number) => { x: number; z: number };
type Height = (x: number, z: number) => number;

/** Oro y luz de «Cantera y oro», por si el paquete no trae paleta. */
const DEFAULT_PALETTE: Pick<PackagePalette, 'gold' | 'light'> = { gold: '#C9A45C', light: '#E8CF95' };

/** Arcos del túnel: cada tantos metros, con este medio ancho de calle y esta altura. */
export const TUNNEL_STEP_M = 14;
const ARCH_HALF_WIDTH_M = 4.5;
const ARCH_POST_M = 4;
const ARCH_RISE_M = 2.5;
const ARCH_LIGHTS = 13;
/** Cortinas: una tira de focos cada tantos metros, colgada de este alto. */
const CURTAIN_STEP_M = 10;
const CURTAIN_TOP_M = 8;
const CURTAIN_LIGHTS = 7;

export interface PieceGeometry {
  /** Focos chicos. */
  lights: Vec3[];
  /** Focos grandes (la estrella del árbol). */
  stars: Vec3[];
  /** Pares de puntos: cada par es un segmento dorado. */
  lines: Vec3[];
}

const empty = (): PieceGeometry => ({ lights: [], stars: [], lines: [] });

function merge(into: PieceGeometry, more: PieceGeometry): PieceGeometry {
  into.lights.push(...more.lights);
  into.stars.push(...more.stars);
  into.lines.push(...more.lines);
  return into;
}

/** Puntos cada `stepM` metros a lo largo de una línea local, con su rumbo (radianes en el plano xz). */
export function sampleAlong(path: Array<{ x: number; z: number }>, stepM: number): Array<{ x: number; z: number; angle: number }> {
  const out: Array<{ x: number; z: number; angle: number }> = [];
  let next = stepM / 2;
  let walked = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (!len) continue;
    const angle = Math.atan2(b.z - a.z, b.x - a.x);
    while (next <= walked + len) {
      const f = (next - walked) / len;
      out.push({ x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, angle });
      next += stepM;
    }
    walked += len;
  }
  return out;
}

/** Árbol de luces: dos espirales de focos sobre un cono de líneas doradas y una estrella arriba. */
export function treeGeometry(base: Vec3, heightM: number): PieceGeometry {
  const g = empty();
  const radius = heightM * 0.28;
  const turns = 6;
  const perStrand = Math.max(40, Math.round(heightM * 5));
  for (const phase of [0, Math.PI]) {
    for (let i = 0; i < perStrand; i++) {
      const t = i / perStrand;
      const a = phase + t * turns * Math.PI * 2;
      const r = radius * (1 - t);
      g.lights.push({ x: base.x + Math.cos(a) * r, y: base.y + t * heightM, z: base.z + Math.sin(a) * r });
    }
  }
  const apex = { x: base.x, y: base.y + heightM, z: base.z };
  const ribs = 8;
  for (let i = 0; i < ribs; i++) {
    const a = (i / ribs) * Math.PI * 2;
    const b = ((i + 1) / ribs) * Math.PI * 2;
    const p = { x: base.x + Math.cos(a) * radius, y: base.y, z: base.z + Math.sin(a) * radius };
    const q = { x: base.x + Math.cos(b) * radius, y: base.y, z: base.z + Math.sin(b) * radius };
    g.lines.push(p, apex, p, q);
  }
  g.stars.push({ x: apex.x, y: apex.y + 1, z: apex.z });
  return g;
}

/**
 * Un arco que cruza la calle en `center`; `angle` es el rumbo de la calle, así el arco queda de lado
 * a lado. Dos postes y una curva de focos.
 */
export function archGeometry(center: Vec3, angle: number): PieceGeometry {
  const g = empty();
  // Perpendicular a la calle en el plano xz.
  const px = -Math.sin(angle);
  const pz = Math.cos(angle);
  const at = (s: number, y: number): Vec3 => ({ x: center.x + px * s, y, z: center.z + pz * s });
  const top = center.y + ARCH_POST_M;
  g.lines.push(at(-ARCH_HALF_WIDTH_M, center.y), at(-ARCH_HALF_WIDTH_M, top));
  g.lines.push(at(ARCH_HALF_WIDTH_M, center.y), at(ARCH_HALF_WIDTH_M, top));
  let prev: Vec3 | null = null;
  for (let i = 0; i < ARCH_LIGHTS; i++) {
    const a = (i / (ARCH_LIGHTS - 1)) * Math.PI;
    const p = at(-Math.cos(a) * ARCH_HALF_WIDTH_M, top + Math.sin(a) * ARCH_RISE_M);
    g.lights.push(p);
    if (prev) g.lines.push(prev, p);
    prev = p;
  }
  return g;
}

/** Contorno de focos sobre postes bajos alrededor de un punto (zona). */
export function ringGeometry(center: Vec3, radiusM: number, height: Height): PieceGeometry {
  const g = empty();
  const count = Math.max(24, Math.round((radiusM * Math.PI * 2) / 2.5));
  let prev: Vec3 | null = null;
  let first: Vec3 | null = null;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const x = center.x + Math.cos(a) * radiusM;
    const z = center.z + Math.sin(a) * radiusM;
    const p = { x, y: height(x, z) + 2.2, z };
    g.lights.push(p);
    if (prev) g.lines.push(prev, p);
    prev = p;
    first ??= p;
  }
  if (prev && first) g.lines.push(prev, first);
  return g;
}

/** Cortinas: tiras verticales de focos colgadas a un lado de la calle. */
export function curtainGeometry(path: Array<{ x: number; z: number }>, height: Height): PieceGeometry {
  const g = empty();
  for (const s of sampleAlong(path, CURTAIN_STEP_M)) {
    const x = s.x - Math.sin(s.angle) * ARCH_HALF_WIDTH_M;
    const z = s.z + Math.cos(s.angle) * ARCH_HALF_WIDTH_M;
    const y0 = height(x, z);
    const topP = { x, y: y0 + CURTAIN_TOP_M, z };
    for (let i = 0; i < CURTAIN_LIGHTS; i++) g.lights.push({ x, y: y0 + CURTAIN_TOP_M - i * 0.8, z });
    g.lines.push(topP, { x, y: y0 + CURTAIN_TOP_M - (CURTAIN_LIGHTS - 1) * 0.8, z });
  }
  return g;
}

/** Toda la geometría de las formas, en coordenadas de la escena. */
export function piecesGeometry(shapes: PieceShape[], project: Project, height: Height): PieceGeometry {
  const local = (p: LatLng): Vec3 => {
    const { x, z } = project(p.lat, p.lng);
    return { x, y: height(x, z), z };
  };
  const out = empty();
  for (const shape of shapes) {
    switch (shape.kind) {
      case 'arbol':
        merge(out, treeGeometry(local(shape.at), shape.heightM));
        break;
      case 'arco':
        merge(out, archGeometry(local(shape.at), 0));
        break;
      case 'zona':
        merge(out, ringGeometry(local(shape.at), shape.radiusM, height));
        break;
      case 'tunel':
        for (const path of shape.paths) {
          for (const s of sampleAlong(path.map((p) => project(p.lat, p.lng)), TUNNEL_STEP_M)) {
            merge(out, archGeometry({ x: s.x, y: height(s.x, s.z), z: s.z }, s.angle));
          }
        }
        break;
      case 'cascada':
        for (const path of shape.paths) merge(out, curtainGeometry(path.map((p) => project(p.lat, p.lng)), height));
        break;
    }
  }
  return out;
}

/** Halo suave de un foco: centro casi blanco, luz del paquete y borde transparente. */
function glowTexture(T: Three, light: string): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, '#FFFBEA');
    g.addColorStop(0.25, light);
    g.addColorStop(0.55, `${light}66`);
    g.addColorStop(1, `${light}00`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

export class SeasonPieces {
  readonly group: THREE.Group;
  private readonly disposables: Array<{ dispose(): void }> = [];

  constructor(T: Three, shapes: PieceShape[], palette: Partial<PackagePalette> | undefined, project: Project, height: Height) {
    const gold = palette?.gold ?? DEFAULT_PALETTE.gold;
    const light = palette?.light ?? DEFAULT_PALETTE.light;
    const geo = piecesGeometry(shapes, project, height);
    this.group = new T.Group();
    this.group.name = 'season-pieces';
    const flat = (pts: Vec3[]) => new T.Float32BufferAttribute(pts.flatMap((p) => [p.x, p.y, p.z]), 3);
    if (geo.lines.length) {
      const g = new T.BufferGeometry();
      g.setAttribute('position', flat(geo.lines));
      const m = new T.LineBasicMaterial({ color: gold, transparent: true, opacity: 0.9 });
      this.group.add(new T.LineSegments(g, m));
      this.disposables.push(g, m);
    }
    const texture = glowTexture(T, light);
    this.disposables.push(texture);
    for (const [pts, size] of [
      [geo.lights, 2.2],
      [geo.stars, 6],
    ] as const) {
      if (!pts.length) continue;
      const g = new T.BufferGeometry();
      g.setAttribute('position', flat(pts));
      const m = new T.PointsMaterial({ size, map: texture, transparent: true, depthWrite: false, sizeAttenuation: true });
      const points = new T.Points(g, m);
      points.renderOrder = 2;
      this.group.add(points);
      this.disposables.push(g, m);
    }
  }

  dispose(): void {
    this.group.removeFromParent();
    this.disposables.forEach((d) => d.dispose());
  }
}
