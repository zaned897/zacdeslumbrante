#!/usr/bin/env node
// Boceto de la maqueta del Acueducto El Cubo (#411, seguimiento de #342). Solo diseño: escribe
// docs/design/ciudad-3d/acueducto-411/propuesta.glb y NO toca public/models, el registro ni el relieve.
// Tramo (revisión del PR #438): el del eje de OpenStreetMap entre el Callejón del Triunfo y la Av. González
// Ortega, junto al borde poniente de la plaza de toros (huella 6661), con 5 m libres a cada calle (trazo.mjs).
// La maqueta actual cruza la Av. González Ortega con sus apoyos; esta no. u crece hacia el norte.
// El relieve (public/data/centro-terreno, solo lectura) baja unos 5 m de sur a norte en el tramo. La app
// asienta una maqueta sin huellas a la altura del terreno en su posición (y = 0 aquí). Por eso:
// - el canal va a nivel (la cornisa a la misma altura en todo el tramo), y
// - cada apoyo arranca de un zócalo que asoma 0.5 m sobre el terreno en su sitio y se hunde 2 m.
// Así los arcos crecen hacia el norte, donde el terreno es más bajo, como en las fotos.
// Referencias (Wikimedia Commons, consultadas el 2026-12-17; solo proporciones, no texturas): ver README.
// PROTO: sin medición. Vano, ancho de apoyo y altura de la cornisa a ojo desde fotos con escala humana.
// Uso: node docs/design/ciudad-3d/acueducto-411/propuesta.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { Maqueta, glb, toLocal, fromLocal } from '../../../../scripts/lib-maqueta.mjs';
import { TRAMO, enEje } from './trazo.mjs';

const POS = { lat: 22.768801, lng: -102.576075 }; // la del registro actual
const [S0, S1] = [enEje(TRAMO[0]), enEje(TRAMO[1])]; // extremos sur y norte del tramo
const ANG = Math.atan2(S1[1] - S0[1], S1[0] - S0[0]);
const LARGO = Math.hypot(S1[0] - S0[0], S1[1] - S0[1]);
const MEDIO = [(S0[0] + S1[0]) / 2, (S0[1] + S1[1]) / 2];
const c = toLocal(POS.lat, POS.lng);
const ROOT = new URL('../../../../', import.meta.url);
const meta = JSON.parse(readFileSync(new URL('public/data/centro-terreno.json', ROOT), 'utf8'));
const bin = readFileSync(new URL('public/data/centro-terreno.bin', ROOT));
const v16 = new Uint16Array(bin.buffer, bin.byteOffset, bin.length / 2);
const alt = (lat, lng) => {
  const [W, S, E, N] = meta.bbox;
  const fx = ((lng - W) / (E - W)) * (meta.cols - 1), fy = ((N - lat) / (N - S)) * (meta.rows - 1);
  const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
  const g = (x, y) => v16[y * meta.cols + x] / 10;
  return g(x0, y0) * (1 - tx) * (1 - ty) + g(x0 + 1, y0) * tx * (1 - ty) + g(x0, y0 + 1) * (1 - tx) * ty + g(x0 + 1, y0 + 1) * tx * ty;
};
const BASE = alt(POS.lat, POS.lng);
const [cu, su] = [Math.cos(ANG), Math.sin(ANG)];
/** Punto local (relativo a la posición) a u metros por el eje y v metros a su derecha (este). */
const pt = (u, v) => ({ x: MEDIO[0] + u * cu - v * su, z: MEDIO[1] + u * su + v * cu });
const suelo = (u) => { const p = pt(u, 0); const ll = fromLocal({ x: p.x + c.x, z: p.z + c.z }); return alt(ll.lat, ll.lng) - BASE; };

const m = new Maqueta();
const P = (u, y, v) => { const q = pt(u, v); return [q.x, y, q.z]; };
const caja = (mat, u0, u1, v0, v1, y0, y1, techo = mat) =>
  m.prism(mat, [pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1)], y0, y1, techo);

