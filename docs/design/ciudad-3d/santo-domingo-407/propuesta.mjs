#!/usr/bin/env node
// Boceto de la maqueta del Templo de Santo Domingo (#407, seguimiento de #338). Solo diseño: escribe
// docs/design/ciudad-3d/santo-domingo-407/propuesta.glb y NO toca public/models ni el registro.
// Huella 8878 de centro-edificios.json (sin cambios). En el marco del templo, u corre por el eje
// desde la fachada (u ≈ −29.5, mira a la plazuela, rumbo ~211°) hacia la cabecera (u ≈ +30), y v
// atraviesa: negativo al poniente (muro que comparte con el Museo Pedro Coronel, huella 7107) y
// positivo al oriente (costado con contrafuertes).
// Referencias (Wikimedia Commons, consultadas el 2026-12-17; solo para proporciones, no texturas):
// - «Templo de Santo Donigo y bufa al fondo - panoramio.jpg», Alejandro Vega Rdz., 2008, CC BY-SA 3.0.
// - «Zacatecas, Santo Domingo.jpg», Tianiser, 2013, CC BY-SA 4.0.
// - «Templo de Santo Domingo Zacatecas.jpg», Pau101, 2013, CC BY-SA 3.0.
// Se ve en ellas: dos torres de cantera con dos cuerpos de campanario y cupulín de azulejo; portada
// barroca de dos cuerpos con remate mixtilíneo y pináculos; todo sobre un basamento con escalinata;
// costado oriente aplanado (amarillo) con contrafuertes y pináculos de cantera; cúpula de azulejo
// con linterna detrás de la fachada.
// PROTO: sin medición. Alturas sacadas a ojo de las fotos (puerta ≈ 6 m como escala); posición de la
// cúpula sobre el crucero, planta interior y cubierta de la cabecera, supuestas.
// Uso: node docs/design/ciudad-3d/santo-domingo-407/propuesta.mjs
import { writeFileSync } from 'node:fs';
import { Maqueta, caja, glb, marco, toLocal } from '../../../../scripts/lib-maqueta.mjs';

const POSICION = { lat: 22.77651, lng: -102.573223 }; // la del registro actual: el origen no se mueve
const ANG = Math.atan2(-0.857, 0.516); // eje del templo (lados largos de la huella)
const f = marco({ x: 0, z: 0 }, ANG);
const m = new Maqueta();
/** Sólido de revolución (el de gen-maquetas.mjs): perfil [[y, radio], ...], puede cerrar en punta. */
m.revolve = (mat, cx, cz, perfil, lados = 8) => {
  const P = (r, y, a) => [cx + r * Math.cos(a), y, cz + r * Math.sin(a)];
  for (let i = 0; i + 1 < perfil.length; i++) {
    const [[y0, r0], [y1, r1]] = [perfil[i], perfil[i + 1]];
    for (let k = 0; k < lados; k++) {
      const [a0, a1] = [k, k + 1].map((j) => (2 * Math.PI * j) / lados + Math.PI / lados);
      if (r1 === 0) m.tri(mat, P(r0, y0, a0), P(0, y1, 0), P(r0, y0, a1));
      else m.quad(mat, P(r0, y0, a0), P(r1, y1, a0), P(r1, y1, a1), P(r0, y0, a1));
    }
  }
};

// PROTO: alturas en metros sobre la esquina más baja de la huella (la de la fachada).
const F = 3.5; // basamento: piso del atrio y del templo
const FACHADA = -27; // paño de la fachada; de −29.5 a −27 queda el atrio sobre el basamento
const CUERPO = F + 14; // cornisa de los muros
const NAVE = F + 16.5; // nave central, un poco más alta
const TORRE = { v: [[-11, -4.5], [8.5, 15]], fuste: F + 12.5 };

const poly = (pts) => pts.map(([u, v]) => f.pt(u, v));
const pin = (u, v, y, alto = 1.6, r = 0.45, mat = 'cantera') => {
  const p = f.pt(u, v);
  m.revolve(mat, p.x, p.z, [[y, r], [y + alto * 0.35, r], [y + alto, 0]], 4);
};

