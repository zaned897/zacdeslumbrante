#!/usr/bin/env node
// Maqueta del Museo Toma de Zacatecas, en La Bufa (#345).
// Ubicación: OpenStreetMap way/292466776 («Museo de la Toma de Zacatecas», tourism=museum), centro
// 22.778506, −102.565941, consultado el 2026-12-04. Su huella en centro-edificios.json es la 11451
// (a 2 m): una casona en C de una planta alrededor de un patio abierto al oriente.
// La fachada con el acceso mira al sureste, hacia la Plaza de la Revolución (OSM way/1178800767).
// PROTO: alturas y portada a ojo, sin medición ni fotos de referencia.
// Uso: node scripts/gen-maqueta-museo-toma.mjs   (escribe el .glb e imprime la entrada del registro)
import { writeFileSync } from 'node:fs';
import { Maqueta, caja, fromLocal, glb, huella, marco, redondea } from './lib-maqueta.mjs';

const ID = 'museo-toma-de-zacatecas';
const HUELLA = 11451;

const poly = huella(HUELLA);
// Origen del modelo: el centro de la caja de la huella.
const xs = poly.map((p) => p.x);
const zs = poly.map((p) => p.z);
const centro = { x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2 };
const rel = poly.map((p) => ({ x: p.x - centro.x, z: p.z - centro.z }));

const m = new Maqueta();
// Muros de cantera de una planta y pretil de caliza encima.
m.prism('cantera', rel, 0, 5.5, 'caliza');
m.prism('caliza', rel, 5.5, 6.1);

// Portada en la fachada sureste: el lado entre los vértices 0 y 1 de la huella.
const [a, b] = [rel[0], rel[1]];
const largo = Math.hypot(b.x - a.x, b.z - a.z);
const f = marco({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, Math.atan2(b.z - a.z, b.x - a.x));
// v > 0 queda hacia afuera de la casona (hacia la plaza) en esta huella.
const fuera = (() => {
  const p = f.pt(0, 1);
  const cx = rel.reduce((s, q) => s + q.x, 0) / rel.length;
  const cz = rel.reduce((s, q) => s + q.z, 0) / rel.length;
  return Math.hypot(p.x - cx, p.z - cz) > Math.hypot(f.pt(0, 0).x - cx, f.pt(0, 0).z - cz) ? 1 : -1;
})();
const v = (d) => d * fuera;
const ancho = Math.min(largo * 0.5, 9);
// Cuerpo de la portada un poco más alto, con tres arcos (pilares de caliza) y cornisa.
caja(m, f, 'cantera', -ancho / 2, ancho / 2, Math.min(v(0), v(1.2)), Math.max(v(0), v(1.2)), 0, 7.2, 'caliza');
for (const u of [-ancho / 2 + 0.5, -ancho / 6, ancho / 6, ancho / 2 - 0.5]) {
  caja(m, f, 'caliza', u - 0.35, u + 0.35, Math.min(v(1.2), v(1.6)), Math.max(v(1.2), v(1.6)), 0, 4.2);
}
caja(m, f, 'caliza', -ancho / 2, ancho / 2, Math.min(v(1.2), v(1.7)), Math.max(v(1.2), v(1.7)), 4.2, 4.8);
// Bandera en el pretil de la portada.
caja(m, f, 'carbon', -0.08, 0.08, Math.min(v(0.4), v(0.56)), Math.max(v(0.4), v(0.56)), 7.2, 11);

const { bytes, triangulos } = glb(m, ID);
writeFileSync(new URL(`../public/models/monumentos/${ID}.glb`, import.meta.url), bytes);
const pos = fromLocal(centro);
console.error(`${ID}.glb: ${bytes.length} bytes, ${triangulos} triángulos`);
console.log(
  JSON.stringify(
    {
      id: ID,
      buildingIds: [HUELLA],
      model: `/models/monumentos/${ID}.glb`,
      position: { lat: redondea(pos.lat), lng: redondea(pos.lng) },
      rotation: 0,
      scale: 1,
      license: 'CC0 1.0; huella de Overture Maps y OpenStreetMap (ODbL 1.0)',
      author: 'Maqueta generada con scripts/gen-maqueta-museo-toma.mjs (zacdeslumbrante)',
      poiId: 'museo-toma-de-zacatecas',
      focus: { heading: 315, tilt: 58, range: 300 },
    },
    null,
    2,
  ),
);
