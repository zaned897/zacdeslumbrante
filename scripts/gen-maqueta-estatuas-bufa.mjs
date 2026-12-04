#!/usr/bin/env node
// Maqueta de las estatuas ecuestres de Francisco Villa, Felipe Ángeles y Pánfilo Natera en la
// Plaza de la Revolución, en la cima de La Bufa (#347).
// Ubicación: tres nodos de OpenStreetMap (historic=memorial, memorial=statue), consultados en la API
// de OSM el 2026-12-04. No tienen huella en centro-edificios.json: van con buildingIds: [].
// Siluetas, no retratos: pedestal de cantera y jinete a caballo en tono carbón (el bronce de la paleta).
// PROTO: tamaños y hacia dónde miran los caballos, a ojo (al poniente, hacia la ciudad), sin
// medición ni fotos de referencia.
// Uso: node scripts/gen-maqueta-estatuas-bufa.mjs   (escribe el .glb e imprime la entrada del registro)
import { writeFileSync } from 'node:fs';
import { Maqueta, caja, fromLocal, glb, marco, redondea, toLocal } from './lib-maqueta.mjs';

const ID = 'estatuas-ecuestres-bufa';
const ESTATUAS = [
  { nombre: 'Francisco Villa', osm: 'node/5977534769', lat: 22.777857, lng: -102.565258, escala: 1.15 },
  { nombre: 'Felipe Ángeles', osm: 'node/5115688162', lat: 22.777762, lng: -102.565329, escala: 1 },
  { nombre: 'Pánfilo Natera', osm: 'node/5115688163', lat: 22.777968, lng: -102.565179, escala: 1 },
];
// Hacia dónde miran: al poniente-surponiente, hacia el centro de la ciudad (ángulo en el plano x, z).
const MIRAN = Math.PI + 0.35;

const puntos = ESTATUAS.map((e) => toLocal(e.lat, e.lng));
const centro = {
  x: puntos.reduce((s, p) => s + p.x, 0) / puntos.length,
  z: puntos.reduce((s, p) => s + p.z, 0) / puntos.length,
};

const m = new Maqueta();
for (const [i, e] of ESTATUAS.entries()) {
  const k = e.escala;
  const f = marco({ x: puntos[i].x - centro.x, z: puntos[i].z - centro.z }, MIRAN);
  // u: hacia donde mira el caballo; v: a lo ancho. Pedestal que baja al terreno (la cima no es plana).
  caja(m, f, 'cantera', -2.2 * k, 2.2 * k, -1.1 * k, 1.1 * k, -3, 3.4 * k, 'caliza');
  caja(m, f, 'caliza', -2.4 * k, 2.4 * k, -1.25 * k, 1.25 * k, 3.4 * k, 3.7 * k);
  const y = 3.7 * k;
  const b = (u0, u1, v0, v1, y0, y1) => caja(m, f, 'carbon', u0 * k, u1 * k, v0 * k, v1 * k, y + y0 * k, y + y1 * k);
  // Caballo: patas, cuerpo, cuello, cabeza y cola.
  for (const [u, v] of [[0.9, 0.25], [0.9, -0.25], [-1.1, 0.25], [-1.1, -0.25]]) b(u - 0.13, u + 0.13, v - 0.12, v + 0.12, 0, 1.15);
  b(-1.35, 1.1, -0.42, 0.42, 1.05, 2.0);
  b(0.85, 1.4, -0.22, 0.22, 1.7, 2.7);
  b(1.2, 2.0, -0.17, 0.17, 2.45, 2.85);
  b(-1.7, -1.3, -0.08, 0.08, 1.2, 1.9);
  // Jinete: torso, cabeza y sombrero de ala ancha.
  b(-0.45, 0.2, -0.3, 0.3, 2.0, 3.2);
  b(-0.3, 0.05, -0.15, 0.15, 3.2, 3.55);
  b(-0.7, 0.45, -0.55, 0.55, 3.55, 3.62);
  b(-0.3, 0.05, -0.17, 0.17, 3.62, 3.85);
  // Brazo en alto con la mano al frente.
  b(0.15, 0.95, 0.25, 0.42, 3.0, 3.18);
}

const { bytes, triangulos } = glb(m, ID);
writeFileSync(new URL(`../public/models/monumentos/${ID}.glb`, import.meta.url), bytes);
const pos = fromLocal(centro);
console.error(`${ID}.glb: ${bytes.length} bytes, ${triangulos} triángulos`);
console.log(
  JSON.stringify(
    {
      id: ID,
      buildingIds: [],
      model: `/models/monumentos/${ID}.glb`,
      position: { lat: redondea(pos.lat), lng: redondea(pos.lng) },
      rotation: 0,
      scale: 1,
      license: 'CC0 1.0; ubicación de OpenStreetMap (ODbL 1.0)',
      author: 'Maqueta generada con scripts/gen-maqueta-estatuas-bufa.mjs (zacdeslumbrante)',
      poiId: 'estatuas-ecuestres-bufa',
      focus: { heading: 90, tilt: 55, range: 220 },
    },
    null,
    2,
  ),
);
