#!/usr/bin/env node
// Genera la maqueta del Santuario de Nuestra Señora del Patrocinio, en la cima de La Bufa (#344):
// public/models/monumentos/santuario-patrocinio.glb, una nave con torre y cúpula del tamaño de su
// huella en public/data/centro-edificios.json (la 11446, que coincide con el edificio de OSM
// way/292466775, «Nuestra Señora del Patrocinio Capilla», building=church).
// PROTO: las alturas, el lado de la torre y la orientación de la fachada (hacia la Plaza de la
// Revolución, al oriente) van a ojo, sin medición ni planos; se revisan en la preview.
// Uso: node scripts/gen-maqueta-patrocinio.mjs (escribe el .glb e imprime la entrada del registro).
// glTF: Y arriba, 1 unidad = 1 m, piso en y = 0, origen en `position`; con rotación 0, +X al este y
// −Z al norte. Sin compresión (aquí no está meshoptimizer; check-monumentos acepta glTF plano).
import { readFileSync, writeFileSync } from 'node:fs';

const HUELLA = 11446;
const MODELO = '/models/monumentos/santuario-patrocinio.glb';
/** Centro de la Plaza de la Revolución (OSM way/1178800767): la fachada mira hacia ella. */
const PLAZA = { lat: 22.778292, lng: -102.565554 };

// PROTO: alturas en metros.
const ZOCALO = -2; // baja bajo el piso para que la pendiente de la cima no deje huecos
const NAVE_H = 10;
const TORRE = [[0, 17, 1], [17, 21, 0.78], [21, 23.5, 0.5]]; // [desde, hasta, fracción del lado]
const TORRE_LADO = 0.34; // fracción del ancho de la nave
const CUPULA = { x: 0.78, perfil: [[NAVE_H, 3.6], [13, 3.6], [15.2, 3], [16.8, 1.8], [17.6, 0]], linterna: 1.6 };
// Colores de la maqueta (COLORS de threeOsmEngine.ts) en lineal, como los pide glTF.
const toLinear = (hex) =>
  [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
const MATERIALES = { cantera: toLinear('#C98B78'), caliza: toLinear('#E7DCC9') };

// Proyección local de la ciudad 3D: x al este y z al sur, en metros.
const ORIGIN = { lat: 22.7754, lng: -102.5724 };
const M_LAT = 111320;
const M_LNG = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
const toLocal = ([lng, lat]) => ({ x: (lng - ORIGIN.lng) * M_LNG, z: -(lat - ORIGIN.lat) * M_LAT });

const data = JSON.parse(readFileSync(new URL('../public/data/centro-edificios.json', import.meta.url), 'utf8'));
const puntos = data.buildings[HUELLA].p.map(toLocal);

/** Envolvente convexa (cadena monótona). */
function hull(points) {
  const p = [...points].sort((a, b) => a.x - b.x || a.z - b.z);
  const cross = (o, a, b) => (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);
  const half = (list) => {
    const out = [];
    for (const q of list) {
      while (out.length >= 2 && cross(out.at(-2), out.at(-1), q) <= 0) out.pop();
      out.push(q);
    }
    return out.slice(0, -1);
  };
  return [...half(p), ...half([...p].reverse())];
}

/** Rectángulo de área mínima con el eje largo en u. */
function minRect(points) {
  const h = hull(points);
  let best = null;
  h.forEach((a, i) => {
    const b = h[(i + 1) % h.length];
    const ang = Math.atan2(b.z - a.z, b.x - a.x);
    const [c, s] = [Math.cos(ang), Math.sin(ang)];
    const us = points.map((q) => q.x * c + q.z * s);
    const vs = points.map((q) => -q.x * s + q.z * c);
    const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area) best = { area, ang, u0, u1, v0, v1 };
  });
  if (best.u1 - best.u0 < best.v1 - best.v0) {
    const { u0, u1, v0, v1 } = best;
    Object.assign(best, { ang: best.ang + Math.PI / 2, u0: v0, u1: v1, v0: -u1, v1: -u0 });
  }
  const [c, s] = [Math.cos(best.ang), Math.sin(best.ang)];
  const u = (best.u0 + best.u1) / 2;
  const v = (best.v0 + best.v1) / 2;
  return { ang: best.ang, largo: best.u1 - best.u0, ancho: best.v1 - best.v0, center: { x: u * c - v * s, z: u * s + v * c } };
}

