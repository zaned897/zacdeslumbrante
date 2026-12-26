#!/usr/bin/env node
// Boceto de la maqueta del Ex Templo de San Agustín (#409, seguimiento de #340). Solo diseño: escribe
// docs/design/ciudad-3d/san-agustin-409/propuesta.glb y NO toca public/models ni el registro.
// Huella 7033 de centro-edificios.json (sin cambios). En el marco, u corre por la fachada principal
// (lado sureste, de (18, 28) a (30, 12) relativo al origen, 20 m) y d entra hacia el ábside (noroeste,
// 62 m). La huella se ensancha al noreste (u de 20 a 26, d de 7 a 42): son los contrafuertes del costado
// que da al Callejón de San Agustín, donde está la portada lateral.
// Referencias (Wikimedia Commons, consultadas el 2026-12-17; solo proporciones, no texturas):
// - «Fachada del Ex Templo de San Agustín en Zacatecas.JPG», Liawm, CC BY-SA 3.0: fachada principal
//   lisa y clara entre dos cubos de torre de cantera con remate tallado; a la derecha, el costado con
//   arbotantes.
// - «Fachada lateral derecha del Ex-Templo de San Agustín.jpg», Juan Ma Lugo, CC BY-SA 3.0: portada
//   lateral entre dos contrafuertes macizos, gran tablero en relieve, ventana en arco arriba, escalinata.
// - «Ex Templo de San Agustín vista lateral.jpg», WendyAvilesR, CC BY-SA 4.0: placa «Callejón de San
//   Agustín» en un pilar del que sale un arbotante hacia el muro del templo.
// - «Vista trasera del antiguo templo de San Agustín, Zacatecas, Méx.jpg», Luisalvaz, CC BY-SA 4.0:
//   cúpula blanca sobre tambor con linternilla y, más abajo, una cúpula menor sobre el ábside.
// Calle del costado noreste: OpenStreetMap pone ahí el Callejón de San Agustín (callejon.mjs).
// PROTO: sin medición. Alturas a ojo; posición de los contrafuertes y de la portada lateral, aproximada.
// Uso: node docs/design/ciudad-3d/san-agustin-409/propuesta.mjs
import { writeFileSync } from 'node:fs';
import { Maqueta, glb, marco } from '../../../../scripts/lib-maqueta.mjs';

const fr = marco({ x: 18, z: 28 }, Math.atan2(-0.8, 0.6)); // relativo a la posición del registro
const m = new Maqueta();
const P = (u, y, d) => { const q = fr.pt(u, -d); return [q.x, y, q.z]; };
/** Caja en el marco: u a lo largo de la fachada, d hacia el ábside (d < 0 sobresale a la plazuela). */
const caja = (mat, u0, u1, d0, d1, y0, y1, techo = mat) => {
  const p = (u, d) => fr.pt(u, -d);
  m.prism(mat, [p(u0, d0), p(u1, d0), p(u1, d1), p(u0, d1)].reverse(), y0, y1, techo);
};
/** Sólido de revolución (cúpulas y tambores); perfil = [[y, r], ...]. */
const revolve = (mat, u, d, perfil, lados = 12) => {
  const q = fr.pt(u, -d);
  const Q = (r, y, a) => [q.x + r * Math.cos(a), y, q.z + r * Math.sin(a)];
  for (let i = 0; i + 1 < perfil.length; i++) {
    const [[y0, r0], [y1, r1]] = [perfil[i], perfil[i + 1]];
    for (let k = 0; k < lados; k++) {
      const [a0, a1] = [k, k + 1].map((j) => (2 * Math.PI * j) / lados);
      if (r1 === 0) m.tri(mat, Q(r0, y0, a0), Q(0, y1, 0), Q(r0, y0, a1));
      else m.quad(mat, Q(r0, y0, a0), Q(r1, y1, a0), Q(r1, y1, a1), Q(r0, y0, a1));
    }
  }
};
const cupula = (mat, r, y) => [[y, r], [y + r * 0.45, r * 0.88], [y + r * 0.8, r * 0.5], [y + r * 0.95, r * 0.18], [y + r, 0]];

