#!/usr/bin/env node
// Genera la maqueta del Mausoleo de los Hombres Ilustres, en la falda del Crestón de La Bufa (#346):
// public/models/monumentos/mausoleo-hombres-ilustres.glb, una terraza de cantera con el muro de
// criptas contra la roca, un pórtico central y escalones al frente.
// Ubicación: el polígono de OpenStreetMap way/292466777 («Mausoleo de los Hombres Ilustres»,
// landuse=cemetery, «Criptas heroicas»), consultado en la API de OSM el 2026-12-02 (© colaboradores
// de OpenStreetMap, ODbL). No tiene huellas en public/data/centro-edificios.json: buildingIds vacío.
// PROTO: alturas y formas a ojo, sin medición ni planos. El muro va del lado del Crestón (OSM
// way/1500306788); que el frente mire al lado contrario es una suposición que se revisa en la preview.
// Uso: node scripts/gen-maqueta-mausoleo.mjs (escribe el .glb e imprime la entrada del registro).
// glTF: Y arriba, 1 unidad = 1 m, piso en y = 0, origen en `position`; con rotación 0, +X al este y
// −Z al norte. Sin compresión (aquí no está meshoptimizer; check-monumentos acepta glTF plano).
import { writeFileSync } from 'node:fs';

const MODELO = '/models/monumentos/mausoleo-hombres-ilustres.glb';
/** Polígono de OSM way/292466777 ([lng, lat], sin repetir el primer nodo). */
const POLIGONO = [
  [-102.5638315, 22.7770901],
  [-102.5638615, 22.7769936],
  [-102.5639785, 22.7770122],
  [-102.5641605, 22.7770728],
  [-102.5641335, 22.7771321],
  [-102.5639475, 22.7771161],
];
/** Centro del Crestón (OSM way/1500306788, natural=bare_rock): el muro de criptas da hacia él. */
const CRESTON = { lat: 22.777331, lng: -102.563551 };

// PROTO: alturas en metros.
const ZOCALO = -4; // la terraza baja bajo el piso: el motor la asienta en el centro y hay pendiente
const TERRAZA_H = 1;
const MURO = { fondo: 3, alto: 6 }; // muro de criptas
const PORTICO = { ancho: 5, alto: 9, fondo: 4 };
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
const puntos = POLIGONO.map(toLocal);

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
// +Z del modelo (el fondo, donde va el muro) apunta hacia el Crestón.
const roca = toLocal([CRESTON.lng, CRESTON.lat]);
const [rx, rz] = [roca.x - rect.center.x, roca.z - rect.center.z];
if (-rx * Math.sin(rect.ang) + rz * Math.cos(rect.ang) < 0) rect.ang += Math.PI;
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

const [x0, x1, z0, z1] = [-L / 2, L / 2, -W / 2, W / 2];
// Terraza: todo el polígono, de la roca hacia abajo.
box('cantera', x0, x1, ZOCALO, TERRAZA_H, z0, z1);
box('caliza', x0, x1, TERRAZA_H, TERRAZA_H + 0.25, z0, z0 + 0.6); // pretil del frente
// Muro de criptas contra la roca, con lápidas de caliza en dos filas a cada lado del pórtico.
const muroZ = z1 - MURO.fondo;
box('cantera', x0, x1, TERRAZA_H, TERRAZA_H + MURO.alto, muroZ, z1);
box('caliza', x0, x1, TERRAZA_H + MURO.alto, TERRAZA_H + MURO.alto + 0.4, muroZ - 0.3, z1);
const lapida = { ancho: 1.6, alto: 1.5, sep: 0.6 };
for (const lado of [-1, 1]) {
  const desde = PORTICO.ancho / 2 + 0.8;
  for (let x = desde; x + lapida.ancho < L / 2 - 0.6; x += lapida.ancho + lapida.sep) {
    for (const y of [TERRAZA_H + 1, TERRAZA_H + 1 + lapida.alto + 0.6]) {
      const [a, b] = lado > 0 ? [x, x + lapida.ancho] : [-x - lapida.ancho, -x];
      box('caliza', a, b, y, y + lapida.alto, muroZ - 0.2, muroZ);
    }
  }
}
// Pórtico central, más alto, con cornisa de caliza.
const pz0 = muroZ - (PORTICO.fondo - MURO.fondo) - 1;
box('cantera', -PORTICO.ancho / 2, PORTICO.ancho / 2, TERRAZA_H, TERRAZA_H + PORTICO.alto, pz0, z1);
box('caliza', -PORTICO.ancho / 2 - 0.4, PORTICO.ancho / 2 + 0.4, TERRAZA_H + PORTICO.alto, TERRAZA_H + PORTICO.alto + 0.6, pz0 - 0.4, z1);
box('caliza', -1.1, 1.1, TERRAZA_H, TERRAZA_H + 3.2, pz0 - 0.15, pz0); // puerta
// Escalones al frente.
for (let k = 0; k < 3; k++) box('caliza', -3 + k * 0.5, 3 - k * 0.5, ZOCALO / 4, 0.35 * (k + 1), z0 - 1.8 + k * 0.6, z0 + 0.6);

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
  asset: { version: '2.0', generator: 'zacdeslumbrante gen-maqueta-mausoleo', copyright: 'CC0 1.0' },
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [{ name: 'mausoleo-hombres-ilustres', mesh: 0 }],
  meshes: [{ name: 'mausoleo-hombres-ilustres', primitives }],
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
  id: 'mausoleo-hombres-ilustres',
  buildingIds: [],
  model: MODELO,
  position: {
    lat: round(ORIGIN.lat - rect.center.z / M_LAT, 6),
    lng: round(ORIGIN.lng + rect.center.x / M_LNG, 6),
  },
  rotation: round(rotacion, 1),
  scale: 1,
};
console.log(`mausoleo-hombres-ilustres.glb: ${glb.length} bytes, ${triangulos} triángulos; polígono ${round(L, 1)} × ${round(W, 1)} m`);
console.log(JSON.stringify(entrada, null, 2));
