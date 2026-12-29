/// <reference types="node" />
// Pruebas de la línea del teleférico (#262) con el relieve y las huellas de verdad: el cable cruza la
// ciudad de un solo tramo, sin postes en medio, y libra el cerro y las casas. Corren con `bun run test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { loadCableCar } from './cableCar.ts';

type Footprint = { p: Array<[number, number]>; h?: number };
const read = (name: string) => readFileSync(new URL(`../../public/data/${name}`, import.meta.url));
const json = <T,>(name: string): T => JSON.parse(read(name).toString('utf8')) as T;
const data = json<{ stations: Array<{ id: string; elevationM: number; buildingIds: number[] }>; towers: Array<{ id: string; lat: number; lng: number }> }>('teleferico.json');
const meta = json<{ bbox: [number, number, number, number]; cols: number; rows: number }>('centro-terreno.json');
const bytes = read('centro-terreno.bin');
const values = new Uint16Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));

// La misma proyección que threeOsmEngine.ts; las alturas van en metros sobre 2000.
const ORIGIN = { lat: 22.7754, lng: -102.5724 };
const M_LNG = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
const project = (lat: number, lng: number) => ({ x: (lng - ORIGIN.lng) * M_LNG, z: -(lat - ORIGIN.lat) * 111320 });
const [west, south, east, north] = meta.bbox;
const height = (x: number, z: number) => {
  const fx = ((ORIGIN.lng + x / M_LNG - west) / (east - west)) * (meta.cols - 1);
  const fy = ((north - (ORIGIN.lat - z / 111320)) / (north - south)) * (meta.rows - 1);
  const c = Math.floor(fx), r = Math.floor(fy), tx = fx - c, ty = fy - r;
  const v = (row: number, col: number) => values[row * meta.cols + col] / 10;
  return (v(r, c) * (1 - tx) + v(r, c + 1) * tx) * (1 - ty) + (v(r + 1, c) * (1 - tx) + v(r + 1, c + 1) * tx) * ty;
};

/** Relieve y casas (8 m, techo plano) como mallas, con el primer vértice de cada huella. */
function city() {
  const ground: number[] = [], index: number[] = [];
  for (let r = 0; r < meta.rows; r++) for (let c = 0; c < meta.cols; c++) {
    const p = project(north - ((north - south) * r) / (meta.rows - 1), west + ((east - west) * c) / (meta.cols - 1));
    ground.push(p.x, values[r * meta.cols + c] / 10, p.z);
    if (r && c) { const i = r * meta.cols + c; index.push(i - meta.cols - 1, i - 1, i - meta.cols, i - 1, i, i - meta.cols); }
  }
  const walls: number[] = [], starts = [0];
  for (const b of json<{ buildings: Footprint[] }>('centro-edificios.json').buildings) {
    const corners = b.p.map(([lng, lat]) => project(lat, lng)), ys = corners.map((p) => height(p.x, p.z));
    const base = Math.min(...ys), top = Math.max(...ys) + (b.h ?? 8);
    corners.forEach((p, i) => {
      const q = corners[(i + 1) % corners.length];
      walls.push(p.x, base, p.z, q.x, base, q.z, q.x, top, q.z, p.x, base, p.z, q.x, top, q.z, p.x, top, p.z);
    });
    starts.push(walls.length / 3);
  }
  const mesh = (points: number[]) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(points), 3));
    return new THREE.Mesh(geometry);
  };
  const relief = mesh(ground);
  relief.geometry.setIndex(index);
  return { ground: relief, buildings: mesh(walls), starts: new Int32Array(starts) };
}

async function load(file: unknown) {
  const element = () => ({ style: {}, addEventListener() {}, setAttribute() {}, remove() {} });
  const saved = { fetch: globalThis.fetch, warn: console.warn };
  const warnings: string[] = [];
  Object.assign(globalThis, { window: globalThis, document: { createElement: element } });
  globalThis.fetch = (async () => new Response(JSON.stringify(file))) as typeof fetch;
  console.warn = (...args: unknown[]) => warnings.push(args.map(String).join(' '));
  const scene = new THREE.Scene(), meshes = city();
  const original = (meshes.buildings.geometry.getAttribute('position').array as Float32Array).slice();
  try {
    const layer = await loadCableCar({ T: THREE, scene, project, height, elevationY: (m) => m - 2000, ...meshes }, new AbortController().signal);
    return { layer, scene, warnings, original, ...meshes };
  } finally {
    globalThis.fetch = saved.fetch;
    console.warn = saved.warn;
  }
}

test('#262: el cable va directo de estación a estación; los dos mástiles quedan junto a ellas', async () => {
  const { layer, scene, warnings } = await load(data);
  assert.ok(layer, warnings.join('\n'));
  const [grillo, bufa] = layer.stations.map((s) => s.position);
  const flat = (a: THREE.Vector3, b: THREE.Vector3) => Math.hypot(a.x - b.x, a.z - b.z);
  const masts: THREE.Vector3[] = [];
  scene.traverse((o) => { if (o.name.startsWith('mast-')) masts.push(o.position); });
  assert.equal(masts.length, 2);
  assert.ok(flat(masts[0], grillo) < 40 && flat(masts[1], bufa) < 40, 'un mástil quedó sobre la ciudad');
  assert.ok(flat(masts[0], masts[1]) > 0.9 * flat(grillo, bufa));
  // Un solo tramo: entre los mástiles la curva nunca hace pico (un apoyo se vería como un quiebre hacia arriba).
  for (const cable of layer.cables) {
    const span = cable.filter((p) => flat(p, grillo) > 45 && flat(p, bufa) > 45);
    for (let i = 1; i < span.length - 1; i++) assert.ok(span[i].y <= (span[i - 1].y + span[i + 1].y) / 2 + 1e-6);
  }
});

test('#262: la maqueta sustituye las huellas de las estaciones y las devuelve al quitarse', async () => {
  const { layer, buildings, starts, original } = await load(data);
  assert.ok(layer);
  const array = buildings.geometry.getAttribute('position').array as Float32Array;
  const hidden = (id: number) => array.subarray(starts[id] * 3, starts[id + 1] * 3).every((v, k) => v === array[starts[id] * 3 + (k % 3)]);
  for (const id of data.stations.flatMap((s) => s.buildingIds)) assert.ok(hidden(id), `se ve la huella ${id}`);
  assert.equal(hidden(0), false);
  layer.dispose();
  assert.deepEqual(array, original);
});

test('#262: un poste en medio de la ciudad se rechaza', async () => {
  const middle = structuredClone(data);
  Object.assign(middle.towers[0], { lat: 22.7786, lng: -102.57149 });
  const { layer, warnings, buildings, original } = await load(middle);
  assert.equal(layer, null);
  assert.match(warnings.join('\n'), /Mástil lejos de su estación/);
  assert.deepEqual(buildings.geometry.getAttribute('position').array, original);
});