// PROTO: alturas en metros sobre la esquina más baja de la huella (la fachada; el terreno sube unos
// 4 m hacia el ábside).
const NAVE = 17;
// Nave, crucero y ábside (de cantera rosa; azotea clara).
// Revisión del PR #437: todo el volumen se ajusta a la huella 7033 (antes salían 40.2 m², sobre todo las
// torres hacia la plazuela y los contrafuertes hacia el callejón). La fachada se mete DF metros.
const DF = 1.6;
caja('cantera', 0, 19, DF, 41, 0, NAVE, 'caliza');
caja('cantera', 0, 16.9, 41, 53, 0, NAVE + 3, 'caliza'); // crucero, más alto
caja('cantera', 1, 16.8, 53, 62, 0, 13, 'caliza'); // ábside, más bajo
// Cúpula mayor sobre el crucero: tambor con ventanas y linternilla.
const [cu, cd] = [9, 47];
revolve('cantera', cu, cd, [[NAVE + 3, 6.4], [NAVE + 6.5, 6.4], [NAVE + 6.5, 6.9], [NAVE + 7, 6.9], [NAVE + 7, 6.2]]);
for (let k = 0; k < 8; k++) { // ventanas del tambor
  const a = (2 * Math.PI * k) / 8; const q = fr.pt(cu, -cd); const [x, z] = [q.x + 6.45 * Math.cos(a), q.z + 6.45 * Math.sin(a)];
  const t = [-Math.sin(a), Math.cos(a)];
  m.quad('carbon', [x - t[0] * 0.8, NAVE + 4, z - t[1] * 0.8], [x + t[0] * 0.8, NAVE + 4, z + t[1] * 0.8], [x + t[0] * 0.8, NAVE + 5.8, z + t[1] * 0.8], [x - t[0] * 0.8, NAVE + 5.8, z - t[1] * 0.8]);
}
revolve('caliza', cu, cd, cupula('caliza', 6.2, NAVE + 7));
revolve('caliza', cu, cd, [[NAVE + 13, 1.1], [NAVE + 15, 1.1], [NAVE + 15, 0.4], [NAVE + 16.5, 0]], 8); // linternilla
// Cúpula menor sobre el ábside (camarín), más baja que el crucero.
revolve('cantera', 9, 57.5, [[13, 4], [15.5, 4], [15.5, 4.3], [15.9, 4.3], [15.9, 3.8]], 8);
revolve('caliza', 9, 57.5, cupula('caliza', 3.8, 15.9), 10);
revolve('caliza', 9, 57.5, [[19.7, 0.6], [20.9, 0.6], [20.9, 0.2], [21.8, 0]], 6);

