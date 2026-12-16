/// <reference types="node" />
// Pruebas de los filtros por intención de la ciudad 3D (#296). Corren en CI con `bun run test`; las
// del navegador están en scripts/test-296-filtros.mjs.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { ScenePoi } from '../types/scene3d';
import { placesLayer } from './layers/placesLayer.ts';
import { centroPointsLayer } from './layers/centroPointsLayer.ts';
import { PLAN_DIM_COLOR, inCity3d } from './mapPlan.ts';
import { ZACATECAS_3D_HOME } from '../data/tours3d.ts';
import { applyIntentFilter, intentCamera, matchesIntent } from './intentFilters.ts';

/** Puestos de calle como los arma `streetLifeLayer` (los de comida llevan categoría «gastronomy»). */
const STANDS: ScenePoi[] = [
  { id: 'vendor:gorditas', kind: 'vendor', title: { es: 'Gorditas', en: 'Gorditas' }, lat: 22.7752, lng: -102.5731, pointKind: 'stand', category: 'gastronomy', isMock: true },
  { id: 'vendor:plata', kind: 'vendor', title: { es: 'Platería', en: 'Silver' }, lat: 22.7749, lng: -102.5722, pointKind: 'stand', isMock: true },
];
/** Un reto sobre la Catedral (como el meteorito): no es el lugar. */
const CHALLENGE: ScenePoi = { id: 'meteorito', kind: 'challenge', placeId: 'catedral-zacatecas', title: { es: 'Meteorito', en: 'Meteorite' }, lat: 22.7756, lng: -102.5724 };

const city = async (): Promise<ScenePoi[]> => [...(await placesLayer.load()), ...(await centroPointsLayer.load()), ...STANDS, CHALLENGE];
const ids = (pois: ScenePoi[]) => pois.map((p) => p.placeId ?? p.id).sort();

describe('qué deja cada filtro', () => {
  test('Museos: todos los museos del catálogo y nada más', async () => {
    const pois = await city();
    const museums = pois.filter((p) => p.category === 'museum');
    assert.ok(museums.length >= 4);
    const { matches } = applyIntentFilter(pois, 'museos');
    assert.deepEqual(ids(matches), ids(museums));
  });

  test('Templos: los templos más la Catedral, que en el catálogo es monumento; el reto sobre ella no cuenta', async () => {
    const pois = await city();
    const { matches } = applyIntentFilter(pois, 'templos');
    assert.ok(matches.some((p) => p.placeId === 'catedral-zacatecas' && p.kind === 'place'));
    assert.ok(matches.every((p) => p.category === 'temple' || p.placeId === 'catedral-zacatecas'));
    assert.equal(matches.filter((p) => p.category === 'temple').length, pois.filter((p) => p.category === 'temple').length);
    assert.ok(!matches.includes(CHALLENGE));
  });

  test('Miradores: los miradores más La Bufa', async () => {
    const { matches } = applyIntentFilter(await city(), 'miradores');
    assert.ok(matches.some((p) => p.placeId === 'cerro-de-la-bufa'));
    assert.ok(matches.some((p) => p.category === 'viewpoint'));
    assert.ok(matches.every((p) => p.category === 'viewpoint' || p.placeId === 'cerro-de-la-bufa'));
  });

  test('Comer: mercados y puestos de comida, no la platería', async () => {
    const { matches } = applyIntentFilter(await city(), 'comer');
    assert.ok(matches.some((p) => p.category === 'market'));
    assert.ok(matches.some((p) => p.id === 'vendor:gorditas'));
    assert.ok(!matches.some((p) => p.id === 'vendor:plata'));
  });

  test('Hoy: solo los lugares de los eventos de hoy; sin eventos con lugar, ninguno', async () => {
    const pois = await city();
    const today = applyIntentFilter(pois, 'hoy', ['catedral-zacatecas']).matches;
    assert.deepEqual(today.map((p) => p.id), ['place:catedral-zacatecas']);
    assert.equal(applyIntentFilter(pois, 'hoy', []).matches.length, 0);
    assert.equal(matchesIntent(CHALLENGE, 'hoy', ['catedral-zacatecas']), false);
  });
});

describe('cómo se ve la ciudad con un filtro', () => {
  test('lo que queda va primero y con nombre (imprescindible); lo demás con nivel se atenúa; los pines sin nivel se quitan', async () => {
    const pois = await city();
    const { pois: shown, matches } = applyIntentFilter(pois, 'comer');
    const head = shown.slice(0, matches.length);
    assert.deepEqual(head.map((p) => p.id), matches.map((p) => p.id));
    for (const p of head) {
      // Imprescindibles, también los puestos: de lejos un puesto chico no se vería.
      assert.equal(p.tier, 1);
      assert.equal(p.pointKind, undefined);
      assert.ok(!p.dimmed);
    }
    assert.ok(head.some((p) => p.id === 'vendor:gorditas' && p.kind === 'vendor'), 'el puesto de comida sigue siendo puesto al tocarlo');
    const rest = shown.slice(matches.length);
    assert.ok(rest.length > 0);
    for (const p of rest) {
      assert.equal(p.dimmed, true);
      assert.equal(p.color, PLAN_DIM_COLOR);
      if (!p.pointKind) assert.equal(p.tier, 3);
    }
    assert.ok(!shown.some((p) => p.id === CHALLENGE.id), 'el reto (pin sin nivel) sigue a la vista');
  });

  test('sin filtro no cambia nada (la jerarquía normal es la lista tal cual)', async () => {
    const pois = await city();
    const before = JSON.stringify(pois);
    applyIntentFilter(pois, 'museos');
    assert.equal(JSON.stringify(pois), before, 'el filtro cambió la lista original');
  });

  test('la cámara encuadra lo que queda; sin lugares en la ciudad no se mueve', async () => {
    const { matches } = applyIntentFilter(await city(), 'museos');
    const inside = matches.filter(inCity3d);
    const camera = intentCamera(matches, ZACATECAS_3D_HOME);
    assert.ok(camera);
    const lats = inside.map((p) => p.lat);
    const lngs = inside.map((p) => p.lng);
    // El centro cae en la caja de los museos (con el corrimiento de la tarjeta de abajo, un poco hacia la cámara).
    assert.ok(camera.lat > Math.min(...lats) - 0.004 && camera.lat < Math.max(...lats) + 0.004);
    assert.ok(camera.lng > Math.min(...lngs) - 0.004 && camera.lng < Math.max(...lngs) + 0.004);
    assert.ok(camera.range >= 900 && camera.range <= 3000);
    assert.equal(intentCamera([], ZACATECAS_3D_HOME), null);
    const far: ScenePoi = { id: 'place:jerez', kind: 'place', placeId: 'jerez', title: { es: 'Jerez', en: 'Jerez' }, lat: 22.65, lng: -103.0 };
    assert.equal(intentCamera([far], ZACATECAS_3D_HOME), null);
  });
});
