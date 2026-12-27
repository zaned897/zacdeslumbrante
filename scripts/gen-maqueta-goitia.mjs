#!/usr/bin/env node
// Maqueta del Museo Francisco Goitia (#393, sigue a #351): propuesta «02 · Geometría 3D».
// Dos pabellones laterales con cubierta verde y buhardilla, cuerpo central con terraza y mansarda
// detrás, pórtico de cuatro columnas con balaustrada y escalinata al jardín.
// Referencia de forma (no textura): foto frontal de la Secretaría de Turismo,
// https://www.zacatecastravel.com/detalle_museo.php?museo=1 (exp_museos_goitia_3).
// Se conservan la huella 5766, la posición, la rotación y la escala del registro.
// PROTO: medidas a ojo desde la foto frontal. La parte de atrás y las cubiertas posteriores no se ven en
// ninguna foto pública: se repiten simétricas, sin verificar.
// Uso: node scripts/gen-maqueta-goitia.mjs   (escribe el .glb e imprime bytes y triángulos)
import { readFileSync, writeFileSync } from 'node:fs';
import { COLORES, Maqueta, glb, huella, marco, toLocal } from './lib-maqueta.mjs';

const ID = 'museo-francisco-goitia';
COLORES.azulejo = '#6E9A7E'; // cubiertas de azulejo verde (foto)

const reg = JSON.parse(readFileSync(new URL('../public/data/monumentos.json', import.meta.url), 'utf8')).monuments.find(
  (m) => m.id === ID,
);
const [HUELLA] = reg.buildingIds;
const centro = toLocal(reg.position.lat, reg.position.lng);
const poly = huella(HUELLA).map((p) => ({ x: p.x - centro.x, z: p.z - centro.z }));

// Marco del edificio: u a lo largo del lado más largo, v hacia el frente (el jardín).
let largo = 0;
let ang = 0;
for (let i = 0; i < poly.length; i++) {
  const [a, b] = [poly[i], poly[(i + 1) % poly.length]];
  const l = Math.hypot(b.x - a.x, b.z - a.z);
  if (l > largo) [largo, ang] = [l, Math.atan2(b.z - a.z, b.x - a.x)];
}
// El jardín queda hacia el punto público del museo (22.770253, −102.577554), al frente de la fachada.
const jardin = toLocal(22.770253, -102.577554);
const haciaJardin = { x: jardin.x - centro.x, z: jardin.z - centro.z };
const normal = { x: -Math.sin(ang), z: Math.cos(ang) };
if (normal.x * haciaJardin.x + normal.z * haciaJardin.z < 0) ang += Math.PI;
const f0 = marco({ x: 0, z: 0 }, ang);
const local = (p) => {
  const [co, si] = [Math.cos(ang), Math.sin(ang)];
  return { u: p.x * co + p.z * si, v: -p.x * si + p.z * co };
};
const uv = poly.map(local);
const U0 = Math.min(...uv.map((p) => p.u));
const U1 = Math.max(...uv.map((p) => p.u));
const V0 = Math.min(...uv.map((p) => p.v));
const V1 = Math.max(...uv.map((p) => p.v));
const UC = (U0 + U1) / 2;

