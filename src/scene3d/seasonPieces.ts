import type * as THREE from 'three';
import type { LatLng, PackagePalette, PieceShape, SnowZone } from '../data/seasonPackages';

/**
 * Adornos del paquete de temporada en la ciudad estilizada (#212, propuesta T del #445): líneas finas
 * en oro y focos como puntos con halo suave, sobre el mapa de siempre. No cambia la luz ni la hora de
 * la escena.
 *
 * Para que se encuentren desde la vista aérea (pedido del dueño, 27 dic): los focos tienen tamaño
 * fijo en pantalla (no se encogen al alejarse), cada pieza lleva una franja dorada sobre el suelo
 * (la calle del túnel, el contorno de la villa, un disco bajo el árbol) y el árbol, un faro arriba.
 *
 * Para que se distingan (pedido del dueño, 28 dic): cada tipo de pieza tiene su color (árbol verde,
 * villa roja, arcos de Hidalgo dorados, arcos de callejón naranjas, lluvia de luces azul hielo), los
 * trazos son tubos con grosor y los focos, más grandes.
 *
 * La geometría sale de funciones puras (probadas en seasonPieces.test.ts); la clase solo la vuelve
 * mallas de three.js: puntos, tubos y franjas.
 */

type Three = typeof THREE;
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}
type Project = (lat: number, lng: number) => { x: number; z: number };
type Height = (x: number, z: number) => number;

/** Grupos de color: un arco suelto se ve como los de callejón. */
export type StyleKind = 'arbol' | 'zona' | 'tunel' | 'arcos' | 'cascada';
const styleKind = (kind: PieceShape['kind']): StyleKind => (kind === 'arco' ? 'arcos' : kind);

/**
 * Color de los focos, de los tubos y de la franja de cada tipo, y grosor del tubo (radio en metros).
 * PROTO: colores a ojo, saturados para separarse entre sí y del cantera del mapa.
 */
export const KIND_STYLE: Record<StyleKind, { light: string; line: string; ribbon: string; tubeM: number }> = {
  arbol: { light: '#8CFFB4', line: '#1E9E5A', ribbon: '#1E9E5A', tubeM: 0.45 },
  zona: { light: '#FF7A8C', line: '#D0243F', ribbon: '#D0243F', tubeM: 0.35 },
  tunel: { light: '#FFE066', line: '#E3A008', ribbon: '#E3A008', tubeM: 0.35 },
  arcos: { light: '#FFB347', line: '#E0700A', ribbon: '#E0700A', tubeM: 0.25 },
  cascada: { light: '#A8ECFF', line: '#3BA7D6', ribbon: '#3BA7D6', tubeM: 0.08 },
};
/** Estrella y faro: dorado del paquete (o el de «Cantera y oro»). */
const DEFAULT_GOLD = '#FFD54A';

/** Arcos del túnel: cada tantos metros, con este medio ancho de calle y esta altura. */
export const TUNNEL_STEP_M = 14;
export interface ArchSize {
  halfWidthM: number;
  postM: number;
  riseM: number;
}
/** Arco de avenida (túnel) y arco de callejón, más angosto y bajo. */
export const AVENUE_ARCH: ArchSize = { halfWidthM: 4.5, postM: 4, riseM: 2.5 };
export const ALLEY_ARCH: ArchSize = { halfWidthM: 2.2, postM: 3.2, riseM: 1.6 };
/**
 * Cuánto se dibuja. En celular (`LITE_BUDGET`) van menos focos y copos, y más chicos: la ciudad de
 * noche iba lenta en el celular del dueño (28 dic) y los focos son cuadros transparentes que se
 * enciman desde la vista aérea. Los colores, los tubos y las zonas son los mismos.
 */
