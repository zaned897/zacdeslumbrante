// #412 · Propuesta de maqueta de la Parroquia de Fátima (boceto; la app todavía no la carga).
// Receta por monumento con lib-maqueta (método de #399): una sola torre central de cantera con aguja
// octagonal del mismo color, portada al oriente, nave con contrafuertes y crucero con hastiales.
// Todo cabe en la huella 5795, y cada cuerpo se mide desde el suelo real (centro-terreno): la app asienta
// el modelo en la esquina más baja de la huella (src/scene3d/monuments.ts) y el terreno sube unos 6 m al
// poniente, así que un cuerpo del lado alto necesita más altura para verse igual desde la calle.
// Escribe solo dentro de esta carpeta: propuesta.glb y propuesta.json (bytes y triángulos).
// Uso: node docs/design/ciudad-3d/fatima-412/receta-fatima.mjs
// PROTO: alturas estimadas por proporción en fotos, sin medición. Ver README.md de esta carpeta.
import { readFileSync, writeFileSync } from 'node:fs';
import { Maqueta, fromLocal, glb, huella, toLocal } from '../../../../scripts/lib-maqueta.mjs';

const HUELLA = 5795; // buildingIds de parroquia-fatima en public/data/monumentos.json
const POS = { lat: 22.770373, lng: -102.57864 }; // su position
const DATA = new URL('../../../../public/data/', import.meta.url);

// Huella relativa a `position` (x al este, z al sur). Cruz latina: brazo largo (nave) al oriente.
const o = toLocal(POS.lat, POS.lng);
const h = huella(HUELLA).map((p) => ({ x: p.x - o.x, z: p.z - o.z }));
if (h.length !== 12) throw new Error(`La huella ${HUELLA} cambió (${h.length} vértices); revisa la receta.`);
const [cNO, aNO, aSO, cSO, tS0, tS1, nSO, nSE, nNE, nNO, tN1, tN0] = h;

// Suelo real con muestreo bilineal, en metros sobre la esquina más baja de la huella.
const meta = JSON.parse(readFileSync(new URL('centro-terreno.json', DATA), 'utf8'));
const bin = readFileSync(new URL('centro-terreno.bin', DATA));
const v16 = new Uint16Array(bin.buffer, bin.byteOffset, bin.length / 2);
function altura({ lat, lng }) {
  const [W, S, E, N] = meta.bbox;
  const fx = ((lng - W) / (E - W)) * (meta.cols - 1);
  const fy = ((N - lat) / (N - S)) * (meta.rows - 1);
  const [x0, y0] = [Math.floor(fx), Math.floor(fy)];
  const [tx, ty] = [fx - x0, fy - y0];
  const g = (x, y) => v16[y * meta.cols + x] / 10;
  return g(x0, y0) * (1 - tx) * (1 - ty) + g(x0 + 1, y0) * tx * (1 - ty) + g(x0, y0 + 1) * (1 - tx) * ty + g(x0 + 1, y0 + 1) * tx * ty;
}
const alturaLocal = (x, z) => altura(fromLocal({ x: x + o.x, z: z + o.z }));
const BASE = Math.min(...h.map((p) => alturaLocal(p.x, p.z)));
const suelo = (x, z) => Math.round((alturaLocal(x, z) - BASE) * 10) / 10;

// PROTO: alturas sobre el suelo de cada cuerpo, estimadas por proporción en las fotos (ver README).
const H = {
  nave: 14, // cornisa de la nave
  crucero: 17, // muros del crucero
  cumbre: 5.5, // de la cornisa del crucero a su cumbrera
  flecha: 8, // flecha sobre la cumbrera
  fuste: 31, // fuste de la torre
  campanario: 38, // remate del campanario
  aguja: 56, // punta de la aguja
};

const m = new Maqueta();
const v = (p, y) => [p.x, y, p.z];
const mid = (a, b) => ({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
const zEn = (x, a, b) => a.z + ((x - a.x) * (b.z - a.z)) / (b.x - a.x);
const rect = (x0, x1, z0, z1) => [
  { x: x0, z: z0 },
  { x: x1, z: z0 },
  { x: x1, z: z1 },
  { x: x0, z: z1 },
];
const poligono = (c, r, n, giro = Math.PI / n) =>
  [...Array(n).keys()].map((i) => ({ x: c.x + r * Math.cos(giro + (2 * Math.PI * i) / n), z: c.z + r * Math.sin(giro + (2 * Math.PI * i) / n) }));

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
    const e = mid(p, q);
    triFuera(mat, v(p, y0), v(q, y0), [c.x, yp, c.z], [e.x - c.x, 0.3, e.z - c.z]);
  });
}

