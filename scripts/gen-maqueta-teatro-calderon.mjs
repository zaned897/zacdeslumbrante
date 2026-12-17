#!/usr/bin/env node
// Maqueta del Teatro Fernando Calderón, sobre Av. Hidalgo (#394, seguimiento de #337).
// Huella 7077 de centro-edificios.json: casi un rectángulo de 26.6 × 50–57 m. Su lado corto del
// sureste (vértices 0 y 1) da a Av. Hidalgo, a unos 9 m del eje de la calle: ahí va la fachada.
// Fuentes de la fachada (consultadas el 2026-12-16; se usan como referencia, no como texturas):
// - Wikipedia, «Teatro Calderón (Zacatecas)»: neorrenacentista; en el cuerpo inferior 5 puertas en
//   arcos de medio punto, entre cuatro columnas adosadas y dos pilares en los extremos, de capitel
//   jónico; encima un entablamento con friso liso y cornisa denticulada.
// - INAH, foto del día «Teatro Calderón de Zacatecas»: George E. King, obra de 1891 a 1897.
// Revisión del dueño en #399 (17 dic): la fachada va 1 m adentro del paño de la huella para que
// cornisas, balcones y columnas no salgan a la banqueta, y cada cuerpo se mide desde su suelo real
// (centro-terreno): la app asienta el modelo en la esquina más baja, la del suroeste de la fachada, y el
// terreno sube unos 4 m hacia el fondo.
// PROTO: sin medición ni planos. Van a ojo las alturas, el cuerpo superior (ventanas en arco con
// balcón, alineadas con las puertas), la balaustrada y el ático central del remate, y toda la
// cubierta: nave de la sala a dos aguas y caja escénica más alta al fondo. No se confirmó con una
// vista elevada.
// Uso: node scripts/gen-maqueta-teatro-calderon.mjs   (escribe el .glb e imprime la entrada del registro)
// glTF: Y arriba, 1 unidad = 1 m, piso en y = 0, origen en `position`; con rotación 0, +X al este y
// −Z al norte. Sin compresión: el chequeo acepta glTF plano.
import { readFileSync, writeFileSync } from 'node:fs';
import { Maqueta, fromLocal, glb, huella, marco, redondea, toLocal } from './lib-maqueta.mjs';

const ID = 'teatro-calderon';
const HUELLA = 7077;
// Se conserva la posición del registro (la de la maqueta de #337): el origen no se mueve.
const POSICION = { lat: 22.77512, lng: -102.57343 };

// PROTO: alturas en metros.
const PB = 7.4; // planta baja: puertas en arco
const ENTABLAMENTO = [PB, 8.4, 8.8]; // friso y cornisa
const ALTA = 15; // cuerpo superior
const CORNISA = 15.6;
const PRETIL = 16.8; // balaustrada
const ATICO = 19.2; // remate central
const MUROS = 13; // muros laterales y de la sala
const CUMBRERA_SALA = 17;
const CAJA_ESCENICA = [20, 21.6]; // muros y cumbrera
const RETRANQUEO = 1; // la fachada va 1 m adentro del paño: lo que vuela cae sobre la línea de la huella

const centro = toLocal(POSICION.lat, POSICION.lng);
const poly = huella(HUELLA).map((p) => ({ x: p.x - centro.x, z: p.z - centro.z }));