export interface PieceBudget {
  /** Arcos de callejón: uno cada tantos metros, con tantos focos. */
  alleyStepM: number;
  alleyArchLights: number;
  /** Lluvia de luces: una tira cada tantos metros, con tantos focos. */
  curtainStepM: number;
  curtainLights: number;
  /** Tamaño en pantalla, px CSS. */
  lightPx: number;
  starPx: number;
  beaconPx: number;
  snowPx: number;
  /** Tope total de copos: el bucle de cada cuadro y el búfer que se sube a la GPU crecen con él. */
  maxFlakes: number;
}
export const FULL_BUDGET: PieceBudget = {
  alleyStepM: 22,
  alleyArchLights: 9,
  curtainStepM: 12,
  curtainLights: 5,
  lightPx: 9,
  starPx: 30,
  beaconPx: 120,
  snowPx: 4,
  maxFlakes: 2400,
};
export const LITE_BUDGET: PieceBudget = {
  alleyStepM: 32,
  alleyArchLights: 7,
  curtainStepM: 18,
  curtainLights: 4,
  lightPx: 7,
  starPx: 24,
  beaconPx: 80,
  snowPx: 3,
  maxFlakes: 1000,
};
/**
 * Presupuesto para este equipo: celular (toque y pantalla chica) usa `LITE_BUDGET`.
 * PROTO: `?adornos=completo|ligero` lo fija para comparar; `?adornos=0` los apaga (ver Map3DView).
 */
export function pieceBudget(search: string, coarsePointer: boolean, shortSidePx: number): PieceBudget {
  const forced = new URLSearchParams(search).get('adornos');
  if (forced === 'completo') return FULL_BUDGET;
  if (forced === 'ligero') return LITE_BUDGET;
  return coarsePointer && shortSidePx < 820 ? LITE_BUDGET : FULL_BUDGET;
}
/** Arcos de callejón: uno cada tantos metros (con el presupuesto completo). */
export const ALLEY_STEP_M = FULL_BUDGET.alleyStepM;
const ARCH_HALF_WIDTH_M = AVENUE_ARCH.halfWidthM;
const ARCH_LIGHTS = 13;
/** Cortinas: una tira de focos cada tantos metros, colgada de este alto. */

const CURTAIN_TOP_M = 8;


/** Tamaño de los focos en pantalla, en px CSS: no cambia con la distancia. */
export const LIGHT_PX = FULL_BUDGET.lightPx;
/** Franjas sobre el suelo: ancho de la del túnel y del contorno, y cuánto flotan sobre el relieve. */
export const TUNNEL_RIBBON_M = 7;
export const RING_RIBBON_M = 3;
const RIBBON_LIFT_M = 0.6;
const RIBBON_STEP_M = 4;

export interface PieceGeometry {
  /** Focos chicos. */
  lights: Vec3[];
  /** Focos grandes (la estrella del árbol). */
  stars: Vec3[];
  /** Halos grandes que se ven desde lejos (el faro del árbol). */
  beacons: Vec3[];
  /** Pares de puntos: cada par es un segmento dorado. */
  lines: Vec3[];
  /** Triángulos de las franjas sobre el suelo, de tres en tres vértices. */
  ribbons: Vec3[];
}

const empty = (): PieceGeometry => ({ lights: [], stars: [], beacons: [], lines: [], ribbons: [] });

function merge(into: PieceGeometry, more: PieceGeometry): PieceGeometry {
  into.lights.push(...more.lights);
  into.stars.push(...more.stars);
  into.beacons.push(...more.beacons);
  into.lines.push(...more.lines);
  into.ribbons.push(...more.ribbons);
  return into;
}

/**
 * Franja de `widthM` metros sobre el relieve a lo largo de una línea local (cerrada si `closed`):
 * dos triángulos por tramo, a `RIBBON_STEP_M` metros como mucho, para seguir las subidas.
 */
export function ribbonTriangles(path: Array<{ x: number; z: number }>, widthM: number, height: Height, closed = false): Vec3[] {
  const pts = closed && path.length > 2 ? [...path, path[0]] : path;
  const dense: Array<{ x: number; z: number }> = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / RIBBON_STEP_M));
    for (let s = 0; s < steps; s++) dense.push({ x: a.x + ((b.x - a.x) * s) / steps, z: a.z + ((b.z - a.z) * s) / steps });
  }
  if (pts.length) dense.push(pts[pts.length - 1]);
  const half = widthM / 2;
  const edge = (i: number): [Vec3, Vec3] => {
    const p = dense[i];
    const prev = dense[Math.max(0, i - 1)];
    const next = dense[Math.min(dense.length - 1, i + 1)];
    const len = Math.hypot(next.x - prev.x, next.z - prev.z) || 1;
    const nx = -(next.z - prev.z) / len;
    const nz = (next.x - prev.x) / len;
    const side = (k: number): Vec3 => {
      const x = p.x + nx * half * k;
      const z = p.z + nz * half * k;
      return { x, y: height(x, z) + RIBBON_LIFT_M, z };
    };
    return [side(-1), side(1)];
  };
  const out: Vec3[] = [];
  for (let i = 1; i < dense.length; i++) {
    const [a0, a1] = edge(i - 1);
    const [b0, b1] = edge(i);
    out.push(a0, b0, a1, a1, b0, b1);
  }
  return out;
}

