// #412 · Propuesta de maqueta de la Parroquia de Fátima (boceto, no se usa en la app).
// Receta por monumento con lib-maqueta (método de #399): una sola torre central de cantera con aguja
// octagonal del mismo color, portada al oriente, nave con contrafuertes y crucero con hastiales.
// Escribe solo dentro de esta carpeta: propuesta.glb y propuesta.json (tabla de bytes y triángulos).
// Uso: node docs/design/ciudad-3d/fatima-412/receta-fatima.mjs
// PROTO: alturas estimadas a ojo de fotos, sin medición. Ver README.md de esta carpeta.
import { writeFileSync } from 'node:fs';
import { Maqueta, glb, huella, toLocal } from '../../../../scripts/lib-maqueta.mjs';

const HUELLA = 5795; // buildingIds de parroquia-fatima en public/data/monumentos.json
const POS = { lat: 22.770373, lng: -102.57864 };

// Huella relativa a `position` (x al este, z al sur). Cruz latina: brazo largo al oriente.
const o = toLocal(POS.lat, POS.lng);
const h = huella(HUELLA).map((p) => ({ x: p.x - o.x, z: p.z - o.z }));
if (h.length !== 12) throw new Error(`La huella ${HUELLA} cambió (${h.length} vértices); revisa la receta.`);
const [cNO, aNO, aSO, cSO, tS0, tS1, nSO, nSE, nNE, nNO, tN1, tN0] = h;

// PROTO: alturas en metros, estimadas por proporción en las fotos (ver README).
const H = {
  nave: 14, // cornisa de la nave
  crucero: 17, // muros del crucero
  cumbreCrucero: 22.5, // cumbrera del techo a dos aguas del crucero
  flecha: 30, // flecha sobre el crucero
  fuste: 31, // fuste de la torre
  campanario: 38, // remate del campanario
  aguja: 56, // punta de la aguja
};

const m = new Maqueta();
const v = (p, y) => [p.x, y, p.z];

/** Triángulo con la cara hacia `fuera` (vector x, y, z). */
function triFuera(mat, a, b, c, fuera) {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
  if (n[0] * fuera[0] + n[1] * fuera[1] + n[2] * fuera[2] < 0) m.tri(mat, a, c, b);
  else m.tri(mat, a, b, c);
}

/** Pirámide sobre un polígono (x, z) de y0 a la punta yp. */
function piramide(mat, poly, y0, yp) {
  const c = { x: poly.reduce((s, p) => s + p.x, 0) / poly.length, z: poly.reduce((s, p) => s + p.z, 0) / poly.length };
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length];
    const mid = { x: (p.x + q.x) / 2 - c.x, z: (p.z + q.z) / 2 - c.z };
    triFuera(mat, v(p, y0), v(q, y0), [c.x, yp, c.z], [mid.x, 0.3, mid.z]);
  });
}

const rect = (x0, x1, z0, z1) => [
  { x: x0, z: z0 },
  { x: x1, z: z0 },
  { x: x1, z: z1 },
  { x: x0, z: z1 },
];
const poligono = (c, r, n, giro = Math.PI / n) =>
  [...Array(n).keys()].map((i) => ({ x: c.x + r * Math.cos(giro + (2 * Math.PI * i) / n), z: c.z + r * Math.sin(giro + (2 * Math.PI * i) / n) }));

/** Pináculo: base cuadrada y punta. */
function pinaculo(c, lado, y0, yBase, yp) {
  const b = rect(c.x - lado / 2, c.x + lado / 2, c.z - lado / 2, c.z + lado / 2);
  m.prism('cantera', b, y0, yBase);
  piramide('cantera', b, yBase, yp);
}

/** Vano oscuro pegado a un muro vertical: a y b en planta, de y0 a y1, con punta ojival hasta yp. */
function vano(a, b, y0, y1, yp, fuera) {
  const s = 0.06; // separación del muro para que no parpadee
  const [p, q] = [
    { x: a.x + fuera[0] * s, z: a.z + fuera[2] * s },
    { x: b.x + fuera[0] * s, z: b.z + fuera[2] * s },
  ];
  triFuera('carbon', v(p, y0), v(q, y0), v(q, y1), fuera);
  triFuera('carbon', v(p, y0), v(q, y1), v(p, y1), fuera);
  if (yp > y1) triFuera('carbon', v(p, y1), v(q, y1), [(p.x + q.x) / 2, yp, (p.z + q.z) / 2], fuera);
}