// Marco de la fachada: u a lo largo de Av. Hidalgo (−13.3 a 13.3) y d hacia el fondo (0 en el paño).
const [a, b] = [poly[0], poly[1]];
const W = Math.hypot(b.x - a.x, b.z - a.z);
const f = marco({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, Math.atan2(b.z - a.z, b.x - a.x));
const interior = poly.reduce((s, p) => ({ x: s.x + p.x / poly.length, z: s.z + p.z / poly.length }), { x: 0, z: 0 });
const signo = (() => {
  const q = f.pt(0, -1);
  return Math.hypot(q.x - interior.x, q.z - interior.z) < Math.hypot(a.x - interior.x, a.z - interior.z) ? -1 : 1;
})();
/** Punto 3D en el marco: d > 0 hacia adentro, d < 0 sobresale a la calle. */
const P = (u, d, y) => {
  const { x, z } = f.pt(u, signo * (d + RETRANQUEO));
  return [x, y, z];
};

// Relieve real (centro-terreno: uint16 LE, filas de norte a sur, valor = (h − 2000) × 10), bilineal.
const TERRENO = JSON.parse(readFileSync(new URL('../public/data/centro-terreno.json', import.meta.url), 'utf8'));
const ALTURAS = new Uint16Array(readFileSync(new URL('../public/data/centro-terreno.bin', import.meta.url)).buffer.slice(0));
function altura({ x, z }) {
  const { lat, lng } = fromLocal({ x: x + centro.x, z: z + centro.z });
  const [Wb, Sb, Eb, Nb] = TERRENO.bbox;
  const fx = ((lng - Wb) / (Eb - Wb)) * (TERRENO.cols - 1);
  const fy = ((Nb - lat) / (Nb - Sb)) * (TERRENO.rows - 1);
  const [x0, y0] = [Math.floor(fx), Math.floor(fy)];
  const [tx, ty] = [fx - x0, fy - y0];
  const g = (i, j) => 2000 + ALTURAS[j * TERRENO.cols + i] / 10;
  return g(x0, y0) * (1 - tx) * (1 - ty) + g(x0 + 1, y0) * tx * (1 - ty) + g(x0, y0 + 1) * (1 - tx) * ty + g(x0 + 1, y0 + 1) * tx * ty;
}
/** Suelo bajo (u, d) sobre la esquina más baja de la huella, donde la app asienta el modelo. */
const BASE = Math.min(...poly.map(altura));
const suelo = (u, d) => {
  const [x, , z] = P(u, d, 0);
  return redondea(altura({ x, z }) - BASE, 1);
};

const m = new Maqueta();
const resta = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const cruz = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
const punto = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];

/** Cara plana y convexa en abanico, con la normal hacia `fuera`. */
function cara(mat, pts, fuera) {
  const n = cruz(resta(pts[1], pts[0]), resta(pts[2], pts[0]));
  const lista = punto(n, fuera) < 0 ? [...pts].reverse() : pts;
  for (let i = 1; i + 1 < lista.length; i++) m.tri(mat, lista[0], lista[i], lista[i + 1]);
}

/** Sólido convexo dado por sus caras; cada una mira lejos del centro del sólido. */
function solido(mat, caras) {
  const todos = caras.flat();
  const c = [0, 1, 2].map((k) => todos.reduce((s, p) => s + p[k], 0) / todos.length);
  for (const [i, pts] of caras.entries()) {
    const mc = [0, 1, 2].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length);
    cara(Array.isArray(mat) ? mat[i] : mat, pts, resta(mc, c));
  }
}

/** Caja en el marco de la fachada (sin piso). */
function caja(mat, u0, u1, d0, d1, y0, y1, techo = mat) {
  const q = (u, d, y) => P(u, d, y);
  solido(
    [mat, mat, mat, mat, techo],
    [
      [q(u0, d0, y0), q(u1, d0, y0), q(u1, d0, y1), q(u0, d0, y1)],
      [q(u0, d1, y0), q(u1, d1, y0), q(u1, d1, y1), q(u0, d1, y1)],
      [q(u0, d0, y0), q(u0, d1, y0), q(u0, d1, y1), q(u0, d0, y1)],
      [q(u1, d0, y0), q(u1, d1, y0), q(u1, d1, y1), q(u1, d0, y1)],
      [q(u0, d0, y1), q(u1, d0, y1), q(u1, d1, y1), q(u0, d1, y1)],
    ],
  );
}