/** Disco sobre el relieve (bajo el árbol), en abanico. */
export function discTriangles(center: { x: number; z: number }, radiusM: number, height: Height): Vec3[] {
  const out: Vec3[] = [];
  const at = (x: number, z: number): Vec3 => ({ x, y: height(x, z) + RIBBON_LIFT_M, z });
  const c = at(center.x, center.z);
  const n = 32;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const b = ((i + 1) / n) * Math.PI * 2;
    out.push(c, at(center.x + Math.cos(b) * radiusM, center.z + Math.sin(b) * radiusM), at(center.x + Math.cos(a) * radiusM, center.z + Math.sin(a) * radiusM));
  }
  return out;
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
  g.beacons.push({ x: apex.x, y: apex.y + 1, z: apex.z });
  return g;
}

/**
 * Un arco que cruza la calle en `center`; `angle` es el rumbo de la calle, así el arco queda de lado
 * a lado. Dos postes y una curva de focos.
 */
export function archGeometry(center: Vec3, angle: number, size: ArchSize = AVENUE_ARCH, lights = ARCH_LIGHTS): PieceGeometry {
  const g = empty();
  // Perpendicular a la calle en el plano xz.
  const px = -Math.sin(angle);
  const pz = Math.cos(angle);
  const at = (s: number, y: number): Vec3 => ({ x: center.x + px * s, y, z: center.z + pz * s });
  const half = size.halfWidthM;
  const top = center.y + size.postM;
  g.lines.push(at(-half, center.y), at(-half, top));
  g.lines.push(at(half, center.y), at(half, top));
  let prev: Vec3 | null = null;
  for (let i = 0; i < lights; i++) {
    const a = (i / (lights - 1)) * Math.PI;
    const p = at(-Math.cos(a) * half, top + Math.sin(a) * size.riseM);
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
  const circle = Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2;
    return { x: center.x + Math.cos(a) * radiusM, z: center.z + Math.sin(a) * radiusM };
  });
  g.ribbons.push(...ribbonTriangles(circle, RING_RIBBON_M, height, true));
  return g;
}

/** Cortinas: tiras verticales de focos colgadas a un lado de la calle. */
export function curtainGeometry(
  path: Array<{ x: number; z: number }>,
  height: Height,
  offsetM = ARCH_HALF_WIDTH_M,
  budget: Pick<PieceBudget, 'curtainStepM' | 'curtainLights'> = FULL_BUDGET,
): PieceGeometry {
  const g = empty();
  const n = budget.curtainLights;
  for (const s of sampleAlong(path, budget.curtainStepM)) {
    const x = s.x - Math.sin(s.angle) * offsetM;
    const z = s.z + Math.cos(s.angle) * offsetM;
    const y0 = height(x, z);
    const topP = { x, y: y0 + CURTAIN_TOP_M, z };
    for (let i = 0; i < n; i++) g.lights.push({ x, y: y0 + CURTAIN_TOP_M - i * 0.8, z });
    g.lines.push(topP, { x, y: y0 + CURTAIN_TOP_M - (n - 1) * 0.8, z });
  }
  return g;
}

