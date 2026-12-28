/// <reference types="node" />
// Sellar una parada (#448). Corre en CI con `bun run test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkVisit, sealStop, VISIT_CHECK_URL, type VisitCheckResult } from './visitCheck.ts';

const result = (over: Partial<VisitCheckResult>): VisitCheckResult => ({
  placeId: 'catedral-zacatecas', sealed: false, method: null, radiusM: 40, distanceM: 25, confirm: false, code: null, ...over,
});
const fakeFetch = (body: unknown, status = 200) =>
  (async (url: string, init?: RequestInit) => {
    assert.equal(url, VISIT_CHECK_URL);
    assert.equal(init?.method, 'POST');
    return new Response(JSON.stringify(body), { status });
  }) as unknown as typeof fetch;

test('sella y anota la visita cuando la API dice que sí', async () => {
  const anotadas: string[] = [];
  const r = await sealStop({ placeId: 'catedral-zacatecas', lat: 22.7756, lng: -102.5724 }, (id) => anotadas.push(id), fakeFetch(result({ sealed: true, method: 'ubicacion' })));
  assert.equal(r?.method, 'ubicacion');
  assert.deepEqual(anotadas, ['catedral-zacatecas']);
});

test('no anota nada si no se sella (código incorrecto o lejos)', async () => {
  const anotadas: string[] = [];
  await sealStop({ placeId: 'catedral-zacatecas', code: 'NO-ES' }, (id) => anotadas.push(id), fakeFetch(result({ code: 'incorrecto' })));
  assert.deepEqual(anotadas, []);
});

test('sin API o con error, null y sin anotar', async () => {
  const anotadas: string[] = [];
  const caida = (async () => { throw new Error('sin red'); }) as unknown as typeof fetch;
  assert.equal(await sealStop({ placeId: 'x', code: 'A' }, (id) => anotadas.push(id), caida), null);
  assert.equal(await checkVisit({ placeId: 'x', code: 'A' }, fakeFetch({ detail: 'no' }, 404)), null);
  assert.deepEqual(anotadas, []);
});