const rect = minRect(puntos);
// −X del modelo es la fachada: apunta hacia la plaza.
const plaza = toLocal([PLAZA.lng, PLAZA.lat]);
const [px, pz] = [plaza.x - rect.center.x, plaza.z - rect.center.z];
if (px * Math.cos(rect.ang) + pz * Math.sin(rect.ang) > 0) rect.ang += Math.PI;
// En el motor: rotation.y = −rotación (grados en sentido horario vistos desde arriba).
const rotacion = (((rect.ang * 180) / Math.PI) % 360 + 360) % 360;
const [L, W] = [rect.largo, rect.ancho];

const partes = { cantera: { pos: [], idx: [] }, caliza: { pos: [], idx: [] } };

/** Caja sin piso, caras en sentido antihorario vistas desde afuera. */
function box(mat, x0, x1, y0, y1, z0, z1) {
  const { pos, idx } = partes[mat];
  const base = pos.length / 3;
  for (const [x, y, z] of [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]) {
    pos.push(x, y, z);
  }
  for (const i of [0, 3, 2, 0, 2, 1, 4, 5, 6, 4, 6, 7, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5, 3, 7, 6, 3, 6, 2]) idx.push(base + i);
}

/** Sólido de revolución de 8 lados con un perfil [[y, radio], ...] que termina en punta. */
function revolve(mat, cx, cz, perfil, lados = 8) {
  const { pos, idx } = partes[mat];
  const rings = perfil.map(([y, r]) => {
    const first = pos.length / 3;
    const n = r === 0 ? 1 : lados;
    for (let k = 0; k < n; k++) {
      const a = (2 * Math.PI * k) / lados + Math.PI / lados;
      pos.push(cx + r * Math.cos(a), y, cz + r * Math.sin(a));
    }
    return { first, n };
  });
  for (let i = 0; i + 1 < rings.length; i++) {
    const [lo, hi] = [rings[i], rings[i + 1]];
    for (let k = 0; k < lados; k++) {
      const a = lo.first + k;
      const b = lo.first + ((k + 1) % lados);
      if (hi.n === 1) {
        idx.push(a, hi.first, b);
        continue;
      }
      const d = hi.first + k;
      const e = hi.first + ((k + 1) % lados);
      idx.push(a, d, b, b, d, e);
    }
  }
}

// Nave a todo lo largo de la huella; zócalo de caliza que la asienta en la roca.
const [x0, x1, z0, z1] = [-L / 2, L / 2, -W / 2, W / 2];
box('caliza', x0 - 0.3, x1 + 0.3, ZOCALO, 0.6, z0 - 0.3, z1 + 0.3);
box('cantera', x0, x1, 0.6, NAVE_H, z0, z1);
// Remate de la fachada: un frontón escalonado sobre el muro de la entrada.
box('cantera', x0, x0 + 1.2, NAVE_H, NAVE_H + 1.6, z0 + W * 0.2, z1 - W * 0.2);
box('caliza', x0, x0 + 1.2, NAVE_H + 1.6, NAVE_H + 2.3, z0 + W * 0.36, z1 - W * 0.36);
// PROTO: una torre en la esquina norte de la fachada (−z del modelo).
const lado = W * TORRE_LADO;
const [tx, tz] = [x0 + lado / 2, z0 + lado / 2];
TORRE.forEach(([y0, y1, f], i) =>
  box(i === TORRE.length - 1 ? 'caliza' : 'cantera', tx - (lado * f) / 2, tx + (lado * f) / 2, Math.max(y0, 0.6), y1, tz - (lado * f) / 2, tz + (lado * f) / 2),
);
revolve('caliza', tx, tz, [[TORRE.at(-1)[1], lado * 0.25], [TORRE.at(-1)[1] + 2.2, 0]]);
// Cúpula sobre el presbiterio, del lado opuesto a la fachada.
const cx = x0 + L * CUPULA.x;
revolve('caliza', cx, 0, CUPULA.perfil);
const cima = CUPULA.perfil.at(-1)[0];
box('caliza', cx - 0.6, cx + 0.6, cima - 0.5, cima + CUPULA.linterna, -0.6, 0.6);

