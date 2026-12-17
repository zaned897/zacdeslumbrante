#!/usr/bin/env node
// Boceto de la maqueta de la Parroquia de Fátima (#412, seguimiento de #349). Solo diseño: escribe
// docs/design/ciudad-3d/fatima-412/propuesta.glb y NO toca public/models ni el registro.
// Huella 5795 de centro-edificios.json (sin cambios), en cruz: x crece al este y z al sur, relativo a
// la posición del registro. Lectura de la huella:
// - x de −15 a −10 (9 m de ancho): la torre, que sobresale al poniente, hacia la calle;
// - x de −10 a −2 (22 m de ancho): el cuerpo de la fachada con sus capillas y pináculos;
// - x de −2 a 15 (10 m de ancho): la nave, que baja con el terreno hacia el oriente.
// Referencia (Wikimedia Commons, consultada el 2026-12-17; solo proporciones, no texturas):
// - «Templo de Nuestra Señora de Fátima, Zacatecas, México 01.jpg», Luisalvaz, CC BY-SA 4.0: neogótico
//   de cantera rosa; UNA sola torre al centro de la fachada, con portada ojival y gablete al pie, dos
//   rosetones, campanario con ventanas apuntadas, cuatro pináculos y aguja; pináculos en las esquinas
//   y contrafuertes de la nave.
// La maqueta actual tiene dos torres con aguja: la foto muestra una.
// PROTO: sin medición. Alturas a ojo (aguja a unos 48 m sobre la calle de la fachada).
// Uso: node docs/design/ciudad-3d/fatima-412/propuesta.mjs
import { writeFileSync } from 'node:fs';
import { Maqueta, glb } from '../../../../scripts/lib-maqueta.mjs';

const m = new Maqueta();
const caja = (mat, x0, x1, z0, z1, y0, y1, techo = mat) =>
  m.prism(mat, [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }], y0, y1, techo);
/** Pirámide o aguja: base cuadrada (lados = 4) u octogonal, de y0 a y1. */
const aguja = (mat, x, z, r, y0, y1, lados = 4) => {
  const off = lados === 4 ? Math.PI / 4 : Math.PI / lados;
  const Q = (a, y, rr) => [x + rr * Math.cos(a), y, z + rr * Math.sin(a)];
  for (let k = 0; k < lados; k++) {
    const [a0, a1] = [k, k + 1].map((j) => (2 * Math.PI * j) / lados + off);
    m.tri(mat, Q(a0, y0, r), Q(0, y1, 0), Q(a1, y0, r));
  }
};
/** Pináculo: fuste cuadrado y remate en punta. */
const pinaculo = (x, z, a, y0, y1, punta) => {
  caja('cantera', x - a, x + a, z - a, z + a, y0, y1);
  aguja('cantera', x, z, a * 1.35, y1, y1 + punta);
};
/** Gablete (triángulo con grueso) en un plano x = cte, de z0 a z1. */
const gablete = (mat, x0, x1, z0, z1, y0, y1) => {
  const zm = (z0 + z1) / 2;
  m.tri(mat, [x0, y0, z1], [x0, y0, z0], [x0, y1, zm]);
  m.tri(mat, [x1, y0, z0], [x1, y0, z1], [x1, y1, zm]);
  m.quad(mat, [x0, y0, z0], [x1, y0, z0], [x1, y1, zm], [x0, y1, zm]);
  m.quad(mat, [x1, y0, z1], [x0, y0, z1], [x0, y1, zm], [x1, y1, zm]);
};

