import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildStreetGraph, distanceM, routeThroughStops, shortestPath, nearestNode } from '../src/scene3d/streetRoute.ts';
import { applyPlan, inCity3d, planCamera, planStops } from '../src/scene3d/mapPlan.ts';

// Calles sintéticas exclusivamente para validar la lógica, nunca publicadas como datos.
// Un cuadro: A(0,0) – B(0,0.001) – C(0.001,0.001) y un atajo A – C en diagonal.
const square = {
  roads: [
    { c: 'residential', p: [[0, 0], [0, 0.001]] },
    { c: 'residential', p: [[0, 0.001], [0.001, 0.001]] },
    { c: 'footway', p: [[0, 0], [0.001, 0.001]] },
    { c: 'residential', p: [[0.5, 0.5], [0.5, 0.501]] },
  ],
};

test('une los cruces y elige el camino más corto', () => {
  const g = buildStreetGraph(square);
  assert.equal(g.nodes.length, 5);
  const a = nearestNode(g, { lat: 0, lng: 0 }).node;
  const c = nearestNode(g, { lat: 0.001, lng: 0.001 }).node;
  assert.deepEqual(shortestPath(g, a, c), [a, c]);
  const island = nearestNode(g, { lat: 0.5, lng: 0.5 }).node;
  assert.equal(shortestPath(g, a, island), null);
});

test('sin calle cerca o sin camino, el tramo va recto', () => {
  const g = buildStreetGraph(square);
  const far = { lat: 0.2, lng: 0.2 };
  const route = routeThroughStops(g, [{ lat: 0, lng: 0 }, far]);
  assert.deepEqual(route, [{ lat: 0, lng: 0 }, far]);
  assert.deepEqual(routeThroughStops(null, [far, far]), [far, far]);
});

test('con las calles reales, Catedral → Mina El Edén sigue la red y no da un rodeo absurdo', () => {
  const file = JSON.parse(readFileSync(new URL('../public/data/centro-calles.json', import.meta.url), 'utf8'));
  const g = buildStreetGraph(file);
  const catedral = { lat: 22.77543, lng: -102.57242 };
  const eden = { lat: 22.7778, lng: -102.5794 };
  const route = routeThroughStops(g, [catedral, eden]);
  assert.ok(route.length > 5, 'la ruta pasa por varios cruces');
  let meters = 0;
  for (let i = 1; i < route.length; i++) meters += distanceM(route[i - 1], route[i]);
  const straight = distanceM(catedral, eden);
  assert.ok(meters > straight && meters < straight * 2.5, `largo ${Math.round(meters)} m vs recta ${Math.round(straight)} m`);
});

const places = [
  { id: 'a', name: 'A', nameEs: 'A', lat: 22.775, lng: -102.572, tier: 2 },
  { id: 'b', name: 'B', nameEs: 'B', lat: 22.778, lng: -102.579, tier: 1 },
  { id: 'lejos', name: 'Far', nameEs: 'Lejos', lat: 22.6486, lng: -102.9908, tier: 2 },
];

test('numera en orden, junta repeticiones seguidas e ignora ids que no existen', () => {
  const stops = planStops({ id: 'p', title: { es: '', en: '' }, placeIds: ['a', 'a', 'nope', 'lejos', 'b'] }, places);
  assert.deepEqual(stops.map((s) => [s.number, s.place.id, s.inCity]), [[1, 'a', true], [2, 'lejos', false], [3, 'b', true]]);
  assert.equal(inCity3d({ lat: 22.7508, lng: -102.5186 }), false); // Guadalupe queda fuera de la maqueta
});

test('las paradas van primero con su número y lo demás queda atenuado', () => {
  const stops = planStops({ id: 'p', title: { es: '', en: '' }, placeIds: ['b', 'a'] }, places);
  const pois = [
    { id: 'place:a', kind: 'place', placeId: 'a', title: { es: 'A', en: 'A' }, lat: 0, lng: 0, tier: 2 },
    { id: 'place:c', kind: 'place', placeId: 'c', title: { es: 'C', en: 'C' }, lat: 0, lng: 0, tier: 1 },
    { id: 'puesto', kind: 'vendor', title: { es: 'P', en: 'P' }, lat: 0, lng: 0, tier: 3, pointKind: 'stand' },
  ];
  const out = applyPlan(pois, stops);
  assert.deepEqual(out.slice(0, 2).map((p) => [p.placeId, p.stopNumber, p.tier]), [['b', 1, 1], ['a', 2, 1]]);
  assert.equal(out.length, 4);
  assert.ok(out.slice(2).every((p) => p.dimmed && p.stopNumber === undefined));
  assert.equal(out.find((p) => p.id === 'place:c').tier, 3);
  assert.equal(out.find((p) => p.id === 'puesto').tier, 3);
  const cam = planCamera(stops, { lat: 0, lng: 0, altitude: 2440, range: 1800, tilt: 62, heading: 60 });
  assert.ok(cam && cam.range >= 800 && Math.abs(cam.lat - 22.7765) < 0.01 && Math.abs(cam.lng + 102.5755) < 0.01);
  assert.equal(planCamera(stops.filter((s) => !s.inCity), cam), null);
});
