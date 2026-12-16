import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PLAN_LINK_MAX_LENGTH, decodePlan, encodePlan, planUrl } from '../src/data/planLink.ts';

// Ids de ejemplo con la forma de src/data/places.ts; la lista conocida la pasa la app.
const KNOWN = ['catedral-zacatecas', 'cerro-de-la-bufa', 'mina-el-eden', 'museo-rafael-coronel'];

test('ida y vuelta: mismas paradas, mismo orden y mismos parámetros', () => {
  const plan = {
    placeIds: ['mina-el-eden', 'catedral-zacatecas', 'cerro-de-la-bufa'],
    params: { minutes: 90, interests: ['museos', 'historia'], budget: '$$', mobility: 'carriola', hungry: true },
  };
  const text = encodePlan(plan);
  assert.equal(text, '1.pmina-el-eden~catedral-zacatecas~cerro-de-la-bufa.m90.b2.wcarriola.h.imuseos~historia');
  assert.deepEqual(decodePlan(text, KNOWN), plan);
});

test('el texto es URL-safe y no cambia al pasar por URLSearchParams', () => {
  const text = encodePlan({ placeIds: KNOWN, params: { minutes: 60, budget: '$$$' } });
  assert.match(text, /^[a-z0-9.~-]+$/);
  const url = new URL(planUrl('https://example.com', { placeIds: KNOWN, params: { minutes: 60, budget: '$$$' } }));
  assert.equal(url.searchParams.get('plan'), text);
  assert.equal(url.hash, '#3d');
});

test('no lleva coordenadas ni campos personales aunque vengan en el objeto', () => {
  const text = encodePlan({
    placeIds: ['catedral-zacatecas'],
    params: { minutes: 60, start: { lat: 22.7756, lng: -102.5723 }, at: '2026-12-11T10:00', name: 'Ana' },
  });
  assert.equal(text, '1.pcatedral-zacatecas.m60');
  assert.doesNotMatch(text, /22|102|ana/i);
});

test('ignora ids que ya no existen y parámetros inválidos', () => {
  const plan = decodePlan('1.pcatedral-zacatecas~ya-no-existe~mina-el-eden.m999.b7.wpatines.izz~arte.x-extra', KNOWN);
  assert.deepEqual(plan, { placeIds: ['catedral-zacatecas', 'mina-el-eden'], params: { interests: ['zz', 'arte'] } });
});

test('versión desconocida, liga rota o sin paradas válidas: null', () => {
  assert.equal(decodePlan('2.pcatedral-zacatecas', KNOWN), null);
  assert.equal(decodePlan('', KNOWN), null);
  assert.equal(decodePlan(null, KNOWN), null);
  assert.equal(decodePlan('%%%basura', KNOWN), null);
  assert.equal(decodePlan('1.pya-no-existe', KNOWN), null);
  assert.equal(decodePlan('1.m60', KNOWN), null);
  assert.equal(decodePlan(`1.p${'a'.repeat(PLAN_LINK_MAX_LENGTH)}`, KNOWN), null);
});

test('nunca pasa de 1,500 caracteres: recorta paradas del final', () => {
  const many = Array.from({ length: 30 }, (_, i) => `${'lugar-'.repeat(12)}${i}`);
  const text = encodePlan({ placeIds: many, params: { minutes: 120 } });
  assert.ok(text.length <= PLAN_LINK_MAX_LENGTH);
  const back = decodePlan(text, many);
  assert.ok(back && back.placeIds.length > 0 && back.placeIds.length < many.length);
  assert.deepEqual(back.placeIds, many.slice(0, back.placeIds.length));
});