/** Pináculo: base cuadrada y punta. */
function pinaculo(c, lado, y0, yBase, yp) {
  const b = rect(c.x - lado / 2, c.x + lado / 2, c.z - lado / 2, c.z + lado / 2);
  m.prism('cantera', b, y0, yBase);
  piramide('cantera', b, yBase, yp);
}

/** Normal hacia fuera (en planta) del muro de a a b, del lado contrario a `centro`. */
function fueraDe(a, b, centro) {
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  const len = Math.hypot(dx, dz);
  const n = [-dz / len, 0, dx / len];
  const e = mid(a, b);
  return n[0] * (centro.x - e.x) + n[2] * (centro.z - e.z) > 0 ? n.map((k) => -k) : n;
}

/** Vano oscuro pegado a un muro: de a a b en planta, de y0 a y1, con punta ojival hasta yp. */
function vano(a, b, y0, y1, yp, fuera, mat = 'carbon') {
  const s = 0.05; // separación del muro para que no parpadee
  const [p, q] = [a, b].map((r) => ({ x: r.x + fuera[0] * s, z: r.z + fuera[2] * s }));
  triFuera(mat, v(p, y0), v(q, y0), v(q, y1), fuera);
  triFuera(mat, v(p, y0), v(q, y1), v(p, y1), fuera);
  if (yp > y1) triFuera(mat, v(p, y1), v(q, y1), [(p.x + q.x) / 2, yp, (p.z + q.z) / 2], fuera);
}

/** Disco de n lados pegado a un muro (rosetón o reloj): centro c, dirección del muro dir, altura y. */
function disco(mat, c, dir, y, r, fuera, n = 8) {
  const s = 0.06;
  const pts = [...Array(n).keys()].map((i) => {
    const t = Math.PI / n + (2 * Math.PI * i) / n;
    return [c.x + dir.x * r * Math.cos(t) + fuera[0] * s, y + r * Math.sin(t), c.z + dir.z * r * Math.cos(t) + fuera[2] * s];
  });
  const cc = [c.x + fuera[0] * s, y, c.z + fuera[2] * s];
  pts.forEach((p, i) => triFuera(mat, cc, p, pts[(i + 1) % n], fuera));
}

/** Hastial triangular sobre un muro de a a b, de y0 a la punta yp, con grosor hacia `dentro`. */
function hastial(mat, a, b, y0, yp, dentro, grosor = 0.6) {
  const [a2, b2] = [a, b].map((p) => ({ x: p.x + dentro.x * grosor, z: p.z + dentro.z * grosor }));
  const top = (p, q) => [(p.x + q.x) / 2, yp, (p.z + q.z) / 2];
  triFuera(mat, v(a, y0), v(b, y0), top(a, b), [-dentro.x, 0, -dentro.z]);
  triFuera(mat, v(a2, y0), v(b2, y0), top(a2, b2), [dentro.x, 0, dentro.z]);
  const e = mid(a, b);
  for (const [p, p2] of [
    [a, a2],
    [b, b2],
  ]) {
    const lado = [p.x - e.x, 0.5, p.z - e.z];
    triFuera(mat, v(p, y0), top(a, b), top(a2, b2), lado);
    triFuera(mat, v(p, y0), top(a2, b2), v(p2, y0), lado);
  }
}

// 1. Torre de la portada, al oriente (se define primero porque la nave termina en ella).
const xF = 14.4; // frente de la torre; la portada sobresale 0.9 m y queda a 0.1 m del borde (15.4)
const zc = (zEn(xF, nNE, nNO) + zEn(xF, nSE, nSO)) / 2;
const L = 6.4; // lado de la torre
const T = { x0: xF - L, x1: xF, z0: zc - L / 2, z1: zc + L / 2 };
const gT = suelo(xF - L / 2, zc);

// 2. Nave (brazo largo): muros 1 m adentro de la huella para que los contrafuertes caigan dentro de
//    ella; azotea de caliza (en las fotos no se ve techo inclinado).
const RET = 1.0;
const naveN = (x) => ({ x, z: zEn(x, nNO, nNE) + RET });
const naveS = (x) => ({ x, z: zEn(x, nSO, nSE) - RET });
const xNaveE = T.x0 + 0.5;
const gNave = suelo((nNO.x + xNaveE) / 2, 0);
m.prism('cantera', [naveN(nNO.x), naveS(nNO.x), naveS(xNaveE), naveN(xNaveE)], 0, gNave + H.nave, 'caliza');