const m = new Maqueta();
const P = (u, v, y) => {
  const q = f0.pt(u, v);
  return [q.x, y, q.z];
};
/** Cara plana vista desde `hacia` (vector en el plano u, v, y): ordena los vértices para que mire afuera. */
function cara(mat, pts, hacia) {
  const [a, b, c] = pts;
  const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  const ok = n[0] * hacia[0] + n[1] * hacia[1] + n[2] * hacia[2] >= 0;
  const q = ok ? pts : [...pts].reverse();
  if (q.length === 3) m.tri(mat, ...q);
  else m.quad(mat, ...q);
}
const dir = (du, dv, dy = 0) => {
  const a = f0.pt(du, dv);
  const o = f0.pt(0, 0);
  return [a.x - o.x, dy, a.z - o.z];
};
const caja = (mat, u0, u1, v0, v1, y0, y1, techo = mat) => m.prism(mat, f0.rect(u0, u1, v0, v1), y0, y1, techo);
/** Cubierta a cuatro aguas truncada (mansarda): de un rectángulo abajo a otro metido `d` arriba. */
function mansarda(u0, u1, v0, v1, y0, y1, d) {
  const lo = [P(u0, v0, y0), P(u1, v0, y0), P(u1, v1, y0), P(u0, v1, y0)];
  const hi = [P(u0 + d, v0 + d, y1), P(u1 - d, v0 + d, y1), P(u1 - d, v1 - d, y1), P(u0 + d, v1 - d, y1)];
  const fuera = [dir(0, -1, 0.5), dir(1, 0, 0.5), dir(0, 1, 0.5), dir(-1, 0, 0.5)];
  for (let i = 0; i < 4; i++) cara('azulejo', [lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]], fuera[i]);
  cara('azulejo', hi, [0, 1, 0]);
}
/** Vano oscuro sobre una fachada de frente (v constante), apenas despegado del muro. */
const vano = (u0, u1, v, y0, y1) => cara('carbon', [P(u0, v, y0), P(u1, v, y0), P(u1, v, y1), P(u0, v, y1)], dir(0, 1));

// Medidas (m). La foto muestra dos plantas sobre un basamento con ventanas de sótano.
const BASE = 1.2;
const CORNISA = 9;
const ALA = Math.min(10, (U1 - U0) * 0.27); // ancho de cada pabellón
// La huella es una T: un cuerpo de ~39 × 10 m al frente y otro de ~30 × 13 m detrás. Los pabellones van
// en las puntas del cuerpo delantero y salen 0.6 m al jardín; el central sigue la huella tal cual.
const VC = V1; // frente del cuerpo central (el de la huella)
const VF = V1 + 0.6; // frente de los pabellones
const VA = Math.min(...uv.filter((p) => Math.abs(p.u - UC) > (U1 - U0) / 2 - 1).map((p) => p.v)); // fondo del cuerpo delantero
const huellaPoly = poly.map((p) => ({ x: p.x, z: p.z }));

// Basamento corrido y cuerpos.
m.prism('caliza', huellaPoly, 0, BASE);
for (const [a, b] of [
  [U0, U0 + ALA],
  [U1 - ALA, U1],
]) {
  caja('cantera', a, b, VA, VF, 0, CORNISA, 'cantera');
  caja('caliza', a - 0.2, b + 0.2, VA - 0.2, VF + 0.2, CORNISA, CORNISA + 0.4); // cornisa
  mansarda(a, b, VA, VF, CORNISA + 0.4, CORNISA + 3.8, 2.6);
  // Buhardilla al frente: caja con frontón.
  const um = (a + b) / 2;
  const vb = VF - 1.2;
  caja('caliza', um - 0.9, um + 0.9, vb - 1.2, vb, CORNISA + 0.4, CORNISA + 2.4);
  cara('caliza', [P(um - 1, vb, CORNISA + 2.4), P(um + 1, vb, CORNISA + 2.4), P(um, vb, CORNISA + 3.3)], dir(0, 1));
  cara('azulejo', [P(um - 1, vb, CORNISA + 2.4), P(um, vb, CORNISA + 3.3), P(um, vb - 1.2, CORNISA + 3.3), P(um - 1, vb - 1.2, CORNISA + 2.4)], dir(-1, 0, 1));
  cara('azulejo', [P(um + 1, vb, CORNISA + 2.4), P(um + 1, vb - 1.2, CORNISA + 2.4), P(um, vb - 1.2, CORNISA + 3.3), P(um, vb, CORNISA + 3.3)], dir(1, 0, 1));
  vano(um - 0.4, um + 0.4, vb + 0.02, CORNISA + 0.8, CORNISA + 2);
  // Ventanas: dos por planta.
  for (const y of [BASE + 1, BASE + 4.4]) for (const k of [0.3, 0.7]) vano(a + (b - a) * k - 0.7, a + (b - a) * k + 0.7, VF + 0.02, y, y + 2.2);
}
// Cuerpo central con terraza y mansarda detrás.
m.prism('cantera', huellaPoly, BASE, CORNISA - 0.8, 'caliza');
caja('caliza', U0 + ALA, U1 - ALA, VC - 0.4, VC, CORNISA - 0.8, CORNISA - 0.1); // balaustrada de la terraza
mansarda(U0 + ALA, U1 - ALA, V0, VC - 3, CORNISA - 0.8, CORNISA + 1.2, 1.4); // más baja que los pabellones (foto)
for (const s of [-1, 1]) {
  const u = UC + s * 6.5;
  for (const y of [BASE + 1, BASE + 4.2]) vano(u - 0.8, u + 0.8, VC + 0.02, y, y + 2.1);
  // Buhardilla chica sobre la mansarda central.
  caja('caliza', u - 0.6, u + 0.6, VC - 3.6, VC - 2.6, CORNISA - 0.8, CORNISA + 0.9);
}