// PROTO: medidas a ojo (m).
const VANO = 5.8; // de eje a eje de apoyo
const APOYO = 2.0; // ancho del apoyo a lo largo del eje
const FONDO = 2.4; // grueso de la arquería
const R = (VANO - APOYO) / 2; // arco de medio punto
const ARRANQUE = 7.0; // altura de la imposta sobre y = 0
const CORNISA = ARRANQUE + R + 1.0; // remate plano, sin pretil visible en las fotos
const n = Math.floor((LARGO - APOYO) / VANO); // vanos que caben con un apoyo en cada extremo
const u0 = (-n * VANO) / 2;
const h = FONDO / 2;

// Canal y cornisa, a nivel en todo el tramo.
caja('cantera', u0 - APOYO / 2, u0 + n * VANO + APOYO / 2, -h, h, ARRANQUE + R, CORNISA, 'caliza');
caja('cantera', u0 - APOYO / 2 - 0.1, u0 + n * VANO + APOYO / 2 + 0.1, -h - 0.12, h + 0.12, CORNISA, CORNISA + 0.3, 'caliza'); // remate del canal

for (let k = 0; k <= n; k++) {
  const u = u0 + k * VANO;
  const g = suelo(u);
  caja('cantera', u - APOYO / 2 - 0.35, u + APOYO / 2 + 0.35, -h - 0.35, h + 0.35, g - 2, g + 0.5, 'caliza'); // zócalo
  caja('cantera', u - APOYO / 2, u + APOYO / 2, -h, h, g + 0.5, ARRANQUE);
  caja('cantera', u - APOYO / 2 - 0.15, u + APOYO / 2 + 0.15, -h - 0.15, h + 0.15, ARRANQUE - 0.35, ARRANQUE); // imposta
}
// Enjutas con intradós de medio punto (10 dovelas por arco).
const SEG = 10;
for (let k = 0; k < n; k++) {
  const uc = u0 + k * VANO + VANO / 2;
  const tope = ARRANQUE + R;
  for (let i = 0; i < SEG; i++) {
    const [a0, a1] = [Math.PI - (Math.PI * i) / SEG, Math.PI - (Math.PI * (i + 1)) / SEG];
    const [ua, ya] = [uc + R * Math.cos(a0), ARRANQUE + R * Math.sin(a0)];
    const [ub, yb] = [uc + R * Math.cos(a1), ARRANQUE + R * Math.sin(a1)];
    m.quad('cantera', P(ua, ya, h), P(ub, yb, h), P(ub, tope, h), P(ua, tope, h)); // cara este
    m.quad('cantera', P(ub, yb, -h), P(ua, ya, -h), P(ua, tope, -h), P(ub, tope, -h)); // cara poniente
    m.quad('caliza', P(ua, ya, -h), P(ub, yb, -h), P(ub, yb, h), P(ua, ya, h)); // intradós (ladrillo claro)
    // Rosca de dovelas claras en las dos caras (en las fotos es la línea que dibuja cada arco).
    const A = 0.5; const e = 0.06;
    const [ua2, ya2] = [uc + (R + A) * Math.cos(a0), ARRANQUE + (R + A) * Math.sin(a0)];
    const [ub2, yb2] = [uc + (R + A) * Math.cos(a1), ARRANQUE + (R + A) * Math.sin(a1)];
    m.quad('caliza', P(ua, ya, h + e), P(ub, yb, h + e), P(ub2, yb2, h + e), P(ua2, ya2, h + e));
    m.quad('caliza', P(ub, yb, -h - e), P(ua, ya, -h - e), P(ua2, ya2, -h - e), P(ub2, yb2, -h - e));
  }
}

const { bytes, triangulos } = glb(m, 'acueducto-el-cubo-propuesta');
writeFileSync(new URL('./propuesta.glb', import.meta.url), bytes);
const alturas = [0, n].map((k) => (CORNISA - suelo(u0 + k * VANO)).toFixed(1));
console.error(`propuesta.glb: ${bytes.length} bytes, ${triangulos} triángulos; tramo de ${LARGO.toFixed(1)} m, ${n} arcos de ${(2 * R).toFixed(1)} m; cornisa a ${alturas[0]} m del suelo al sur y ${alturas[1]} m al norte`);
