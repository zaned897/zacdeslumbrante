#!/usr/bin/env node
// Boceto de la maqueta del Museo Pedro Coronel (#408, seguimiento de #339): el antiguo colegio jesuita
// junto al Templo de Santo Domingo. Solo diseño: escribe docs/design/ciudad-3d/pedro-coronel-408/
// propuesta.glb y NO toca public/models ni el registro.
// Huella 7107 de centro-edificios.json (sin cambios). Su lado sureste, de (−7, 43) a (27, −3) relativo
// al origen, da a la plazuela y a la calle que sube al templo (mira al rumbo ~126°): ahí va la fachada.
// En el marco, u corre por esa fachada (0 a 57 m, de suroeste a noreste) y d entra al edificio.
// Referencia (Wikimedia Commons, consultada el 2026-12-17; solo proporciones, no texturas):
// - «Museo Pedro Coronel - Fachada.JPG», ProtoplasmaKid, CC BY-SA 4.0: dos plantas aplanadas en claro,
//   ventanas con marco y cornisa de cantera, imposta entre plantas, portada barroca de cantera con
//   puerta en arco y nicho arriba, remate triangular sobre el eje y un basamento de piedra con escalera;
//   a la derecha asoma la torre de Santo Domingo.
// PROTO: sin medición. Alturas y número de vanos a ojo; posición de la portada sobre el eje, supuesta.
// La referencia no muestra patios: no se reconstruye ninguno (la maqueta actual sugiere uno).
// Uso: node docs/design/ciudad-3d/pedro-coronel-408/propuesta.mjs
import { writeFileSync } from 'node:fs';
import { Maqueta, glb, huella, marco, toLocal } from '../../../../scripts/lib-maqueta.mjs';

const POSICION = { lat: 22.776316, lng: -102.57372 }; // la del registro actual
const c = toLocal(POSICION.lat, POSICION.lng);
const [A, B] = [{ x: -7.2, z: 43.0 }, { x: 26.7, z: -2.7 }]; // esquinas de la fachada sureste, de la huella 7107
// Paño de la fachada RET metros adentro de la huella, para que escalera, cornisas y portada no salgan a la
// plazuela (revisión del PR #436: antes salían 40.7 m²).
const RET = 2.4;
const L = Math.hypot(B.x - A.x, B.z - A.z);
const fr = marco(A, Math.atan2(B.z - A.z, B.x - A.x));
const m = new Maqueta();
/** Caja en el marco de la fachada: u a lo largo, d hacia adentro (d < 0 sobresale a la calle). */
const caja = (mat, u0, u1, d0, d1, y0, y1, techo = mat) => {
  const p = (u, d) => fr.pt(u, -(d + RET)); // en este marco v crece hacia afuera
  m.prism(mat, [p(u0, d0), p(u1, d0), p(u1, d1), p(u0, d1)].reverse(), y0, y1, techo);
};
/** Prisma triangular (frontón) en el plano de la fachada, de d0 a d1. */
const fronton = (mat, u0, u1, y0, y1, d0, d1) => {
  const P = (u, y, d) => { const q = fr.pt(u, -(d + RET)); return [q.x, y, q.z]; };
  const um = (u0 + u1) / 2;
  m.tri(mat, P(u0, y0, d0), P(u1, y0, d0), P(um, y1, d0));
  m.tri(mat, P(u1, y0, d1), P(u0, y0, d1), P(um, y1, d1));
  m.quad(mat, P(u0, y0, d1), P(u0, y0, d0), P(um, y1, d0), P(um, y1, d1));
  m.quad(mat, P(u1, y0, d0), P(u1, y0, d1), P(um, y1, d1), P(um, y1, d0));
};

// PROTO: alturas en metros sobre la esquina más baja de la huella.
const BASE = 1.6; // basamento de piedra frente a la fachada
const PB = BASE + 6.2; // imposta entre plantas
const CORNISA = BASE + 12.2;

