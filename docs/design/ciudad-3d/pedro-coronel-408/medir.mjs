#!/usr/bin/env node
// Mide la maqueta actual y la propuesta del Museo Pedro Coronel (#408): bytes, triángulos y planta.
// La planta de cada modelo se rasteriza a 10 cm (proyección vertical de todos sus triángulos) y se
// compara con la huella 7107 y con la del Templo de Santo Domingo (8878). Una celda cuenta como
// «fuera» si su centro queda a más de 15 cm del polígono (tolerancia de borde, como en #441).
// Uso: node docs/design/ciudad-3d/pedro-coronel-408/medir.mjs   (escribe medidas.json aquí)
import { readFileSync, writeFileSync } from 'node:fs';
import { readGlb, countTriangles } from '../../../../scripts/check-monumentos.mjs';
import { huella, toLocal } from '../../../../scripts/lib-maqueta.mjs';

const ROOT = new URL('../../../../', import.meta.url);
const AQUI = new URL('./', import.meta.url);
const c = toLocal(22.776316, -102.57372); // posición del registro (rotación 0, escala 1)
const rel = (p) => p.map((q) => [q.x - c.x, q.z - c.z]);
const TEMPLO = rel(huella(7107));
const CATEDRAL = [rel(huella(8878))]; // el vecino: Templo de Santo Domingo
const PASO = 0.1, TOL = 0.15;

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
      const idx = p.indices !== undefined ? leer(p.indices) : pos.map((_, i) => i).filter((i) => i < pos.length / 3);
      for (let i = 0; i + 2 < idx.length; i += 3) tris.push([0, 1, 2].map((j) => [pos[idx[i + j] * 3] + tx, pos[idx[i + j] * 3 + 2] + tz]));
    }
  }
  return tris;
}

const dentro = (P, x, z) => { let s = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) s = !s; } return s; };
const distBorde = (P, x, z) => { let d = Infinity; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [ax, az] = P[j], [bx, bz] = P[i]; const L = (bx - ax) ** 2 + (bz - az) ** 2; const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / L)); d = Math.min(d, Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az))); } return d; };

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
  let total = 0, fuera = 0, sobreTemplo = 0;
  for (const key of celdas) {
    const i = Math.round(key / 100000), k = key - i * 100000;
    const x = (i + 0.5) * PASO, z = (k + 0.5) * PASO;
    total++;
    if (!dentro(TEMPLO, x, z) && distBorde(TEMPLO, x, z) > TOL) fuera++;
    if (CATEDRAL.some((P) => dentro(P, x, z) && distBorde(P, x, z) > TOL)) sobreTemplo++;
  }
  const m2 = (n) => Math.round(n * PASO * PASO * 10) / 10;
  return { planta: m2(total), fuera: m2(fuera), sobreTemplo: m2(sobreTemplo) };
}

const area = (P) => Math.abs(P.reduce((s, [x, z], i) => { const [x2, z2] = P[(i + 1) % P.length]; return s + x * z2 - x2 * z; }, 0)) / 2;
// Las dos huellas comparten un muro: tramos de la 7107 con los dos extremos a menos de 0.5 m del borde de la 8878.
const T8878 = CATEDRAL[0];
const comun = TEMPLO.reduce((s, p, i) => { const q = TEMPLO[(i + 1) % TEMPLO.length]; return distBorde(T8878, ...p) < 0.5 && distBorde(T8878, ...q) < 0.5 ? s + Math.hypot(q[0] - p[0], q[1] - p[1]) : s; }, 0);
const out = { huella: Math.round(area(TEMPLO)), muroComunConTemplo: Math.round(comun * 10) / 10 };
for (const [k, ruta] of [['actual', 'public/models/monumentos/museo-pedro-coronel.glb'], ['propuesta', 'docs/design/ciudad-3d/pedro-coronel-408/propuesta.glb']]) {
  const buf = readFileSync(new URL(ruta, ROOT));
  out[k] = { bytes: buf.length, triangulos: countTriangles(readGlb(buf)), ...planta(triangulos(buf)) };
}
writeFileSync(new URL('medidas.json', AQUI), JSON.stringify(out, null, 2) + '\n');
console.log(JSON.stringify(out, null, 2));