// Basamento: toda la huella de 0 a F, aplanado claro como en las fotos.
const HUELLA = [[-28.8, -11.1], [-22.6, -16.0], [-17.2, -15.6], [-16.4, -18.5], [-8.5, -18.5], [30.1, -19.0], [28.3, 16.8], [16.6, 16.7], [15.7, 19.6], [-25.0, 19.0], [-30.0, 14.9]];
m.prism('caliza', poly(HUELLA), 0, F, 'caliza');
// Escalinata frente al basamento: sube del oriente hacia la puerta (huella de escalones dentro de la huella).
for (let k = 0; k < 6; k++) {
  const v1 = 14.5 - k * 1.6;
  caja(m, f, 'cantera', -29.6, -28.2, v1 - 1.6, v1, 0, ((k + 1) * F) / 6, 'caliza');
}

// Cuerpo del templo: muros aplanados (caliza) desde 2 m detrás del paño de la fachada hasta la cabecera.
const CUERPO_POLY = [[FACHADA + 2, -12.4], [-22.6, -16.0], [-17.2, -15.6], [-16.4, -18.5], [-8.5, -18.5], [30.1, -19.0], [28.3, 16.8], [16.6, 16.7], [15.7, 17.6], [-25.0, 17.6], [FACHADA + 2, 17.6]];
m.prism('caliza', poly(CUERPO_POLY), F, CUERPO, 'caliza');
// Cornisa de cantera en el costado oriente y nave central más alta.
caja(m, f, 'cantera', -20.5, 15.7, 16.9, 18.0, CUERPO - 0.8, CUERPO + 0.2);
caja(m, f, 'caliza', -20.5, 26, -6.5, 9.5, CUERPO, NAVE, 'caliza');
// Contrafuertes de cantera con pináculo en el costado oriente (a la calle). El muro va 1.4 m adentro
// de la huella para que los contrafuertes no salgan a la calle (revisión del PR #433).
for (const u of [-18, -9, 0, 9]) {
  caja(m, f, 'cantera', u - 0.8, u + 0.8, 17.6, 18.9, F, CUERPO + 0.6);
  pin(u, 18.25, CUERPO + 0.6);
}
// Cabecera y sacristía, más bajas.
caja(m, f, 'cantera', 20, 28.1, -18, 16, CUERPO - 0.6, CUERPO + 0.4, 'caliza');

// Cúpula de azulejo sobre el crucero, con tambor y linterna.
const cc = f.pt(14, 1.5);
m.revolve('cantera', cc.x, cc.z, [[NAVE, 5.6], [NAVE + 5.4, 5.6], [NAVE + 5.4, 6.0], [NAVE + 6.0, 6.0]], 8);
m.revolve('terracota', cc.x, cc.z, [[NAVE + 6.0, 5.6], [NAVE + 8.8, 4.6], [NAVE + 10.8, 2.6], [NAVE + 11.4, 1.0]], 8);
m.revolve('cantera', cc.x, cc.z, [[NAVE + 11.4, 1.0], [NAVE + 13.4, 1.0], [NAVE + 14, 0]], 6);
for (let k = 0; k < 4; k++) {
  const a = Math.PI / 4 + (k * Math.PI) / 2;
  pin(14 + 6 * Math.cos(a), 1.5 + 6 * Math.sin(a), NAVE + 6.0, 1.4, 0.35);
}