// Cuerpo: toda la huella, aplanado claro, sin patio.
const poly = huella(7107).map((p) => ({ x: p.x - c.x, z: p.z - c.z })).reverse()
  .map((p) => (Math.hypot(p.x - A.x, p.z - A.z) < 1 ? fr.pt(0, -RET) : Math.hypot(p.x - B.x, p.z - B.z) < 1 ? fr.pt(L, -RET) : p));
m.prism('caliza', poly, 0, CORNISA, 'caliza');
// Basamento de piedra y escalera que sube por el extremo suroeste.
caja('cantera', 0, L, -0.6, 0.1, 0, BASE);
for (let k = 0; k < 4; k++) caja('cantera', 0.4 + k * 1.0, 1.4 + k * 1.0, -2.2, -0.6, 0, ((k + 1) * BASE) / 4);
// Imposta y cornisa de cantera.
caja('cantera', 0, L, -0.35, 0.1, PB, PB + 0.4);
caja('cantera', 0, L, -0.6, 0.1, CORNISA - 0.5, CORNISA);
// Remate triangular sobre el eje (la silueta que se ve desde la plazuela).
const uc = L / 2;
fronton('caliza', uc - 9, uc + 9, CORNISA, CORNISA + 2.6, -0.2, 1.0);
fronton('cantera', uc - 9.4, uc + 9.4, CORNISA, CORNISA + 2.8, -0.45, -0.2);
// Ventanas con marco y cornisa de cantera en las dos plantas (cuatro calles a cada lado de la portada).
for (const s of [-1, 1]) {
  for (let k = 1; k <= 4; k++) {
    const u = uc + s * (4 + k * 5.4);
    if (u < 2 || u > L - 2) continue;
    caja('cantera', u - 1.1, u + 1.1, -0.25, 0.1, BASE + 1.6, BASE + 4.8); // marco planta baja
    caja('carbon', u - 0.75, u + 0.75, -0.3, 0.1, BASE + 1.9, BASE + 4.5);
    caja('cantera', u - 1.4, u + 1.4, -0.5, 0.1, BASE + 4.8, BASE + 5.3); // cornisa
    caja('cantera', u - 1.0, u + 1.0, -0.25, 0.1, PB + 1.2, PB + 3.8); // marco planta alta
    caja('carbon', u - 0.65, u + 0.65, -0.3, 0.1, PB + 1.5, PB + 3.5);
    caja('cantera', u - 1.3, u + 1.3, -0.5, 0.1, PB + 3.8, PB + 4.3);
  }
}
// Portada barroca de cantera: puerta en arco (a ojo), cuerpo con relieves y nicho arriba con remates.
caja('cantera', uc - 2.8, uc + 2.8, -0.7, 0.1, BASE, PB + 0.9);
caja('carbon', uc - 1.3, uc + 1.3, -0.75, 0.1, BASE, BASE + 4.6);
caja('cantera', uc - 3.1, uc + 3.1, -0.95, 0.1, PB + 0.9, PB + 1.5); // entablamento
caja('cantera', uc - 1.4, uc + 1.4, -0.8, 0.1, PB + 1.5, PB + 5.0); // cuerpo del nicho
caja('carbon', uc - 0.5, uc + 0.5, -0.85, 0.1, PB + 2.0, PB + 3.9); // nicho
for (const du of [-2.2, 2.2]) {
  caja('cantera', uc + du - 0.3, uc + du + 0.3, -0.8, -0.2, PB + 1.5, PB + 3.0); // pináculos (a ojo)
}

const { bytes, triangulos } = glb(m, 'museo-pedro-coronel-propuesta');
writeFileSync(new URL('./propuesta.glb', import.meta.url), bytes);
console.error(`propuesta.glb: ${bytes.length} bytes, ${triangulos} triángulos; fachada de ${L.toFixed(1)} m`);
