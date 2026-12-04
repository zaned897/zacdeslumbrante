// Piezas comunes para generar maquetas low-poly de monumentos (#345, #347).
// Mismo marco que gen-monumento-prueba.mjs: Y arriba, 1 unidad = 1 m, piso en y = 0, origen en
// `position`; con rotación 0, +X al este y −Z al norte. Sin compresión: el chequeo acepta glTF plano.
import { readFileSync } from 'node:fs';

// Colores de la maqueta (COLORS de threeOsmEngine.ts) en lineal, como los pide glTF.
const toLinear = (hex) =>
  [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
export const COLORES = {
  cantera: '#C98B78', // cantera rosa
  caliza: '#E7DCC9', // piedra caliza
  carbon: '#4A403A', // carbón colonial: bronce, herrería
  terracota: '#B5653E', // tejas y azulejo
};

// Proyección local de la ciudad 3D: x al este y z al sur, en metros.
const ORIGIN = { lat: 22.7754, lng: -102.5724 };
const M_LAT = 111320;
const M_LNG = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
export const toLocal = (lat, lng) => ({ x: (lng - ORIGIN.lng) * M_LNG, z: -(lat - ORIGIN.lat) * M_LAT });
export const fromLocal = ({ x, z }) => ({ lat: ORIGIN.lat - z / M_LAT, lng: ORIGIN.lng + x / M_LNG });

/** Polígono (x, z) de una huella de centro-edificios.json, sin el vértice repetido del cierre. */
export function huella(index) {
  const { buildings } = JSON.parse(readFileSync(new URL('../public/data/centro-edificios.json', import.meta.url), 'utf8'));
  const p = buildings[index].p.map(([lng, lat]) => toLocal(lat, lng));
  const [a, b] = [p[0], p.at(-1)];
  return Math.hypot(a.x - b.x, a.z - b.z) < 0.01 ? p.slice(0, -1) : p;
}

/** Triangula un polígono simple (orejas). */
function earcut(poly) {
  const n = poly.length;
  const area = poly.reduce((s, p, i) => s + p.x * poly[(i + 1) % n].z - poly[(i + 1) % n].x * p.z, 0);
  const idx = [...Array(n).keys()];
  if (area < 0) idx.reverse();
  const cross = (a, b, c) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
  const inside = (p, a, b, c) => cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;
  const tris = [];
  for (let guard = 0; idx.length > 3 && guard < 10000; guard++) {
    const k = idx.findIndex((_, j) => {
      const [i0, i1, i2] = [idx[(j + idx.length - 1) % idx.length], idx[j], idx[(j + 1) % idx.length]];
      const [a, b, c] = [poly[i0], poly[i1], poly[i2]];
      return cross(a, b, c) > 1e-9 && !idx.some((m) => m !== i0 && m !== i1 && m !== i2 && inside(poly[m], a, b, c));
    });
    if (k < 0) break;
    tris.push(idx[(k + idx.length - 1) % idx.length], idx[k], idx[(k + 1) % idx.length]);
    idx.splice(k, 1);
  }
  if (idx.length === 3) tris.push(...idx);
  return { tris, ccw: area >= 0 };
}

/** Una maqueta en construcción: triángulos por material. */
export class Maqueta {
  constructor() {
    this.partes = Object.fromEntries(Object.keys(COLORES).map((k) => [k, { pos: [], idx: [] }]));
  }
  tri(mat, a, b, c) {
    const { pos, idx } = this.partes[mat];
    const base = pos.length / 3;
    pos.push(...a, ...b, ...c);
    idx.push(base, base + 1, base + 2);
  }
  quad(mat, a, b, c, d) {
    this.tri(mat, a, b, c);
    this.tri(mat, a, c, d);
  }
  /** Prisma sobre un polígono (x, z) de y0 a y1, con tapa arriba. */
  prism(mat, poly, y0, y1, techo = mat) {
    const { tris, ccw } = earcut(poly);
    const n = poly.length;
    for (let i = 0; i < n; i++) {
      const [p, q] = ccw ? [poly[i], poly[(i + 1) % n]] : [poly[(i + 1) % n], poly[i]];
      this.quad(mat, [p.x, y0, p.z], [p.x, y1, p.z], [q.x, y1, q.z], [q.x, y0, q.z]);
    }
    for (let k = 0; k < tris.length; k += 3) {
      const [a, b, c] = [poly[tris[k]], poly[tris[k + 1]], poly[tris[k + 2]]];
      const [s, t] = ccw ? [c, b] : [b, c];
      this.tri(techo, [a.x, y1, a.z], [s.x, y1, s.z], [t.x, y1, t.z]);
    }
  }
}

/** Marco girado: u a lo largo y v a lo ancho, centrado en `c`, con ángulo `ang` en el plano (x, z). */
export function marco(c, ang) {
  const [co, si] = [Math.cos(ang), Math.sin(ang)];
  const pt = (u, v) => ({ x: c.x + u * co - v * si, z: c.z + u * si + v * co });
  return { pt, rect: (u0, u1, v0, v1) => [pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1)] };
}