// Torres: fuste, cornisa, dos cuerpos de campanario con vanos oscuros y cupulín de azulejo.
for (const [v0, v1] of TORRE.v) {
  const vc = (v0 + v1) / 2;
  const u0 = FACHADA, u1 = FACHADA + 6.5, uc = (u0 + u1) / 2;
  caja(m, f, 'cantera', u0, u1, v0, v1, F, TORRE.fuste);
  caja(m, f, 'cantera', u0 - 0.4, u1 + 0.4, v0 - 0.4, v1 + 0.4, TORRE.fuste, TORRE.fuste + 0.7);
  const c1 = [TORRE.fuste + 0.7, TORRE.fuste + 6.2];
  caja(m, f, 'cantera', uc - 2.6, uc + 2.6, vc - 2.6, vc + 2.6, ...c1);
  // vanos de campanario (uno por cara), en carbón
  caja(m, f, 'carbon', uc - 2.75, uc + 2.75, vc - 0.8, vc + 0.8, c1[0] + 1.2, c1[1] - 1.0);
  caja(m, f, 'carbon', uc - 0.8, uc + 0.8, vc - 2.75, vc + 2.75, c1[0] + 1.2, c1[1] - 1.0);
  caja(m, f, 'cantera', uc - 3.0, uc + 3.0, vc - 3.0, vc + 3.0, c1[1], c1[1] + 0.6);
  for (const [du, dv] of [[-2.7, -2.7], [2.7, -2.7], [-2.7, 2.7], [2.7, 2.7]]) pin(uc + du, vc + dv, c1[1] + 0.6, 1.4, 0.35);
  const c2 = [c1[1] + 0.6, c1[1] + 4.4];
  caja(m, f, 'cantera', uc - 1.9, uc + 1.9, vc - 1.9, vc + 1.9, ...c2);
  caja(m, f, 'carbon', uc - 2.0, uc + 2.0, vc - 0.55, vc + 0.55, c2[0] + 0.8, c2[1] - 0.8);
  caja(m, f, 'carbon', uc - 0.55, uc + 0.55, vc - 2.0, vc + 2.0, c2[0] + 0.8, c2[1] - 0.8);
  const t = f.pt(uc, vc);
  m.revolve('terracota', t.x, t.z, [[c2[1], 2.0], [c2[1] + 1.2, 1.6], [c2[1] + 2.2, 0.7], [c2[1] + 2.5, 0.35]], 8);
  m.revolve('cantera', t.x, t.z, [[c2[1] + 2.5, 0.35], [c2[1] + 3.6, 0.3], [c2[1] + 4.0, 0]], 4);
}

// Portada barroca entre las torres: muro hasta la cornisa, retablo de cantera que sobresale,
// puerta y ventana del coro en carbón, y remate mixtilíneo escalonado con pináculos.
const [pv0, pv1] = [-4.5, 8.5];
const pvc = (pv0 + pv1) / 2;
caja(m, f, 'cantera', FACHADA, FACHADA + 2, pv0, pv1, F, CUERPO + 0.8);
caja(m, f, 'cantera', FACHADA - 0.6, FACHADA, pvc - 4.2, pvc + 4.2, F, CUERPO + 0.4); // retablo, 1er y 2o cuerpo
caja(m, f, 'cantera', FACHADA - 0.9, FACHADA - 0.6, pvc - 4.4, pvc + 4.4, F + 7.2, F + 7.9); // entablamento
caja(m, f, 'carbon', FACHADA - 0.7, FACHADA - 0.6, pvc - 1.6, pvc + 1.6, F, F + 6.4); // puerta (arco a ojo)
caja(m, f, 'carbon', FACHADA - 0.7, FACHADA - 0.6, pvc - 0.9, pvc + 0.9, F + 9.6, F + 12); // ventana del coro
// remate: tres escalones que suben al centro, el último con nicho y cruz
caja(m, f, 'cantera', FACHADA, FACHADA + 1.6, pvc - 5.6, pvc + 5.6, CUERPO + 0.8, CUERPO + 2.0);
caja(m, f, 'cantera', FACHADA, FACHADA + 1.4, pvc - 3.4, pvc + 3.4, CUERPO + 2.0, CUERPO + 3.6);
caja(m, f, 'cantera', FACHADA, FACHADA + 1.2, pvc - 1.6, pvc + 1.6, CUERPO + 3.6, CUERPO + 5.0);
for (const dv of [-5.4, -3.2, 3.2, 5.4]) pin(FACHADA + 0.6, pvc + dv, Math.abs(dv) > 4 ? CUERPO + 2.0 : CUERPO + 3.6);
pin(FACHADA + 0.6, pvc, CUERPO + 5.0, 2.2, 0.3, 'carbon'); // cruz

const { bytes, triangulos } = glb(m, 'santo-domingo-propuesta');
writeFileSync(new URL('./propuesta.glb', import.meta.url), bytes);
const c = toLocal(POSICION.lat, POSICION.lng);
console.error(`propuesta.glb: ${bytes.length} bytes, ${triangulos} triángulos (origen ${c.x.toFixed(1)}, ${c.z.toFixed(1)})`);
