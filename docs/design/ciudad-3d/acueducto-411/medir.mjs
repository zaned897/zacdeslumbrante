#!/usr/bin/env node
// Mide la maqueta actual y la propuesta del Acueducto El Cubo (#411): bytes, triángulos y planta.
// La planta de cada modelo se rasteriza a 10 cm (proyección vertical de sus triángulos) y se cruza con:
// - el arroyo de las calles que pasan bajo el acueducto (eje de OSM ± medio ancho, trazo.mjs), y
// - la huella 6661 de la plaza de toros (hoy hotel), con 15 cm de tolerancia de borde, como en #441.
// Además corta cada modelo con un plano horizontal a 1 m sobre el terreno en cada cruce: así se separa lo
// que pisa el arroyo (apoyos) de lo que solo pasa por encima (arco o canal).
// También da dónde empieza y termina cada modelo sobre el eje de OSM y su distancia a cada cruce.
// Uso: node docs/design/ciudad-3d/acueducto-411/medir.mjs   (escribe medidas.json aquí)
import { readFileSync, writeFileSync } from 'node:fs';
import { readGlb, countTriangles } from '../../../../scripts/check-monumentos.mjs';
import { huella, toLocal, fromLocal } from '../../../../scripts/lib-maqueta.mjs';
import { EJE, CRUCES, CALLES } from './trazo.mjs';

const ROOT = new URL('../../../../', import.meta.url);
const AQUI = new URL('./', import.meta.url);
const c = toLocal(22.768801, -102.576075); // posición del registro (rotación 0, escala 1)
const TOROS = huella(6661).map((q) => [q.x - c.x, q.z - c.z]);
const PASO = 0.1, TOL = 0.15;
const meta = JSON.parse(readFileSync(new URL('public/data/centro-terreno.json', ROOT), 'utf8'));
const bin = readFileSync(new URL('public/data/centro-terreno.bin', ROOT));
const v16 = new Uint16Array(bin.buffer, bin.byteOffset, bin.length / 2);
const alt = (lat, lng) => { // bilineal, como el sampler de la app
  const [W, S, E, N] = meta.bbox;
  const fx = ((lng - W) / (E - W)) * (meta.cols - 1), fy = ((N - lat) / (N - S)) * (meta.rows - 1);
  const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
  const g = (x, y) => v16[y * meta.cols + x] / 10;
  return g(x0, y0) * (1 - tx) * (1 - ty) + g(x0 + 1, y0) * tx * (1 - ty) + g(x0, y0 + 1) * (1 - tx) * ty + g(x0 + 1, y0 + 1) * tx * ty;
};
const BASE = alt(22.768801, -102.576075); // la app asienta en y = 0 el terreno de la posición
const cota = (x, z) => { const ll = fromLocal({ x: x + c.x, z: z + c.z }); return alt(ll.lat, ll.lng) - BASE; };

/** Triángulos [x, z] de un .glb plano (sin compresión), con la traslación de cada nodo. */
function triangulos(buf) {
  const g = readGlb(buf);
  const binIni = 20 + buf.readUInt32LE(12) + 8;
  const leer = (i) => {
    const a = g.accessors[i], v = g.bufferViews[a.bufferView];
    const off = binIni + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const n = { VEC3: 3, SCALAR: 1 }[a.type];
    const T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType];
    const out = new T(a.count * n);
    const dv = new DataView(buf.buffer, buf.byteOffset + off);
    const st = v.byteStride ?? n * T.BYTES_PER_ELEMENT;
    for (let k = 0; k < a.count; k++) for (let j = 0; j < n; j++) {
      const o = k * st + j * T.BYTES_PER_ELEMENT;
      out[k * n + j] = T === Float32Array ? dv.getFloat32(o, true) : T === Uint32Array ? dv.getUint32(o, true) : dv.getUint16(o, true);
    }
    return out;
  };
  const tris = [];
  for (const nodo of g.nodes ?? []) {
    if (nodo.mesh === undefined) continue;
    if (nodo.rotation || nodo.scale || nodo.matrix) throw new Error('nodo con rotación o escala: no soportado');
    const [tx, , tz] = nodo.translation ?? [0, 0, 0];
    for (const p of g.meshes[nodo.mesh].primitives) {
      const pos = leer(p.attributes.POSITION);
      const idx = p.indices !== undefined ? leer(p.indices) : Array.from({ length: pos.length / 3 }, (_, i) => i);
      for (let i = 0; i + 2 < idx.length; i += 3) tris.push([0, 1, 2].map((j) => [pos[idx[i + j] * 3] + tx, pos[idx[i + j] * 3 + 2] + tz, pos[idx[i + j] * 3 + 1]]));
    }
  }
  return tris;
}

const dentro = (P, x, z) => { let s = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) s = !s; } return s; };
const distLinea = (P, x, z) => { let d = Infinity; for (let i = 0; i + 1 < P.length; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1]; const L = (bx - ax) ** 2 + (bz - az) ** 2 || 1; const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / L)); d = Math.min(d, Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az))); } return d; };
/** s (m desde el extremo sur del eje de OSM) del punto del eje más cercano a (x, z). */
function sEje(x, z) {
  let best = [Infinity, 0], s0 = 0;
  for (let i = 0; i + 1 < EJE.length; i++) {
    const [a, b] = [EJE[i], EJE[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const t = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / L ** 2));
    const d = Math.hypot(x - a[0] - t * (b[0] - a[0]), z - a[1] - t * (b[1] - a[1]));
    if (d < best[0]) best = [d, s0 + t * L];
    s0 += L;
  }
  return best[1];
}