// glTF binario sin compresión: un búfer con posiciones e índices de cada material.
const chunks = [];
const bufferViews = [];
const accessors = [];
let length = 0;
function view(typed, target) {
  const raw = Buffer.from(typed.buffer);
  const pad = (4 - (raw.length % 4)) % 4;
  chunks.push(raw, Buffer.alloc(pad));
  bufferViews.push({ buffer: 0, byteOffset: length, byteLength: raw.length, target });
  length += raw.length + pad;
  return bufferViews.length - 1;
}

const nombres = Object.keys(partes);
let triangulos = 0;
const primitives = nombres.map((mat, m) => {
  const { pos, idx } = partes[mat];
  const p = new Float32Array(pos);
  const min = [0, 1, 2].map((k) => Math.min(...pos.filter((_, i) => i % 3 === k)));
  const max = [0, 1, 2].map((k) => Math.max(...pos.filter((_, i) => i % 3 === k)));
  accessors.push({ bufferView: view(p, 34962), componentType: 5126, count: p.length / 3, type: 'VEC3', min, max });
  accessors.push({ bufferView: view(new Uint16Array(idx), 34963), componentType: 5123, count: idx.length, type: 'SCALAR' });
  triangulos += idx.length / 3;
  // Sin normales: el visor las calcula planas, como en una maqueta.
  return { attributes: { POSITION: accessors.length - 2 }, indices: accessors.length - 1, material: m };
});

const bin = Buffer.concat(chunks);
const gltf = {
  asset: { version: '2.0', generator: 'zacdeslumbrante gen-maqueta-patrocinio', copyright: 'CC0 1.0' },
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [{ name: 'santuario-patrocinio', mesh: 0 }],
  meshes: [{ name: 'santuario-patrocinio', primitives }],
  materials: nombres.map((n) => ({
    name: n,
    pbrMetallicRoughness: { baseColorFactor: [...MATERIALES[n], 1], metallicFactor: 0, roughnessFactor: 1 },
  })),
  buffers: [{ byteLength: bin.length }],
  bufferViews,
  accessors,
};

let json = Buffer.from(JSON.stringify(gltf));
json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
const header = Buffer.alloc(12);
header.writeUInt32LE(0x46546c67, 0);
header.writeUInt32LE(2, 4);
header.writeUInt32LE(12 + 8 + json.length + 8 + bin.length, 8);
const jsonHead = Buffer.alloc(8);
jsonHead.writeUInt32LE(json.length, 0);
jsonHead.writeUInt32LE(0x4e4f534a, 4);
const binHead = Buffer.alloc(8);
binHead.writeUInt32LE(bin.length, 0);
binHead.writeUInt32LE(0x004e4942, 4);
const glb = Buffer.concat([header, jsonHead, json, binHead, bin]);
writeFileSync(new URL(`../public${MODELO}`, import.meta.url), glb);

const round = (n, d) => Math.round(n * 10 ** d) / 10 ** d;
const entrada = {
  id: 'santuario-patrocinio',
  buildingIds: [HUELLA],
  model: MODELO,
  position: {
    lat: round(ORIGIN.lat - rect.center.z / M_LAT, 6),
    lng: round(ORIGIN.lng + rect.center.x / M_LNG, 6),
  },
  rotation: round(rotacion, 1),
  scale: 1,
};
console.log(`santuario-patrocinio.glb: ${glb.length} bytes, ${triangulos} triángulos; huella ${round(L, 1)} × ${round(W, 1)} m`);
console.log(JSON.stringify(entrada, null, 2));