/** Placa en arco de medio punto (vano oscuro) en el plano de la fachada, de d0 a d1. */
function arco(mat, uc, ancho, y0, yArranque, d0, d1, lados = 8) {
  const r = ancho / 2;
  const perfil = [[uc - r, y0], [uc + r, y0]];
  for (let k = 0; k <= lados; k++) {
    const t = (Math.PI * k) / lados;
    perfil.push([uc + r * Math.cos(t), yArranque + r * Math.sin(t)]);
  }
  const frente = perfil.map(([u, y]) => P(u, d0, y));
  const atras = perfil.map(([u, y]) => P(u, d1, y));
  const caras = [frente, atras];
  for (let i = 0; i < perfil.length; i++) {
    const j = (i + 1) % perfil.length;
    if (Math.hypot(perfil[i][0] - perfil[j][0], perfil[i][1] - perfil[j][1]) < 1e-6) continue;
    caras.push([frente[i], frente[j], atras[j], atras[i]]);
  }
  solido(mat, caras);
}

/** Columna octagonal adosada, de y0 a y1, con su centro en (u, d). */
function columna(mat, u, d, r, y0, y1) {
  const anillo = (y) => [...Array(8).keys()].map((k) => {
    const t = (2 * Math.PI * k) / 8 + Math.PI / 8;
    return P(u + r * Math.cos(t), d + r * Math.sin(t), y);
  });
  const [lo, hi] = [anillo(y0), anillo(y1)];
  solido(mat, [hi, ...lo.map((p, k) => [p, lo[(k + 1) % 8], hi[(k + 1) % 8], hi[k]])]);
}

/** Nave a dos aguas, con la cumbrera a lo largo de d. */
function dosAguas(muro, techo, u0, u1, d0, d1, y0, yAlero, yCumbrera) {
  caja(muro, u0, u1, d0, d1, y0, yAlero);
  const uc = (u0 + u1) / 2;
  const vuelo = 0.4;
  const [ua, ub] = [u0 - vuelo, u1 + vuelo];
  solido(
    [muro, muro, techo, techo],
    [
      [P(u0, d0, yAlero), P(u1, d0, yAlero), P(uc, d0, yCumbrera)],
      [P(u0, d1, yAlero), P(u1, d1, yAlero), P(uc, d1, yCumbrera)],
      [P(ua, d0, yAlero - 0.3), P(uc, d0, yCumbrera), P(uc, d1, yCumbrera), P(ua, d1, yAlero - 0.3)],
      [P(ub, d0, yAlero - 0.3), P(uc, d0, yCumbrera), P(uc, d1, yCumbrera), P(ub, d1, yAlero - 0.3)],
    ],
  );
}

// 1 · Volumen: la huella completa a la altura de los muros laterales (no se duplica ni se sale).
const SUELOS = { fachada: 0, muros: suelo(0, 28), sala: suelo(0, 22), cajaEscenica: suelo(0, 41) };
// La huella con el paño de la fachada recorrido RETRANQUEO hacia adentro.
const base = poly.map((p, i) => {
  if (i > 1) return p;
  const [x, , z] = P(i === 0 ? -W / 2 : W / 2, 0, 0);
  return { x, z };
});
m.prism('cantera', base, 0, MUROS + SUELOS.muros, 'caliza');
// Cuerpo de la fachada, más alto, en los primeros 8 m de fondo.
caja('cantera', -W / 2, W / 2, 0, 8, 0, CORNISA, 'caliza');
// Sala: nave a dos aguas sobre los muros. Caja escénica más alta al fondo.
const [s1, s2] = [SUELOS.sala, SUELOS.cajaEscenica];
dosAguas('cantera', 'carbon', -W / 2 + 2.5, W / 2 - 2.5, 8, 35, MUROS + s1, MUROS + s1 + 0.4, CUMBRERA_SALA + s1);
dosAguas('cantera', 'carbon', -W / 2 + 3, W / 2 - 3, 35, 45, MUROS + s1, CAJA_ESCENICA[0] + s2, CAJA_ESCENICA[1] + s2);