// 3. Coro poniente (brazo corto), a la altura de la nave sobre su propio suelo.
m.prism('cantera', [cNO, aNO, aSO, cSO], 0, suelo((aNO.x + cNO.x) / 2, (aNO.z + aSO.z) / 2) + H.nave, 'caliza');

// 4. Crucero con el contorno exacto de sus brazos, más alto que la nave; techo a dos aguas de caliza,
//    hastial de cantera con lanceta y rosetón al norte y al sur, y una flecha en el cruce.
const centroCru = mid(mid(tN0, tN1), mid(tS0, tS1));
const gCru = suelo(centroCru.x, centroCru.z);
const yCru = gCru + H.crucero;
const yCumbre = yCru + H.cumbre;
m.prism('cantera', [tN0, tN1, nNO, nSO, tS1, tS0, cSO, cNO], 0, yCru, 'cantera');
// El techo cubre la franja que tienen en común los dos brazos (x de tN0 a tS1), para no salirse de la
// huella donde los brazos se tuercen; lo que queda fuera de esa franja es azotea de cantera.
const [xO, xE] = [Math.max(tN0.x, tS0.x), Math.min(tN1.x, tS1.x)];
const borde = (a, b) => [{ x: xO, z: zEn(xO, a, b) }, { x: xE, z: zEn(xE, a, b) }];
const [hN, hS] = [borde(tN0, tN1), borde(tS0, tS1)];
const [rN, rS] = [mid(...hN), mid(...hS)];
for (const [a, b, f] of [
  [hN[0], hS[0], [-1, 1, 0]],
  [hN[1], hS[1], [1, 1, 0]],
]) {
  triFuera('caliza', v(a, yCru), v(b, yCru), v(rS, yCumbre), f);
  triFuera('caliza', v(a, yCru), v(rS, yCumbre), v(rN, yCumbre), f);
}
for (const [a, b] of [hN, hS]) {
  const f = fueraDe(a, b, centroCru);
  hastial('cantera', a, b, yCru, yCumbre + 1, { x: -f[0], z: -f[2] });
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  const dir = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
  vano(lerp(a, b, 0.5 - 1.6 / len), lerp(a, b, 0.5 + 1.6 / len), gCru + 5, gCru + 12, gCru + 14, f);
  disco('carbon', mid(a, b), dir, yCru + 1.6, 1.4, f);
}
piramide('caliza', poligono(mid(rN, rS), 0.9, 8), yCumbre - 0.5, yCumbre + H.flecha);

// 5. Contrafuertes con pináculo a lo largo de la nave: del muro al borde de la huella (tramos de 3.5 m).
for (const x of [0.4, 3.9, 7.4]) {
  for (const [a, b, s] of [
    [nNO, nNE, 1],
    [nSO, nSE, -1],
  ]) {
    const zH = zEn(x, a, b); // borde de la huella
    const zM = zH + s * RET; // cara del muro
    const g = suelo(x, zH);
    m.prism('cantera', rect(x - 0.6, x + 0.6, Math.min(zH, zM), Math.max(zH, zM)), 0, g + 11, 'cantera');
    pinaculo({ x, z: (zH + zM) / 2 }, 0.8, g + 11, g + 12, g + 16);
  }
}
for (const x of [2.15, 5.65]) {
  for (const [lado, f] of [
    [naveN, [0, 0, -1]],
    [naveS, [0, 0, 1]],
  ]) {
    vano(lado(x - 0.7), lado(x + 0.7), gNave + 5, gNave + 10, gNave + 11.5, f); // ventanas ojivales
  }
}