/** Hastial triangular sobre un muro de a a b (en planta), de y0 a la punta yp, con grosor hacia `dentro`. */
function hastial(mat, a, b, y0, yp, dentro, grosor = 0.6) {
  const [a2, b2] = [
    { x: a.x + dentro.x * grosor, z: a.z + dentro.z * grosor },
    { x: b.x + dentro.x * grosor, z: b.z + dentro.z * grosor },
  ];
  const top = (p, q) => [(p.x + q.x) / 2, yp, (p.z + q.z) / 2];
  const fuera = [-dentro.x, 0, -dentro.z];
  triFuera(mat, v(a, y0), v(b, y0), top(a, b), fuera);
  triFuera(mat, v(a2, y0), v(b2, y0), top(a2, b2), [dentro.x, 0, dentro.z]);
  for (const [p, p2] of [
    [a, a2],
    [b, b2],
  ]) {
    const lado = [p.x - (a.x + b.x) / 2, 0.5, p.z - (a.z + b.z) / 2];
    triFuera(mat, v(p, y0), top(a, b), top(a2, b2), lado);
    triFuera(mat, v(p, y0), top(a2, b2), v(p2, y0), lado);
  }
}

// 1. Nave: brazo largo al oriente, de cantera, azotea de caliza (en las fotos no se ve techo inclinado).
const nave = [nNO, nSO, nSE, nNE];
m.prism('cantera', nave, 0, H.nave, 'caliza');
// Coro poniente (brazo corto): misma altura que la nave.
m.prism('cantera', [aNO, aSO, cSO, { x: cSO.x, z: cNO.z }, cNO], 0, H.nave, 'caliza');

// 2. Crucero: brazos norte y sur más altos, techo a dos aguas de caliza y hastial de cantera en cada punta.
const xO = -10.26; // muro poniente del crucero
const xE = -2.05; // muro oriente del crucero
const brazo = rect(xO, xE, tN0.z, tS1.z); // PROTO: rectángulo que cubre ambos brazos y el centro
m.prism('cantera', brazo, 0, H.crucero, 'cantera');
const xc = (xO + xE) / 2;
{
  const [z0, z1] = [tN0.z, tS1.z];
  const [a0, a1, b0, b1] = [
    [xO, H.crucero, z0],
    [xO, H.crucero, z1],
    [xE, H.crucero, z0],
    [xE, H.crucero, z1],
  ];
  const [r0, r1] = [
    [xc, H.cumbreCrucero, z0],
    [xc, H.cumbreCrucero, z1],
  ];
  triFuera('caliza', a0, a1, r1, [-1, 1, 0]);
  triFuera('caliza', a0, r1, r0, [-1, 1, 0]);
  triFuera('caliza', b0, r0, r1, [1, 1, 0]);
  triFuera('caliza', b0, r1, b1, [1, 1, 0]);
}
hastial('cantera', { x: xO, z: tN0.z }, { x: xE, z: tN0.z }, H.crucero, H.cumbreCrucero + 1, { x: 0, z: 1 });
hastial('cantera', { x: xO, z: tS1.z }, { x: xE, z: tS1.z }, H.crucero, H.cumbreCrucero + 1, { x: 0, z: -1 });
// Rosetón y lanceta en cada hastial (el norte es el que se ve desde La Bufa).
for (const [z, s] of [
  [tN0.z, -1],
  [tS1.z, 1],
]) {
  vano({ x: xc - 1.6, z }, { x: xc + 1.6, z }, 5, 12, 14, [0, 0, s]);
  const ros = poligono({ x: xc, z: 0 }, 1.5, 8).map((p) => ({ x: p.x, y: 18 + p.z }));
  for (let i = 0; i < ros.length; i++) {
    const [p, q] = [ros[i], ros[(i + 1) % ros.length]];
    triFuera('carbon', [xc, 18, z + s * 0.06], [p.x, p.y, z + s * 0.06], [q.x, q.y, z + s * 0.06], [0, 0, s]);
  }
}
// Flecha sobre el crucero.
const flecha = poligono({ x: xc, z: (nNO.z + nSO.z) / 2 }, 0.9, 8);
piramide('caliza', flecha, H.cumbreCrucero - 0.5, H.flecha);

// 3. Contrafuertes con pináculo a lo largo de la nave (5 tramos).
const zEn = (x, a, b) => a.z + ((x - a.x) * (b.z - a.z)) / (b.x - a.x);
const tramos = [0.4, 3.9, 7.4];
for (const x of tramos) {
  for (const [a, b, s] of [
    [nNO, nNE, -1],
    [nSO, nSE, 1],
  ]) {
    const z = zEn(x, a, b);
    m.prism('cantera', rect(x - 0.6, x + 0.6, s < 0 ? z - 1.4 : z, s < 0 ? z : z + 1.4), 0, 11, 'cantera');
    pinaculo({ x, z: z + s * 0.7 }, 0.9, 11, 12, H.nave + 3);
  }
}
// Ventanas ojivales entre contrafuertes.
for (const x of [2.15, 5.65]) {
  for (const [a, b, s] of [
    [nNO, nNE, -1],
    [nSO, nSE, 1],
  ]) {
    const [p, q] = [
      { x: x - 0.7, z: zEn(x - 0.7, a, b) },
      { x: x + 0.7, z: zEn(x + 0.7, a, b) },
    ];
    vano(p, q, 5, 10, 11.5, [0, 0, s]);
  }
}

