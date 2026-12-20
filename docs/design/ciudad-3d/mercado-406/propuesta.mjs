#!/usr/bin/env node
// Boceto de la maqueta del Mercado González Ortega (#406, seguimiento de #336). Solo diseño: escribe
// docs/design/ciudad-3d/mercado-406/propuesta.glb y NO toca public/models ni el registro.
// Huella 8897 de centro-edificios.json (sin cambios), de ~73 × 40 m. En el marco, u corre por el eje
// largo hacia el noreste (hacia la Catedral) y v atraviesa: v < 0 es el lado noroeste, sobre la calle
// que pasa frente a la Catedral (Av. Hidalgo), y v > 0 el lado sureste, más bajo, hacia Tacuba.
// Referencias (Wikimedia Commons, consultadas el 2026-12-17; solo proporciones, no texturas):
// - «MercadoGonzalezOrtega01.JPG», Thelmadatter, 2013, CC BY-SA 3.0: galería de hierro (columnas
//   delgadas, arcos calados, barandal y vidrieras) sobre una planta de cantera con ventanas en arco.
// - «Mercado Gonzalez Ortega.JPG», Monis.naty.sofi, 2012, CC BY-SA 3.0: fachada de cantera de un solo
//   nivel a la calle, ventanas en arco agrupadas entre pilastras, friso con relieves y remates de urna.
// - Historia: ciudadespatrimonio.mx (reconstruido en 1886; incendio en 1901 y reapertura en 1902).
// Calles: en OpenStreetMap (consultado el 2026-12-20) el lado noroeste da a la Avenida Hidalgo y el
// sureste a la Calle Tacuba; el relieve deja el lado sureste 2 a 6 m más abajo. PROTO: alturas a ojo.
// Uso: node docs/design/ciudad-3d/mercado-406/propuesta.mjs
import { writeFileSync } from 'node:fs';
import { Maqueta, caja, glb, huella, marco, toLocal } from '../../../../scripts/lib-maqueta.mjs';

const POSICION = { lat: 22.775047, lng: -102.572695 }; // la del registro actual
const c = toLocal(POSICION.lat, POSICION.lng);
const ANG = -0.8652;
const f = marco({ x: 0, z: 0 }, ANG);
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
const urna = (u, v, y) => {
  const p = f.pt(u, v);
  m.revolve('cantera', p.x, p.z, [[y, 0.3], [y + 0.4, 0.3], [y + 0.5, 0.45], [y + 1.0, 0.35], [y + 1.4, 0]], 6);
};

// PROTO: alturas en metros sobre la esquina más baja (lado sureste).
const BAJA = 5.6; // planta de cantera hacia Tacuba (bodegas y locales)
const ALTA = 11.2; // cornisa; la planta alta queda al nivel de la calle noroeste
// Rectángulo de trabajo: 1.2 a 1.4 m adentro de la huella (y más en la punta noreste, que es oblicua), para
// que cornisas, urnas y la galería no salgan a la calle (revisión del PR #435: antes salían 65.9 m²).
const [U0, U1, V0, V1] = [-35.8, 34.4, -18.0, 17.4];
const GALERIA = 3.2; // fondo de la galería de hierro del lado sureste

// Planta baja: toda la huella en cantera.
const poly = huella(8897).map((p) => ({ x: p.x - c.x, z: p.z - c.z })).reverse();
m.prism('cantera', poly, 0, BAJA, 'caliza');
// Cuerpo alto: muro de cantera al noroeste y a los extremos; al sureste queda retirado para la galería.
caja(m, f, 'cantera', U0, U1, V0, V1 - GALERIA, BAJA, ALTA, 'caliza');
caja(m, f, 'cantera', U0, U0 + 2, V1 - GALERIA, V1, BAJA, ALTA, 'caliza');
caja(m, f, 'cantera', U1 - 2, U1, V1 - GALERIA, V1, BAJA, ALTA, 'caliza');
// Cubierta: lucernario de hierro a lo largo del eje (las naves interiores de hierro y vidrio).
caja(m, f, 'carbon', U0 + 4, U1 - 4, -4, 4, ALTA, ALTA + 1.6, 'carbon');

// Galería sureste: cornisa y techo, columnas delgadas, arcos calados (a ojo) y barandal.
caja(m, f, 'carbon', U0 + 2, U1 - 2, V1 - GALERIA, V1 + 0.3, ALTA - 0.9, ALTA, 'caliza');
const VANO = 4.0;
const n = Math.floor((U1 - U0 - 4) / VANO);
const ua = U0 + 2 + (U1 - U0 - 4 - n * VANO) / 2;
for (let k = 0; k <= n; k++) {
  const u = ua + k * VANO;
  caja(m, f, 'carbon', u - 0.18, u + 0.18, V1 - 0.2, V1 + 0.16, BAJA, ALTA - 0.9); // columna
  if (k < n) caja(m, f, 'carbon', u + 0.18, u + VANO - 0.18, V1 - 0.1, V1 + 0.1, ALTA - 2.1, ALTA - 1.7); // arco calado
}
caja(m, f, 'carbon', U0 + 2, U1 - 2, V1 - 0.1, V1 + 0.1, BAJA + 1.0, BAJA + 1.15); // barandal
caja(m, f, 'caliza', U0 + 2, U1 - 2, V1 - GALERIA - 0.05, V1 - GALERIA + 0.05, BAJA + 1.2, ALTA - 1.2); // vidrieras al fondo
// Ventanas en arco de la planta baja (con reja) y cornisa entre plantas, hacia Tacuba.
for (let u = U0 + 4; u < U1 - 3; u += VANO) caja(m, f, 'carbon', u - 0.7, u + 0.7, V1 - 0.1, V1 + 0.05, 1.0, 4.0);
caja(m, f, 'cantera', U0, U1, V1 - 0.2, V1 + 0.5, BAJA - 0.4, BAJA);

// Fachada noroeste (calle alta): ventanas en arco en grupos de tres entre pilastras, friso y urnas.
// pilastras en nueve ejes (a ojo)
for (let u = U0; u <= U1 + 0.1; u += (U1 - U0) / 8) {
  caja(m, f, 'cantera', u - 0.5, u + 0.5, V0 - 0.4, V0 + 0.2, 0, ALTA);
  urna(u, V0 - 0.1, ALTA + 0.6);
}
for (let k = 0; k < 8; k++) {
  const uc = U0 + ((k + 0.5) * (U1 - U0)) / 8;
  for (const du of [-2.4, 0, 2.4]) caja(m, f, 'carbon', uc + du - 0.65, uc + du + 0.65, V0 - 0.1, V0 + 0.1, BAJA + 0.8, BAJA + 4.0);
}
caja(m, f, 'cantera', U0 - 0.3, U1 + 0.3, V0 - 0.7, V0 + 0.2, ALTA - 1.6, ALTA - 0.9); // friso
caja(m, f, 'cantera', U0 - 0.4, U1 + 0.4, V0 - 0.9, V0 + 0.2, ALTA - 0.3, ALTA + 0.6); // cornisa

const { bytes, triangulos } = glb(m, 'mercado-gonzalez-ortega-propuesta');
writeFileSync(new URL('./propuesta.glb', import.meta.url), bytes);
console.error(`propuesta.glb: ${bytes.length} bytes, ${triangulos} triángulos`);
