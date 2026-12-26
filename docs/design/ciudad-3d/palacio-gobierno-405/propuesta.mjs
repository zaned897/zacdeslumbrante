#!/usr/bin/env node
// Boceto de la maqueta del Palacio de Gobierno (#405, seguimiento de #335). Solo diseño: escribe
// docs/design/ciudad-3d/palacio-gobierno-405/propuesta.glb y NO toca public/models ni el registro.
// Huella 8714 de centro-edificios.json (sin cambios). Su lado poniente, de (−30.0, 14.6) a (−20.7, −25.5)
// relativo al origen, es el único que da a un espacio abierto: la Plaza de Armas, entre el Palacio, la
// Catedral (al suroeste) y la Av. Hidalgo. Los lados norte y sur colindan con otras huellas y el oriente
// da a una calle angosta.
// Así que la fachada mira al poniente (rumbo ~283°). En el marco, u corre a lo largo de esa fachada
// (0 a 41.2 m, de sur a norte) y v entra al edificio (hacia el oriente). Revisión del PR #434: la primera
// versión ponía la fachada en el lado norte, que es medianera.
// Referencias (Wikimedia Commons, consultadas el 2026-12-17; solo proporciones, no texturas):
// - «Fachada Principal del Palacio de Gobierno del estado de Zacatecas.jpg», Juan Ma Lugo, 2013, CC BY-SA 3.0.
// - «Palacio de Gobierno del estado de Zacatecas,.jpg», Juan Ma Lugo, 2013, CC BY-SA 3.0 (panorámica).
// Se ve en ellas: dos plantas aplanadas en claro, divididas en siete calles por pilastras de cantera;
// cornisa entre plantas y otra arriba; pretil ondulado con remates de bola sobre cada pilastra; portada
// central de cantera con balcón arriba y una espadaña con campana que corona el eje.
// PROTO: sin medición. Alturas a ojo (puerta ≈ 4.8 m como escala); siete calles repartidas en todo el
// lado poniente de la huella; sin patio interior ni cubierta modelados (no hay vista que los confirme):
// el cuerpo es la huella extruida con azotea plana.
// Uso: node docs/design/ciudad-3d/palacio-gobierno-405/propuesta.mjs
import { writeFileSync } from 'node:fs';
import { Maqueta, caja, glb, huella, marco, toLocal } from '../../../../scripts/lib-maqueta.mjs';

const POSICION = { lat: 22.776051, lng: -102.571708 }; // la del registro actual: el origen no se mueve
const c = toLocal(POSICION.lat, POSICION.lng);
const poly = huella(8714).map((p) => ({ x: p.x - c.x, z: p.z - c.z })).reverse(); // al revés: así el prisma mira hacia afuera
const [A, B] = [{ x: -30.0, z: 14.6 }, { x: -20.7, z: -25.5 }]; // esquinas de la fachada poniente: sur y norte
const L = Math.hypot(B.x - A.x, B.z - A.z);
const f = marco(A, Math.atan2(B.z - A.z, B.x - A.x)); // u a lo largo, al norte; v > 0 entra (al oriente)
const m = new Maqueta();
/** Sólido de revolución (el de gen-maquetas.mjs). */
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
const bola = (u, v, y, r = 0.35) => {
  const p = f.pt(u, v);
  m.revolve('cantera', p.x, p.z, [[y, r * 0.5], [y + r * 0.6, r * 0.5], [y + r * 0.9, r], [y + r * 1.8, r * 0.7], [y + r * 2.3, 0]], 6);
};

// PROTO: alturas en metros.
const PB = 6.4; // planta baja
const CORNISA1 = [PB, 7.0];
const ALTA = 12.6; // planta alta
const CORNISA2 = [ALTA, 13.2];
const PRETIL = 14.2;
const CALLES = 7;
const ANCHO = L / CALLES;