/** Caja en un marco: rectángulo (u, v) extruido de y0 a y1. */
export const caja = (m, f, mat, u0, u1, v0, v1, y0, y1, techo) => m.prism(mat, f.rect(u0, u1, v0, v1), y0, y1, techo);

/** El .glb (sin compresión) y el número de triángulos. */
export function glb(m, nombre) {
  const mats = Object.keys(COLORES).filter((k) => m.partes[k].idx.length);
  const chunks = [];
  const bufferViews = [];
  const accessors = [];
  let offset = 0;
  const push = (typed, target) => {
    const buf = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
    const pad = (4 - (buf.length % 4)) % 4;
    chunks.push(buf, Buffer.alloc(pad));
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: buf.length, target });
    offset += buf.length + pad;
    return bufferViews.length - 1;
  };
  let triangulos = 0;
  const primitives = mats.map((mat, i) => {
    const { pos, idx } = m.partes[mat];
    const min = [0, 1, 2].map((k) => Math.min(...pos.filter((_, j) => j % 3 === k)));
    const max = [0, 1, 2].map((k) => Math.max(...pos.filter((_, j) => j % 3 === k)));
    accessors.push({ bufferView: push(new Float32Array(pos), 34962), componentType: 5126, count: pos.length / 3, type: 'VEC3', min, max });
    accessors.push({ bufferView: push(new Uint16Array(idx), 34963), componentType: 5123, count: idx.length, type: 'SCALAR' });
    triangulos += idx.length / 3;
    return { attributes: { POSITION: accessors.length - 2 }, indices: accessors.length - 1, material: i };
  });
  const bin = Buffer.concat(chunks);
  const gltf = {
    asset: { version: '2.0', generator: 'zacdeslumbrante lib-maqueta', copyright: 'CC0 1.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: nombre, mesh: 0 }],
    meshes: [{ name: nombre, primitives }],
    materials: mats.map((n) => ({ name: n, pbrMetallicRoughness: { baseColorFactor: [...toLinear(COLORES[n]), 1], metallicFactor: 0, roughnessFactor: 1 } })),
    buffers: [{ byteLength: bin.length }],
    bufferViews,
    accessors,
  };
  let json = Buffer.from(JSON.stringify(gltf));
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
  const head = (len, type) => {
    const h = Buffer.alloc(8);
    h.writeUInt32LE(len, 0);
    h.writeUInt32LE(type, 4);
    return h;
  };
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + json.length + 8 + bin.length, 8);
  return { bytes: Buffer.concat([header, head(json.length, 0x4e4f534a), json, head(bin.length, 0x004e4942), bin]), triangulos };
}

export const redondea = (n, d = 6) => Math.round(n * 10 ** d) / 10 ** d;