// 2 · Fachada: cinco calles entre dos pilares extremos y cuatro columnas adosadas.
const PILAR = 1.6;
const calle = (W - 2 * PILAR) / 5;
const ejes = [...Array(5).keys()].map((i) => -W / 2 + PILAR + calle * (i + 0.5));
const limites = [...Array(4).keys()].map((i) => -W / 2 + PILAR + calle * (i + 1));
// Pilares extremos de caliza que enmarcan la portada.
for (const s of [-1, 1]) caja('caliza', s * (W / 2 - PILAR / 2) - PILAR / 2, s * (W / 2 - PILAR / 2) + PILAR / 2, -0.5, 0.2, 0, ENTABLAMENTO[0]);
// Columnas jónicas adosadas en planta baja.
for (const u of limites) columna('caliza', u, -0.1, 0.42, 0, ENTABLAMENTO[0]);
// Cinco puertas en arco de medio punto.
for (const u of ejes) arco('carbon', u, 2.6, 0, 4.6, -0.06, 0.3);
// Entablamento: friso liso y cornisa volada.
caja('caliza', -W / 2, W / 2, -0.7, 0.2, ENTABLAMENTO[0], ENTABLAMENTO[1]);
caja('caliza', -W / 2, W / 2, -1.0, 0.2, ENTABLAMENTO[1], ENTABLAMENTO[2]);
// PROTO: cuerpo superior con pilastras, ventanas en arco y balcones, alineados con la planta baja.
for (const u of limites) caja('caliza', u - 0.4, u + 0.4, -0.3, 0.2, ENTABLAMENTO[2], ALTA);
for (const s of [-1, 1]) caja('caliza', s * (W / 2 - PILAR / 2) - PILAR / 2, s * (W / 2 - PILAR / 2) + PILAR / 2, -0.3, 0.2, ENTABLAMENTO[2], ALTA);
for (const u of ejes) {
  arco('carbon', u, 1.8, 9.8, 12.6, -0.06, 0.3);
  caja('caliza', u - 1.4, u + 1.4, -0.9, 0.2, 9.4, 9.8); // losa del balcón
  caja('carbon', u - 1.3, u + 1.3, -0.9, -0.75, 9.8, 10.8); // barandal
}
// Cornisa superior, balaustrada con pedestales y ático central.
caja('caliza', -W / 2, W / 2, -0.9, 0.2, ALTA, CORNISA);
caja('caliza', -W / 2, W / 2, -0.2, 0.4, CORNISA, PRETIL - 0.4);
caja('carbon', -W / 2, W / 2, -0.1, 0.3, PRETIL - 0.4, PRETIL - 0.2);
caja('caliza', -W / 2, W / 2, -0.25, 0.45, PRETIL - 0.2, PRETIL);
for (const u of [-W / 2 + PILAR / 2, ...limites, W / 2 - PILAR / 2]) caja('caliza', u - 0.4, u + 0.4, -0.3, 0.5, CORNISA, PRETIL + 0.5);
caja('cantera', ejes[1], ejes[3], -0.2, 1.2, PRETIL, ATICO, 'caliza');
caja('caliza', ejes[1] - 0.3, ejes[3] + 0.3, -0.35, 1.3, ATICO, ATICO + 0.4);

const { bytes, triangulos } = glb(m, ID);
writeFileSync(new URL(`../public/models/monumentos/${ID}.glb`, import.meta.url), bytes);
console.error(`${ID}.glb: ${bytes.length} bytes, ${triangulos} triángulos; fachada de ${redondea(W, 1)} m; suelos ${JSON.stringify(SUELOS)}`);
console.log(
  JSON.stringify(
    {
      id: ID,
      buildingIds: [HUELLA],
      model: `/models/monumentos/${ID}.glb`,
      position: POSICION,
      rotation: 0,
      scale: 1,
      license: 'CC0 1.0; huella de Overture Maps y OpenStreetMap (ODbL 1.0)',
      author: 'Maqueta generada con scripts/gen-maqueta-teatro-calderon.mjs (zacdeslumbrante)',
      poiId: 'teatro-calderon',
      // Rumbo 310: la cámara llega desde Av. Hidalgo y ve la fachada (la de #337 veía la espalda).
      focus: { heading: 310, tilt: 58, range: 320 },
    },
    null,
    2,
  ),
);