// Fachada principal (sureste): centro liso y claro entre dos cubos de torre de cantera sin campanario.
const cajaF = (mat, u0, u1, d0, d1, y0, y1, techo) => caja(mat, u0, u1, d0 + DF, d1 + DF, y0, y1, techo);
cajaF('caliza', 5, 14.3, -0.4, 1, 0, NAVE + 1);
const remate = [[5, NAVE + 1], [7, NAVE + 2.6], [9.65, NAVE + 3.4], [12.3, NAVE + 2.6], [14.3, NAVE + 1]]; // perfil curvo
for (const dd of [-0.4, 1]) for (let i = 0; i + 1 < remate.length; i++) {
  const [[u0, y0], [u1, y1]] = [remate[i], remate[i + 1]];
  if (dd < 0) m.quad('caliza', P(u0, NAVE + 1, dd + DF), P(u1, NAVE + 1, dd + DF), P(u1, y1, dd + DF), P(u0, y0, dd + DF));
  else m.quad('caliza', P(u1, NAVE + 1, dd + DF), P(u0, NAVE + 1, dd + DF), P(u0, y0, dd + DF), P(u1, y1, dd + DF));
}
for (let i = 0; i + 1 < remate.length; i++) {
  const [[u0, y0], [u1, y1]] = [remate[i], remate[i + 1]];
  m.quad('caliza', P(u0, y0, -0.4 + DF), P(u1, y1, -0.4 + DF), P(u1, y1, 1 + DF), P(u0, y0, 1 + DF));
}
cajaF('carbon', 8.25, 11.05, -0.5, 0.2, 0, 5.2); // puerta
cajaF('cantera', 7.85, 11.45, -0.55, 0.2, 5.2, 5.8);
cajaF('carbon', 8.85, 10.45, -0.5, 0.2, 12.8, 14.4); // óculo (a ojo; en la foto es redondo)
for (const [u0, u1, alto] of [[0.4, 5, NAVE + 2], [14.3, 18.5, NAVE + 4]]) { // cubos de torre (PROTO: alturas)
  cajaF('cantera', u0, u1, -1.2, 5, 0, alto);
  cajaF('cantera', u0 - 0.3, u1 + 0.3, -1.5, 5.3, alto, alto + 0.6); // cornisa
  cajaF('cantera', u0 + 0.4, u1 - 0.4, -0.9, 4.7, alto + 0.6, alto + 1.8); // remate tallado (resumido)
  cajaF('carbon', (u0 + u1) / 2 - 0.5, (u0 + u1) / 2 + 0.5, -1.3, -1, alto - 7, alto - 5.6); // ventanitas
  cajaF('carbon', (u0 + u1) / 2 - 0.5, (u0 + u1) / 2 + 0.5, -1.3, -1, alto - 12, alto - 10.6);
}

// Costado noreste (Callejón de San Agustín): contrafuertes macizos y la portada lateral entre dos de ellos.
// La cara exterior sigue el borde noreste de la huella (de u 25.2 en d 7 a u 24.0 en d 42), 15 cm adentro:
// los arbotantes que cruzan el callejón no se modelan.
const bordeNE = (d) => 25.2 - (1.2 * (d - 7)) / 35 - 0.15;
for (const [d0, d1] of [[7.2, 11], [17, 21.5], [29.5, 34], [38, 40.9]]) caja('cantera', 19, bordeNE(d1), d0, d1, 0, 14, 'cantera');
const [pd, PU] = [25.5, 19]; // eje de la portada lateral y cara del muro
caja('caliza', PU - 0.2, PU + 0.7, pd - 3.6, pd + 3.6, 0, 11.5); // tablero de la portada (cantera clara)
caja('carbon', PU + 0.6, PU + 0.8, pd - 1.1, pd + 1.1, 0.9, 5.2); // puerta
for (const s of [-1, 1]) caja('cantera', PU + 0.7, PU + 1.2, pd + s * 2.4 - 0.4, pd + s * 2.4 + 0.4, 0.9, 10.5); // columnas
caja('cantera', PU + 0.7, PU + 1.0, pd - 1.6, pd + 1.6, 5.8, 9.6); // relieve de la conversión (resumido)
caja('cantera', PU + 0.7, PU + 1.3, pd - 3.6, pd + 3.6, 10.5, 11.2); // entablamento
caja('carbon', PU + 0.6, PU + 0.8, pd - 0.9, pd + 0.9, 12.2, 14.6); // ventana en arco (a ojo)
for (let k = 0; k < 3; k++) caja('cantera', PU + 0.7, PU + 0.7 + (3 - k) * 0.5, pd - 2.6, pd + 2.6, 0.3 * k, 0.3 * (k + 1)); // escalinata

const { bytes, triangulos } = glb(m, 'san-agustin-propuesta');
writeFileSync(new URL('./propuesta.glb', import.meta.url), bytes);
console.error(`propuesta.glb: ${bytes.length} bytes, ${triangulos} triángulos`);