// Cuerpo: la huella con el paño poniente RET metros adentro, para que cornisas, balcones y pilastras
// no salgan a la explanada (revisión del PR #434). Aplanado claro, azotea plana.
const RET = 1.3;
const cuerpo = poly.map((p) => (Math.hypot(p.x - A.x, p.z - A.z) < 1 ? f.pt(0, RET) : Math.hypot(p.x - B.x, p.z - B.z) < 1 ? f.pt(L, RET) : p));
m.prism('caliza', cuerpo, 0, CORNISA2[1], 'caliza');
const cajaF = (mat, u0, u1, v0, v1, y0, y1, techo) => caja(m, f, mat, u0, u1, v0 + RET, v1 + RET, y0, y1, techo);
// Pretil ondulado (a ojo, en escalones) y remates de bola sobre cada pilastra.
for (let k = 0; k < CALLES; k++) {
  const u0 = k * ANCHO;
  cajaF('caliza', u0, u0 + ANCHO, -0.1, 0.5, CORNISA2[1], PRETIL - 0.5);
  cajaF('caliza', u0 + ANCHO * 0.2, u0 + ANCHO * 0.8, -0.1, 0.5, PRETIL - 0.5, PRETIL);
}
// Zócalo, cornisas y pilastras de cantera.
cajaF('cantera', 0, L, -0.3, 0.2, 0, 0.9);
cajaF('cantera', -0.3, L + 0.3, -0.6, 0.2, ...CORNISA1);
cajaF('cantera', -0.3, L + 0.3, -0.6, 0.2, ...CORNISA2);
for (let k = 0; k <= CALLES; k++) {
  const u = Math.min(Math.max(k * ANCHO, 0.4), L - 0.4);
  cajaF('cantera', u - 0.4, u + 0.4, -0.35, 0.2, 0, CORNISA2[1]);
  bola(u, 0.15 + RET, PRETIL - 0.4);
}
// Vanos: ventanas con jamba de cantera abajo y balcones arriba; la calle central es la portada.
const central = Math.floor(CALLES / 2);
for (let k = 0; k < CALLES; k++) {
  const uc = (k + 0.5) * ANCHO;
  if (k === central) continue;
  cajaF('cantera', uc - 1.0, uc + 1.0, -0.2, 0.1, 1.0, 4.4); // marco
  cajaF('carbon', uc - 0.7, uc + 0.7, -0.25, 0.1, 1.2, 4.0); // ventana
  cajaF('cantera', uc - 1.1, uc + 1.1, -0.3, 0.1, 4.4, 5.0); // frontón a ojo
  cajaF('carbon', uc - 0.75, uc + 0.75, -0.25, 0.1, 7.8, 10.8); // puerta-balcón
  cajaF('carbon', uc - 1.0, uc + 1.0, -0.9, 0.1, 7.6, 7.8); // losa del balcón
}
// Portada central: marco de cantera en dos cuerpos, puerta y balcón.
const uc = (central + 0.5) * ANCHO;
cajaF('cantera', uc - 2.6, uc + 2.6, -0.6, 0.2, 0, CORNISA2[1]);
cajaF('carbon', uc - 1.5, uc + 1.5, -0.65, 0.2, 0, 4.8); // zaguán
cajaF('carbon', uc - 0.9, uc + 0.9, -0.65, 0.2, 7.8, 11.2); // balcón central
cajaF('carbon', uc - 1.4, uc + 1.4, -1.2, 0.2, 7.6, 7.8);
cajaF('cantera', uc - 1.0, uc + 1.0, 0.2, 2.2, 0, 0.35); // escalón
// Espadaña con campana sobre el eje.
cajaF('cantera', uc - 2.0, uc + 2.0, -0.4, 0.6, CORNISA2[1], 16.4);
cajaF('carbon', uc - 0.8, uc + 0.8, -0.45, 0.65, 14.6, 16.2); // vano de la campana
cajaF('cantera', uc - 1.2, uc + 1.2, -0.4, 0.6, 16.4, 17.4);
bola(uc, 0.1 + RET, 17.4, 0.45);
bola(uc - 2.0, 0.1 + RET, 16.4, 0.3);
bola(uc + 2.0, 0.1 + RET, 16.4, 0.3);

const { bytes, triangulos } = glb(m, 'palacio-de-gobierno-propuesta');
writeFileSync(new URL('./propuesta.glb', import.meta.url), bytes);
console.error(`propuesta.glb: ${bytes.length} bytes, ${triangulos} triángulos; fachada de ${L.toFixed(1)} m en ${CALLES} calles`);
