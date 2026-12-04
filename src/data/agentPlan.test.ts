/// <reference types="node" />
// Pruebas del cliente del plan del agente para «Arma tu paseo» (#167). Corren en CI con `bun run test`;
// las del navegador están en scripts/test-167-arma-tu-paseo.mjs.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { PLAN_INTERESTS } from '../server/planHints.ts';
import {
  ANOTHER_OPTION_TRIES,
  PLAN_SHEET_INTERESTS,
  PLAN_URL,
  anotherOption,
  fetchPlan,
  parsePlan,
  planRequest,
  type AgentPlan,
  type AgentPlanStop,
} from './agentPlan.ts';

const text = (es: string) => ({ es, en: es });
const stop = (placeId: string, arriveAt = '2026-12-05T12:32:00-06:00'): AgentPlanStop => ({
  placeId, kind: placeId.startsWith('puesto') ? 'vendor' : 'place', name: text(placeId), lat: 22.775, lng: -102.572,
  reason: text(`por ${placeId}`), arriveAt, stayMin: 20, walkMin: 3, waitMin: null, source: 'prueba',
});
const planOf = (...ids: string[]): AgentPlan => ({ _mock: true, at: '2026-12-05T12:30:00-06:00', stops: ids.map((id) => stop(id)), totalMin: 60, notes: [] });

describe('la petición', () => {
  test('lleva lo elegido en la hoja y nada vacío; 1 h si no se eligió tiempo', () => {
    const at = new Date('2026-12-05T18:30:00Z');
    assert.deepEqual(planRequest({}, { lat: 1, lng: 2 }, at), { start: { lat: 1, lng: 2 }, minutes: 60, at: '2026-12-05T18:30:00.000Z' });
    assert.deepEqual(
      planRequest({ minutes: 120, interests: ['museos'], budget: '$$', mobility: 'carriola', hungry: true }, { lat: 1, lng: 2 }, at, ['x']),
      { start: { lat: 1, lng: 2 }, minutes: 120, budget: '$$', interests: ['museos'], mobility: 'carriola', hungry: true, at: '2026-12-05T18:30:00.000Z', avoid: ['x'] },
    );
  });

  test('los intereses de la hoja son del vocabulario del agente', () => {
    for (const i of PLAN_SHEET_INTERESTS) assert.ok((PLAN_INTERESTS as readonly string[]).includes(i), `${i} no lo conoce el agente`);
  });
});

describe('fetchPlan', () => {
  const ok = (body: unknown) => (async () => new Response(JSON.stringify(body), { status: 200 })) as typeof fetch;

  test('hace POST al proxy con el cuerpo en JSON y devuelve el plan', async () => {
    let seen: { url: string; init?: RequestInit } | null = null;
    const fetcher = (async (url: string, init?: RequestInit) => {
      seen = { url, init };
      return new Response(JSON.stringify(planOf('plaza-armas')), { status: 200 });
    }) as unknown as typeof fetch;
    const plan = await fetchPlan({ start: { lat: 1, lng: 2 }, minutes: 60 }, undefined, fetcher);
    assert.equal(plan?.stops[0].placeId, 'plaza-armas');
    assert.equal(seen!.url, PLAN_URL);
    assert.equal(seen!.init?.method, 'POST');
    assert.deepEqual(JSON.parse(String(seen!.init?.body)), { start: { lat: 1, lng: 2 }, minutes: 60 });
  });

  test('sin API, con error o con algo que no es un plan: null (nunca un plan inventado)', async () => {
    assert.equal(await fetchPlan({ start: { lat: 1, lng: 2 }, minutes: 60 }, undefined, (async () => new Response('sin API', { status: 503 })) as typeof fetch), null);
    assert.equal(await fetchPlan({ start: { lat: 1, lng: 2 }, minutes: 60 }, undefined, (async () => { throw new TypeError('red'); }) as typeof fetch), null);
    assert.equal(await fetchPlan({ start: { lat: 1, lng: 2 }, minutes: 60 }, undefined, ok({ stops: [{ placeId: 1 }], notes: [] })), null);
    assert.equal(parsePlan({ stops: 'no' }), null);
    const aborted = AbortSignal.abort();
    // Una red que no contesta hasta que se cancela (aquí la petición llega ya cancelada).
    const waits = ((_: string, init?: RequestInit) =>
      new Promise((_, reject) => {
        if (init?.signal?.aborted) reject(init.signal.reason);
        else init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
      })) as unknown as typeof fetch;
    assert.equal(await fetchPlan({ start: { lat: 1, lng: 2 }, minutes: 60 }, aborted, waits), null);
  });
});

describe('«Otra opción»', () => {
  test('cambia esa parada y, si el agente conserva las demás, basta una petición', async () => {
    const calls: string[][] = [];
    const result = await anotherOption(planOf('a', 'b', 'c'), 1, async (avoid) => {
      calls.push(avoid);
      return planOf('a', 'x', 'c');
    });
    assert.deepEqual(calls, [['b']]);
    assert.deepEqual(result?.plan.stops.map((s) => s.placeId), ['a', 'x', 'c']);
    assert.deepEqual(result?.dropped, []);
  });

  test('si lo nuevo desplaza a otra parada, se evita también y se vuelve a pedir hasta conservarlas', async () => {
    const calls: string[][] = [];
    // El agente: si se puede, «x» desplaza a «c»; sin «x», queda «y» y «c» se conserva.
    const result = await anotherOption(planOf('a', 'b', 'c'), 1, async (avoid) => {
      calls.push(avoid);
      return avoid.includes('x') ? planOf('a', 'y', 'c') : planOf('a', 'x', 'z');
    });
    assert.deepEqual(calls, [['b'], ['b', 'x', 'z']]);
    assert.deepEqual(result?.plan.stops.map((s) => s.placeId), ['a', 'y', 'c']);
    assert.deepEqual(result?.dropped, []);
  });

  test('si no caben todas, se queda con el plan que conserva más y dice cuál no cupo', async () => {
    let n = 0;
    const result = await anotherOption(planOf('a', 'b', 'c'), 0, async () => (++n === 2 ? planOf('y', 'b') : planOf(`x${n}`)), ['viejo']);
    assert.equal(n, ANOTHER_OPTION_TRIES);
    assert.deepEqual(result?.plan.stops.map((s) => s.placeId), ['y', 'b']);
    assert.deepEqual(result?.dropped.map((s) => s.placeId), ['c']);
  });

  test('lo que ya se descartó sigue evitado; sin API, null', async () => {
    const calls: string[][] = [];
    await anotherOption(planOf('a', 'b'), 0, async (avoid) => (calls.push(avoid), planOf('x', 'b')), ['antes']);
    assert.deepEqual(calls, [['antes', 'a']]);
    assert.equal(await anotherOption(planOf('a', 'b'), 0, async () => null), null);
  });
});