// Pórtico: cuatro columnas, entablamento, balaustrada con remates y puerta al fondo.
const PU = 4.2;
const PV = VC + 2;
caja('caliza', UC - PU, UC + PU, VC, PV, BASE, BASE + 0.3);
for (const k of [-3, -1, 1, 3]) {
  const u = UC + (k * PU) / 3.6;
  caja('caliza', u - 0.35, u + 0.35, PV - 0.7, PV, BASE + 0.3, CORNISA - 0.3);
}
caja('caliza', UC - PU, UC + PU, VC, PV, CORNISA - 0.3, CORNISA + 0.5);
caja('caliza', UC - PU, UC + PU, PV - 0.35, PV, CORNISA + 0.5, CORNISA + 1.3);
for (const k of [-3, -1, 1, 3]) {
  const u = UC + (k * PU) / 3.6;
  caja('caliza', u - 0.25, u + 0.25, PV - 0.3, PV + 0.05, CORNISA + 1.3, CORNISA + 2);
}
vano(UC - 1, UC + 1, VC + 0.02, BASE + 0.3, BASE + 3.4);
for (const s of [-1, 1]) vano(UC + s * 2.6 - 0.6, UC + s * 2.6 + 0.6, VC + 0.02, BASE + 0.3, BASE + 3.2);

// Escalinata al jardín, con sus barandales.
const ESC = 6;
const ancho = 3.2;
for (let i = 0; i < ESC; i++) {
  const v0 = PV + i * 0.45;
  caja('caliza', UC - ancho, UC + ancho, v0, v0 + 0.45, 0, BASE - (i * BASE) / ESC);
}
for (const s of [-1, 1]) caja('caliza', UC + s * (ancho + 0.3) - 0.3, UC + s * (ancho + 0.3) + 0.3, PV, PV + ESC * 0.45, 0, BASE + 0.8);

const areaHuella = Math.abs(uv.reduce((s, p, i) => s + p.u * uv[(i + 1) % uv.length].v - uv[(i + 1) % uv.length].u * p.v, 0)) / 2;
console.error(`huella ${areaHuella.toFixed(0)} m², rectángulo ${((U1 - U0) * (V1 - V0)).toFixed(0)} m² (${(U1 - U0).toFixed(1)} × ${(V1 - V0).toFixed(1)} m)`);
const { bytes, triangulos } = glb(m, ID);
writeFileSync(new URL(`../public/models/monumentos/${ID}.glb`, import.meta.url), bytes);
console.log(`${ID}.glb: ${bytes.length} bytes, ${triangulos} triángulos; fachada a ${Math.round(((ang * 180) / Math.PI + 360) % 360)}°`);