// 6. Torre: fuste y campanario de cantera (lancetas en sus cuatro caras), cuatro pináculos y aguja
//    octagonal alta de cantera.
m.prism('cantera', rect(T.x0, T.x1, T.z0, T.z1), 0, gT + H.fuste, 'caliza');
const k = 0.5; // retranqueo del campanario
const [bx0, bx1, bz0, bz1] = [T.x0 + k, T.x1 - k, T.z0 + k, T.z1 - k];
const [yF, yC] = [gT + H.fuste, gT + H.campanario];
m.prism('cantera', rect(bx0, bx1, bz0, bz1), yF, yC, 'cantera');
const cx = (T.x0 + T.x1) / 2;
for (const [a, b, f] of [
  [{ x: bx1, z: zc - 1.4 }, { x: bx1, z: zc + 1.4 }, [1, 0, 0]],
  [{ x: bx0, z: zc - 1.4 }, { x: bx0, z: zc + 1.4 }, [-1, 0, 0]],
  [{ x: cx - 1.4, z: bz0 }, { x: cx + 1.4, z: bz0 }, [0, 0, -1]],
  [{ x: cx - 1.4, z: bz1 }, { x: cx + 1.4, z: bz1 }, [0, 0, 1]],
]) {
  vano(a, b, yF + 1.2, yC - 2.2, yC - 1, f); // lancetas pareadas, simplificadas en una
}
for (const [x, z] of [
  [T.x0 + 0.6, T.z0 + 0.6],
  [T.x1 - 0.6, T.z0 + 0.6],
  [T.x1 - 0.6, T.z1 - 0.6],
  [T.x0 + 0.6, T.z1 - 0.6],
]) {
  pinaculo({ x, z }, 1.1, yC, yC + 1.5, yC + 5);
}
const aguja = poligono({ x: cx, z: zc }, 2.4, 8);
m.prism('caliza', aguja, yC, yC + 1.2, 'cantera');
piramide('cantera', aguja, yC + 1.2, gT + H.aguja);

// 7. Portada: puerta ojival oscura, gablete de cantera encima, nicho y reloj o rosetón de caliza.
const xP = xF + 0.9;
vano({ x: xP, z: zc - 1.4 }, { x: xP, z: zc + 1.4 }, 0, gT + 6, gT + 8.2, [1, 0, 0]);
m.prism('cantera', rect(xF, xP, zc - 2.3, zc - 1.6), 0, gT + 8.6);
m.prism('cantera', rect(xF, xP, zc + 1.6, zc + 2.3), 0, gT + 8.6);
m.prism('cantera', rect(xF, xP, zc - 1.6, zc + 1.6), gT + 6.6, gT + 8.6); // dintel sobre la puerta
hastial('cantera', { x: xP, z: zc - 2.3 }, { x: xP, z: zc + 2.3 }, gT + 8.6, gT + 12.5, { x: -1, z: 0 }, 0.9);
vano({ x: xF, z: zc - 0.6 }, { x: xF, z: zc + 0.6 }, gT + 14, gT + 17, gT + 18, [1, 0, 0]); // nicho
disco('caliza', { x: xF, z: zc }, { x: 0, z: 1 }, gT + 24, 1.5, [1, 0, 0]); // reloj o rosetón

// 8. Cuerpos bajos a los lados de la torre, hasta el borde de la huella, con pináculo en la esquina.
const yBajo = gT + H.nave + 1;
const norte = [{ x: T.x0, z: zEn(T.x0, nNO, nNE) }, { x: xF, z: zEn(xF, nNO, nNE) }, { x: xF, z: T.z0 }, { x: T.x0, z: T.z0 }];
const sur = [{ x: T.x0, z: T.z1 }, { x: xF, z: T.z1 }, { x: xF, z: zEn(xF, nSO, nSE) }, { x: T.x0, z: zEn(T.x0, nSO, nSE) }];
m.prism('cantera', norte, 0, yBajo, 'caliza');
m.prism('cantera', sur, 0, yBajo, 'caliza');
pinaculo({ x: xF - 0.5, z: norte[1].z + 0.5 }, 0.9, yBajo, yBajo + 1, yBajo + 5);
pinaculo({ x: xF - 0.5, z: sur[2].z - 0.5 }, 0.9, yBajo, yBajo + 1, yBajo + 5);

const { bytes, triangulos } = glb(m, 'parroquia-fatima-propuesta');
const aqui = new URL('./', import.meta.url);
writeFileSync(new URL('propuesta.glb', aqui), bytes);
const tabla = {
  archivo: 'propuesta.glb',
  bytes: bytes.length,
  triangulos,
  limites: { bytes: 300 * 1024, triangulos: 20000 },
  suelo: { nave: gNave, crucero: gCru, torre: gT, nota: 'metros sobre la esquina más baja de la huella' },
};
writeFileSync(new URL('propuesta.json', aqui), JSON.stringify(tabla, null, 2) + '\n');
console.log(tabla);