/** La geometría de las formas por grupo de color, en coordenadas de la escena. */
export function piecesGeometryByKind(
  shapes: PieceShape[],
  project: Project,
  height: Height,
  budget: PieceBudget = FULL_BUDGET,
): Map<StyleKind, PieceGeometry> {
  const local = (p: LatLng): Vec3 => {
    const { x, z } = project(p.lat, p.lng);
    return { x, y: height(x, z), z };
  };
  const byKind = new Map<StyleKind, PieceGeometry>();
  const into = (kind: PieceShape['kind']): PieceGeometry => {
    const key = styleKind(kind);
    let g = byKind.get(key);
    if (!g) byKind.set(key, (g = empty()));
    return g;
  };
  for (const shape of shapes) {
    const out = into(shape.kind);
    switch (shape.kind) {
      case 'arbol': {
        const base = local(shape.at);
        merge(out, treeGeometry(base, shape.heightM));
        out.ribbons.push(...discTriangles(base, shape.heightM * 0.28 + 3, height));
        break;
      }
      case 'arco':
        merge(out, archGeometry(local(shape.at), 0, ALLEY_ARCH, budget.alleyArchLights));
        break;
      case 'arcos':
        for (const path of shape.paths) {
          for (const s of sampleAlong(path.map((p) => project(p.lat, p.lng)), budget.alleyStepM)) {
            merge(out, archGeometry({ x: s.x, y: height(s.x, s.z), z: s.z }, s.angle, ALLEY_ARCH, budget.alleyArchLights));
          }
        }
        break;
      case 'zona':
        merge(out, ringGeometry(local(shape.at), shape.radiusM, height));
        break;
      case 'tunel': {
        let longest: Array<{ x: number; z: number }> = [];
        for (const path of shape.paths) {
          const local2d = path.map((p) => project(p.lat, p.lng));
          if (local2d.length > longest.length) longest = local2d;
          for (const s of sampleAlong(local2d, TUNNEL_STEP_M)) {
            merge(out, archGeometry({ x: s.x, y: height(s.x, s.z), z: s.z }, s.angle));
          }
          out.ribbons.push(...ribbonTriangles(local2d, TUNNEL_RIBBON_M, height));
        }
        // Un faro a media calle, para encontrar el túnel desde la vista aérea.
        const mid = longest[Math.floor(longest.length / 2)];
        if (mid) out.beacons.push({ x: mid.x, y: height(mid.x, mid.z) + AVENUE_ARCH.postM + AVENUE_ARCH.riseM + 2, z: mid.z });
        break;
      }
      case 'cascada':
        // En callejones angostos las tiras cuelgan más cerca del centro de la vía.
        for (const path of shape.paths) {
          merge(out, curtainGeometry(path.map((p) => project(p.lat, p.lng)), height, ALLEY_ARCH.halfWidthM, budget));
        }
        break;
    }
  }
  return byKind;
}

/** Toda la geometría junta (para pruebas y conteos). */
export function piecesGeometry(shapes: PieceShape[], project: Project, height: Height, budget: PieceBudget = FULL_BUDGET): PieceGeometry {
  const out = empty();
  for (const g of piecesGeometryByKind(shapes, project, height, budget).values()) merge(out, g);
  return out;
}

/** Nieve: copos de tamaño fijo en pantalla que caen desde esta altura, a esta velocidad (m/s). */
export const SNOW_TOP_M = 40;
const SNOW_SPEED_MPS = 1.6;
/** Copos por metro cuadrado de zona, con tope para no cargar los celulares. */
const SNOW_PER_M2 = 0.1;
export const SNOW_MAX_FLAKES = FULL_BUDGET.maxFlakes;

/** Cuántos copos le tocan a cada zona: proporcional a su área, con el tope total. */
export function snowFlakeCounts(zones: SnowZone[], maxFlakes = SNOW_MAX_FLAKES): number[] {
  const wanted = zones.map((z) => Math.PI * z.radiusM ** 2 * SNOW_PER_M2);
  const total = wanted.reduce((a, b) => a + b, 0);
  const scale = total > maxFlakes ? maxFlakes / total : 1;
  return wanted.map((w) => Math.max(1, Math.floor(w * scale)));
}

/** Copos que caen dentro de sus zonas y vuelven a empezar arriba al tocar el suelo. */
class SnowFall {
  readonly points: THREE.Points;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.PointsMaterial;
  private readonly positions: Float32Array;
  /** Por copo: centro x, centro z, radio, suelo y fase del vaivén. */
  private readonly home: Float32Array;
  private time = 0;