// PROTO: alturas sobre la esquina más baja de la huella (el oriente). El atrio de la fachada queda
// unos 5 m más arriba.
const G = 5;
// Nave: muros, contrafuertes con pináculos y cubierta a dos aguas.
const NAVE = G + 13;
caja('cantera', -2, 15, -5, 5, 0, NAVE);
for (const x of [1, 5.5, 10, 14.5]) for (const z of [-5.6, 5.6]) pinaculo(x, z, 0.55, 0, NAVE + 1.5, 2.2);
for (const x of [3.2, 7.7, 12.2]) for (const z of [-5.05, 5.05]) caja('carbon', x - 0.6, x + 0.6, z - 0.05, z + 0.05, NAVE - 9, NAVE - 2); // ventanales
m.quad('cantera', [-2, NAVE, -5], [-2, NAVE + 5, 0], [15, NAVE + 5, 0], [15, NAVE, -5]);
m.quad('cantera', [15, NAVE, 5], [15, NAVE + 5, 0], [-2, NAVE + 5, 0], [-2, NAVE, 5]);
gablete('cantera', 14.9, 15, -5, 5, NAVE, NAVE + 5);
// Cuerpo de la fachada (capillas a los lados de la torre), con pináculos en las esquinas.
const CUERPO = G + 12;
caja('cantera', -10, -2, -12, 10, 0, CUERPO);
for (const [x, z] of [[-10, -12], [-10, 10], [-2, -12], [-2, 10], [-10, -7], [-10, 6]]) pinaculo(x, z, 0.7, 0, CUERPO + 2.5, 3.2);
for (const z of [-9.5, 7.5]) { // portadas laterales con gablete
  caja('carbon', -10.1, -9.9, z - 1, z + 1, G, G + 4.5);
  gablete('cantera', -10.4, -10.0, z - 1.8, z + 1.8, G + 5, G + 7.5);
}
aguja('cantera', -6, 9.2, 1.2, CUERPO, CUERPO + 7, 8); // torrecilla con aguja (a la derecha en la foto)
// Torre central: cuerpo, campanario, cuatro pináculos y aguja octogonal.
const [T0, T1, T2] = [G + 26, G + 32, G + 46]; // fin del cuerpo, del campanario y punta de la aguja
caja('cantera', -15, -8, -4.5, 4.5, 0, T0);
caja('cantera', -14.6, -8.4, -3.9, 3.9, T0, T1);
for (const z of [-2, 2]) caja('carbon', -14.7, -14.5, z - 0.7, z + 0.7, T0 + 0.8, T1 - 1); // ventanas del campanario
for (const [x, z] of [[-15, -4.5], [-15, 4.5], [-8, -4.5], [-8, 4.5]]) pinaculo(x, z, 0.75, 0, T1 + 0.5, 4.5);
aguja('cantera', -11.5, 0, 2.9, T1, T2, 8);
for (const [x, z] of [[-14, -3], [-14, 3], [-9, -3], [-9, 3]]) aguja('cantera', x, z, 0.8, T1, T1 + 5); // agujas menores
for (const z of [-2.2, 2.2]) caja('carbon', -15.1, -14.9, z - 1.1, z + 1.1, G + 19, G + 21.2); // rosetones (cuadrados)
// Portada ojival con gablete al pie de la torre.
caja('cantera', -16, -15, -3.2, 3.2, 0, G + 7.5);
caja('carbon', -16.1, -15.9, -1.5, 1.5, G, G + 5.5);
gablete('cantera', -16.4, -15.9, -3.4, 3.4, G + 7.5, G + 11.5);
pinaculo(-16, -3.4, 0.4, 0, G + 8.5, 2.5);
pinaculo(-16, 3.4, 0.4, 0, G + 8.5, 2.5);
for (let k = 0; k < 3; k++) caja('cantera', -17.8 + k * 0.6, -16, -3, 3, 0, G - 1.2 + k * 0.4); // gradas

const { bytes, triangulos } = glb(m, 'parroquia-fatima-propuesta');
writeFileSync(new URL('./propuesta.glb', import.meta.url), bytes);
console.error(`propuesta.glb: ${bytes.length} bytes, ${triangulos} triángulos; aguja a ${T2} m (${T2 - G} m sobre el atrio)`);