/** m² de la sección del modelo a la altura h (corte horizontal, par-impar por renglón) dentro del arroyo. */
function corteEnCalle(tris, calle, h) {
  const segs = [];
  for (const t of tris) {
    const pts = [];
    for (const [p, q] of [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]]) {
      if ((p[2] - h) * (q[2] - h) < 0) { const f = (h - p[2]) / (q[2] - p[2]); pts.push([p[0] + f * (q[0] - p[0]), p[1] + f * (q[1] - p[1])]); }
    }
    if (pts.length === 2) segs.push(pts);
  }
  const xs = calle.p.map((q) => q[0]), zs = calle.p.map((q) => q[1]);
  let n = 0;
  for (let z = Math.min(...zs) - calle.medio; z <= Math.max(...zs) + calle.medio; z += PASO) {
    const cortes = segs.filter(([a, b]) => (a[1] > z) !== (b[1] > z)).map(([a, b]) => a[0] + ((z - a[1]) * (b[0] - a[0])) / (b[1] - a[1])).sort((p, q) => p - q);
    for (let i = 0; i + 1 < cortes.length; i += 2) {
      for (let x = Math.ceil(cortes[i] / PASO) * PASO; x < cortes[i + 1]; x += PASO) {
        if (x >= Math.min(...xs) - calle.medio && x <= Math.max(...xs) + calle.medio && distLinea(calle.p, x, z) < calle.medio) n++;
      }
    }
  }
  return Math.round(n * PASO * PASO * 10) / 10;
}

function planta(tris) {
  const celdas = new Set();
  for (const [a, b, d] of tris) {
    const x0 = Math.floor(Math.min(a[0], b[0], d[0]) / PASO), x1 = Math.ceil(Math.max(a[0], b[0], d[0]) / PASO);
    const z0 = Math.floor(Math.min(a[1], b[1], d[1]) / PASO), z1 = Math.ceil(Math.max(a[1], b[1], d[1]) / PASO);
    const area = (b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(area) < 1e-9) continue; // muro vertical: su planta es una línea
    for (let i = x0; i < x1; i++) for (let k = z0; k < z1; k++) {
      const x = (i + 0.5) * PASO, z = (k + 0.5) * PASO;
      const w = [[a, b], [b, d], [d, a]].map(([p, q]) => (q[0] - p[0]) * (z - p[1]) - (x - p[0]) * (q[1] - p[1]));
      if (w.every((s) => s >= 0) || w.every((s) => s <= 0)) celdas.add(i * 100000 + k);
    }
  }
  let total = 0, toros = 0, sMin = Infinity, sMax = -Infinity;
  const enCalle = Object.fromEntries(CALLES.map((k) => [k.nombre, 0]));
  for (const key of celdas) {
    const i = Math.round(key / 100000), k = key - i * 100000;
    const x = (i + 0.5) * PASO, z = (k + 0.5) * PASO;
    total++;
    for (const calle of CALLES) if (distLinea(calle.p, x, z) < calle.medio) enCalle[calle.nombre]++;
    if (dentro(TOROS, x, z) && distLinea([...TOROS, TOROS[0]], x, z) > TOL) toros++;
    const s = sEje(x, z); sMin = Math.min(sMin, s); sMax = Math.max(sMax, s);
  }
  const m2 = (n) => Math.round(n * PASO * PASO * 10) / 10;
  const r1 = (v) => Math.round(v * 10) / 10;
  return {
    planta: m2(total),
    sobreCalles: Object.fromEntries(Object.entries(enCalle).map(([k, n]) => [k, m2(n)])),
    apoyosEnCalles: Object.fromEntries(CALLES.map((k) => {
      const m = k.p[Math.floor(k.p.length / 2)]; // punto del cruce (aprox.)
      return [k.nombre, corteEnCalle(tris, k, cota(m[0], m[1]) + 1)];
    })),
    sobrePlazaDeToros: m2(toros),
    tramoSobreElEje: [r1(sMin), r1(sMax)], largo: r1(sMax - sMin),
    cruces: CRUCES.map((k) => ({ ...k, distancia: r1(k.s < sMin ? sMin - k.s : k.s > sMax ? k.s - sMax : 0) })),
  };
}

const out = { ejeOSM: 266.1 };
for (const [k, ruta] of [['actual', 'public/models/monumentos/acueducto-el-cubo.glb'], ['propuesta', 'docs/design/ciudad-3d/acueducto-411/propuesta.glb']]) {
  const buf = readFileSync(new URL(ruta, ROOT));
  out[k] = { bytes: buf.length, triangulos: countTriangles(readGlb(buf)), ...planta(triangulos(buf)) };
}
writeFileSync(new URL('medidas.json', AQUI), JSON.stringify(out, null, 2) + '\n');
console.log(JSON.stringify(out, null, 2));