  constructor(
    T: Three,
    zones: Array<{ x: number; z: number; radiusM: number }>,
    counts: number[],
    private readonly height: Height,
    texture: THREE.Texture,
    pixelRatio: number,
    private readonly still: boolean,
    private readonly px: number,
  ) {
    const n = counts.reduce((a, b) => a + b, 0);
    this.positions = new Float32Array(n * 3);
    this.home = new Float32Array(n * 5);
    let i = 0;
    zones.forEach((zone, k) => {
      for (let c = 0; c < counts[k]; c++, i++) {
        this.home.set([zone.x, zone.z, zone.radiusM, 0, Math.random() * Math.PI * 2], i * 5);
        this.respawn(i, Math.random());
      }
    });
    this.geometry = new T.BufferGeometry();
    this.geometry.setAttribute('position', new T.BufferAttribute(this.positions, 3));
    this.material = new T.PointsMaterial({
      size: px * pixelRatio,
      map: texture,
      color: '#FFFFFF',
      transparent: true,
      depthWrite: false,
      sizeAttenuation: false,
    });
    this.points = new T.Points(this.geometry, this.material);
    this.points.renderOrder = 3;
    this.points.frustumCulled = false;
  }

  /** Pone el copo en un punto al azar de su zona, a `fraction` de la altura de caída. */
  private respawn(i: number, fraction: number): void {
    const h = this.home;
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * h[i * 5 + 2];
    const x = h[i * 5] + Math.cos(a) * r;
    const z = h[i * 5 + 1] + Math.sin(a) * r;
    const ground = this.height(x, z);
    h[i * 5 + 3] = ground;
    this.positions.set([x, ground + SNOW_TOP_M * fraction, z], i * 3);
  }

