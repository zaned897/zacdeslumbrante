#!/usr/bin/env node
// Maqueta del observatorio astronómico de la Unidad Académica de Ingeniería de la UAZ (#348).
// Qué está documentado y qué no:
// - Documentado: que el observatorio existe, por el reglamento del programa de Ingeniería Topográfica,
//   https://topografia.uaz.edu.mx/wp-content/uploads/2023/10/3-REGLAMENTO-OBSERVATORIO-ASTRONOMICO-topo.pdf
//   El reglamento no da dimensiones, forma ni ubicación.
// - Ubicación: el punto 22.7694667, −102.5646596, dado por Miguel Sánchez (colaborador que conoce el
//   campus) el 2026-12-09. Es una visita, no un documento público. En OpenStreetMap no hay observatorio en
//   el campus (revisado el 2, 4 y 9 de dic).
// - Aproximado: que el edificio sea la huella 11137 (Overture; a 1.4 m del punto, la más cercana), la
//   altura de los muros, el tamaño de la cúpula y su lado del techo. Nada de eso está medido ni sale de una
//   foto: la maqueta es ilustrativa y la cúpula real puede no coincidir.
// Sin punto en el catálogo: centroPoints.ts solo acepta fuentes de OSM o del SIC, y el observatorio no
// está en ninguna. Por eso el registro no lleva `poiId` (como el Mausoleo); con un nodo en OSM se agrega.
// Uso: node scripts/gen-maqueta-observatorio-uaz.mjs   (escribe el .glb e imprime la entrada del registro)
import { writeFileSync } from 'node:fs';
import { Maqueta, fromLocal, glb, huella, redondea, toLocal } from './lib-maqueta.mjs';

const ID = 'observatorio-ingenieria-uaz';
const HUELLA = 11137;
const PUNTO = toLocal(22.7694667, -102.5646596);

const poly = huella(HUELLA);
const xs = poly.map((p) => p.x);
const zs = poly.map((p) => p.z);
const centro = { x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2 };
const rel = poly.map((p) => ({ x: p.x - centro.x, z: p.z - centro.z }));
const punto = { x: PUNTO.x - centro.x, z: PUNTO.z - centro.z };

// Una planta (~4 m) más ~3 m que el terreno sube dentro de la huella: la capa asienta la maqueta en la
// esquina más baja (monuments.ts), y el campus está en ladera.
const ALTO = 7;
const m = new Maqueta();
m.prism('caliza', rel, 0, ALTO, 'caliza');
m.prism('cantera', rel, ALTO, ALTO + 0.4, 'caliza'); // pretil

// La cúpula va sobre el techo, del lado de la huella más cercano al punto dado (a un cuarto del largo).
let lado = 0;
for (let i = 1; i < rel.length; i++) {
  const largo = (k) => Math.hypot(rel[(k + 1) % rel.length].x - rel[k].x, rel[(k + 1) % rel.length].z - rel[k].z);
  if (largo(i) > largo(lado)) lado = i;
}
const a = rel[lado];
const b = rel[(lado + 1) % rel.length];
const eje = { x: (b.x - a.x) / Math.hypot(b.x - a.x, b.z - a.z), z: (b.z - a.z) / Math.hypot(b.x - a.x, b.z - a.z) };
const largoEje = Math.hypot(b.x - a.x, b.z - a.z);
const hacia = Math.sign(punto.x * eje.x + punto.z * eje.z) || 1;
const c = { x: eje.x * hacia * largoEje * 0.25, z: eje.z * hacia * largoEje * 0.25 };

// Tambor (cilindro) y media esfera, con la ranura de observación en carbón.
const R = 2.4;
const SEG = 16;
const ANILLOS = 5;
const Y0 = ALTO + 0.4;
const Y1 = Y0 + 1.4;
const anillo = (r, y, k) => {
  const t = (2 * Math.PI * k) / SEG;
  return [c.x + r * Math.cos(t), y, c.z + r * Math.sin(t)];
};
for (let k = 0; k < SEG; k++) {
  // Mismo sentido que `prism`: las caras miran hacia afuera.
  m.quad('cantera', anillo(R, Y0, k), anillo(R, Y1, k), anillo(R, Y1, k + 1), anillo(R, Y0, k + 1));
}
const RANURA = new Set([0, 1]); // dos gajos oscuros: la compuerta por donde mira el telescopio
for (let j = 0; j < ANILLOS; j++) {
  const f0 = (Math.PI / 2) * (j / ANILLOS);
  const f1 = (Math.PI / 2) * ((j + 1) / ANILLOS);
  for (let k = 0; k < SEG; k++) {
    const mat = RANURA.has(k) ? 'carbon' : 'caliza';
    const p = (f, kk) => anillo(R * Math.cos(f), Y1 + R * Math.sin(f), kk);
    if (j === ANILLOS - 1) m.tri(mat, p(f0, k), [c.x, Y1 + R, c.z], p(f0, k + 1));
    else m.quad(mat, p(f0, k), p(f1, k), p(f1, k + 1), p(f0, k + 1));
  }
}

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
      license: 'CC0 1.0; huella de Overture Maps (ODbL 1.0); ubicación de un colaborador (visita, dic 2026)',
      author: 'Maqueta generada con scripts/gen-maqueta-observatorio-uaz.mjs (zacdeslumbrante)',
      // Casi desde arriba: los edificios del campus que la rodean son más altos y la tapan de lado.
      focus: { heading: 330, tilt: 20, range: 80 },
    },
    null,
    2,
  ),
);