// 4. Torre central de la portada, al oriente: fuste de cantera, campanario de caliza con lancetas,
//    cuatro pináculos y aguja octagonal alta de cantera (no oscura).
const T = { x0: 9.0, x1: 15.4, zc: (nNE.z + nSE.z) / 2 };
const lado = T.x1 - T.x0;
const fuste = rect(T.x0, T.x1, T.zc - lado / 2, T.zc + lado / 2);
m.prism('cantera', fuste, 0, H.fuste, 'cantera');
const campanario = rect(T.x0 + 0.5, T.x1 - 0.5, T.zc - lado / 2 + 0.5, T.zc + lado / 2 - 0.5);
m.prism('caliza', campanario, H.fuste, H.campanario, 'cantera');
const cxT = (T.x0 + T.x1) / 2;
const [bx0, bx1, bz0, bz1] = [T.x0 + 0.5, T.x1 - 0.5, T.zc - lado / 2 + 0.5, T.zc + lado / 2 - 0.5];
for (const [a, b, f] of [
  [{ x: bx1, z: T.zc - 1.2 }, { x: bx1, z: T.zc + 1.2 }, [1, 0, 0]],
  [{ x: bx0, z: T.zc - 1.2 }, { x: bx0, z: T.zc + 1.2 }, [-1, 0, 0]],
  [{ x: cxT - 1.2, z: bz0 }, { x: cxT + 1.2, z: bz0 }, [0, 0, -1]],
  [{ x: cxT - 1.2, z: bz1 }, { x: cxT + 1.2, z: bz1 }, [0, 0, 1]],
]) {
  vano(a, b, H.fuste + 1.2, H.campanario - 2.2, H.campanario - 1, f);
}
for (const [x, z] of [
  [T.x0 + 0.6, T.zc - lado / 2 + 0.6],
  [T.x1 - 0.6, T.zc - lado / 2 + 0.6],
  [T.x1 - 0.6, T.zc + lado / 2 - 0.6],
  [T.x0 + 0.6, T.zc + lado / 2 - 0.6],
]) {
  pinaculo({ x, z }, 1.1, H.campanario, H.campanario + 1.5, H.campanario + 5);
}
const aguja = poligono({ x: cxT, z: T.zc }, 2.4, 8);
m.prism('cantera', aguja, H.campanario, H.campanario + 1.5, 'cantera');
piramide('cantera', aguja, H.campanario + 1.5, H.aguja);

// 5. Portada: puerta ojival oscura, gablete de cantera encima, nicho y reloj/rosetón de caliza.
const xF = T.x1;
vano({ x: xF, z: T.zc - 1.4 }, { x: xF, z: T.zc + 1.4 }, 0, 6, 8.2, [1, 0, 0]);
hastial('cantera', { x: xF + 0.9, z: T.zc - 2.3 }, { x: xF + 0.9, z: T.zc + 2.3 }, 8.6, 12.5, { x: -1, z: 0 }, 0.9);
m.prism('cantera', rect(xF, xF + 0.9, T.zc - 2.3, T.zc - 1.6), 0, 8.6);
m.prism('cantera', rect(xF, xF + 0.9, T.zc + 1.6, T.zc + 2.3), 0, 8.6);
vano({ x: xF, z: T.zc - 0.6 }, { x: xF, z: T.zc + 0.6 }, 14, 17, 18, [1, 0, 0]); // nicho
const reloj = poligono({ x: T.zc, z: 0 }, 1.5, 8).map((p) => ({ z: p.x, y: 24 + p.z }));
for (let i = 0; i < reloj.length; i++) {
  const [p, q] = [reloj[i], reloj[(i + 1) % reloj.length]];
  triFuera('caliza', [xF + 0.06, 24, T.zc], [xF + 0.06, p.y, p.z], [xF + 0.06, q.y, q.z], [1, 0, 0]);
}
// Cuerpos bajos a los lados de la torre, con pináculo en la esquina.
for (const [z0, z1, zp] of [
  [nNE.z, T.zc - lado / 2, nNE.z + 0.6],
  [T.zc + lado / 2, nSE.z, nSE.z - 0.6],
]) {
  if (Math.abs(z1 - z0) > 0.2) m.prism('cantera', rect(T.x0, xF, Math.min(z0, z1), Math.max(z0, z1)), 0, H.nave + 1, 'caliza');
  pinaculo({ x: xF - 0.5, z: zp }, 1, H.nave + 1, H.nave + 2, H.nave + 6);
}

const { bytes, triangulos } = glb(m, 'parroquia-fatima-propuesta');
const aqui = new URL('./', import.meta.url);
writeFileSync(new URL('propuesta.glb', aqui), bytes);
const tabla = { archivo: 'propuesta.glb', bytes: bytes.length, triangulos, limites: { bytes: 300 * 1024, triangulos: 20000 } };
writeFileSync(new URL('propuesta.json', aqui), JSON.stringify(tabla, null, 2) + '\n');
console.log(tabla);