  tick(dt: number): void {
    if (this.still || dt <= 0) return;
    this.time += dt;
    const p = this.positions;
    const h = this.home;
    const n = p.length / 3;
    for (let i = 0; i < n; i++) {
      const phase = h[i * 5 + 4];
      p[i * 3 + 1] -= SNOW_SPEED_MPS * dt * (0.7 + 0.3 * Math.sin(phase));
      p[i * 3] += Math.sin(this.time * 0.8 + phase) * 0.4 * dt;
      if (p[i * 3 + 1] < h[i * 5 + 3]) this.respawn(i, 1);
    }
    (this.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }

  setPixelRatio(ratio: number): void {
    this.material.size = this.px * ratio;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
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

export interface SeasonPiecesOptions {
  palette?: Partial<PackagePalette>;
  /** Zonas con nieve; vacío, sin nieve. */
  snow?: SnowZone[];
  /** `pixelRatio` del renderer: focos y copos miden lo mismo en pantalla con cualquier densidad. */
  pixelRatio?: number;
  /** Movimiento reducido: la nieve se queda quieta en el aire. */
  reducedMotion?: boolean;
}

/**
 * Tubos con grosor para los segmentos (los trazos de WebGL miden 1 px): un cilindro por segmento en
 * una sola malla instanciada.
 */
function tubes(T: Three, lines: Vec3[], radiusM: number, color: string): { mesh: THREE.InstancedMesh; dispose(): void } {
  const count = lines.length / 2;
  const geometry = new T.CylinderGeometry(1, 1, 1, 6, 1, true);
  const material = new T.MeshBasicMaterial({ color });
  const mesh = new T.InstancedMesh(geometry, material, count);
  const m = new T.Matrix4();
  const q = new T.Quaternion();
  const up = new T.Vector3(0, 1, 0);
  const dir = new T.Vector3();
  const mid = new T.Vector3();
  const scale = new T.Vector3();
  for (let i = 0; i < count; i++) {
    const a = lines[i * 2];
    const b = lines[i * 2 + 1];
    dir.set(b.x - a.x, b.y - a.y, b.z - a.z);
    const len = dir.length() || 0.001;
    q.setFromUnitVectors(up, dir.normalize());
    mid.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    m.compose(mid, q, scale.set(radiusM, len, radiusM));
    mesh.setMatrixAt(i, m);
  }
  mesh.instanceMatrix.needsUpdate = true;
  return {
    mesh,
    dispose: () => {
      geometry.dispose();
      material.dispose();
      mesh.dispose();
    },
  };
}

export interface SeasonPiecesOptions {
  palette?: Partial<PackagePalette>;
  /** Zonas con nieve; vacío, sin nieve. */
  snow?: SnowZone[];
  /** `pixelRatio` del renderer: focos y copos miden lo mismo en pantalla con cualquier densidad. */
  pixelRatio?: number;
  /** Movimiento reducido: la nieve se queda quieta en el aire. */
  reducedMotion?: boolean;
  /** Cuánto se dibuja; en celular, `LITE_BUDGET`. */
  budget?: PieceBudget;
}

export class SeasonPieces {
  readonly group: THREE.Group;
  private readonly disposables: Array<{ dispose(): void }> = [];
  private readonly points: Array<{ material: THREE.PointsMaterial; px: number }> = [];
  private readonly snow: SnowFall | null = null;

  constructor(T: Three, shapes: PieceShape[], project: Project, height: Height, options: SeasonPiecesOptions = {}) {
    // La paleta del paquete (cantera y oro) quedó tenue sobre el mapa: los colores van por tipo.
    const { snow = [], pixelRatio = 1, reducedMotion = false, budget = FULL_BUDGET } = options;
    const gold = DEFAULT_GOLD;
    this.group = new T.Group();
    this.group.name = 'season-pieces';
    const flat = (pts: Vec3[]) => new T.Float32BufferAttribute(pts.flatMap((p) => [p.x, p.y, p.z]), 3);
    const addPoints = (pts: Vec3[], px: number, texture: THREE.Texture, opacity = 1) => {
      if (!pts.length) return;
      const g = new T.BufferGeometry();
      g.setAttribute('position', flat(pts));
      const m = new T.PointsMaterial({
        size: px * pixelRatio,
        map: texture,
        transparent: true,
        opacity,
        // El borde del halo casi no se ve: descartarlo ahorra mezclar píxeles transparentes.
        alphaTest: 0.08,
        depthWrite: false,
        // Tamaño fijo en pantalla: desde la vista aérea los focos no se pierden.
        sizeAttenuation: false,
      });
      const points = new T.Points(g, m);
      points.renderOrder = 2;
      this.group.add(points);
      this.points.push({ material: m, px });
      this.disposables.push(g, m);
    };
    const goldGlow = glowTexture(T, gold);
    this.disposables.push(goldGlow);
    for (const [kind, geo] of piecesGeometryByKind(shapes, project, height, budget)) {
      const style = KIND_STYLE[kind];
      if (geo.ribbons.length) {
        // Franja sobre el suelo; sin luz propia de la escena, se ve igual de día y de noche.
        const g = new T.BufferGeometry();
        g.setAttribute('position', flat(geo.ribbons));
        const m = new T.MeshBasicMaterial({
          color: style.ribbon,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
          side: T.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -4,
          polygonOffsetUnits: -4,
        });
        const mesh = new T.Mesh(g, m);
        mesh.renderOrder = 1;
        this.group.add(mesh);
        this.disposables.push(g, m);
      }
      if (geo.lines.length) {
        const t = tubes(T, geo.lines, style.tubeM, style.line);
        this.group.add(t.mesh);
        this.disposables.push(t);
      }
      const glow = glowTexture(T, style.light);
      this.disposables.push(glow);
      addPoints(geo.lights, budget.lightPx, glow);
      addPoints(geo.stars, budget.starPx, goldGlow);
      addPoints(geo.beacons, budget.beaconPx, glow, 0.85);
    }
    if (snow.length) {
      const zones = snow.map((z) => ({ ...project(z.at.lat, z.at.lng), radiusM: z.radiusM }));
      const flake = glowTexture(T, '#FFFFFF');
      this.disposables.push(flake);
      this.snow = new SnowFall(T, zones, snowFlakeCounts(snow, budget.maxFlakes), height, flake, pixelRatio, reducedMotion, budget.snowPx);
      this.group.add(this.snow.points);
      this.disposables.push(this.snow);
    }
  }

  /** Cada cuadro: mueve la nieve. */
  tick(dt: number): void {
    this.snow?.tick(dt);
  }

  /** La resolución adaptativa cambia la densidad de píxeles: focos y copos conservan su tamaño en pantalla. */
  setPixelRatio(ratio: number): void {
    for (const p of this.points) p.material.size = p.px * ratio;
    this.snow?.setPixelRatio(ratio);
  }

  dispose(): void {
    this.group.removeFromParent();
    this.disposables.forEach((d) => d.dispose());
  }
}
