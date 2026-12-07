/// <reference types="node" />
// Pruebas de «Hoy en Zacatecas» (#163). Corren en CI con `bun run test`.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BackendEvent } from './seasons.ts';
import { agendaCount, agendaDays, agendaUrl, buildAgenda, loadAgenda, showable, townLabel } from './todayAgenda.ts';

const ev = (id: string, extra: Partial<BackendEvent> = {}): BackendEvent => ({
  id, kind: 'festival', name: { es: id, en: id }, start: '2026-12-01', end: '2026-12-12', seasonId: null,
  placeId: null, provisional: true, sourceUrl: 'https://ejemplo.gob.mx/fuente', sourceNote: 'nota', townId: null,
  reviewedAt: '2026-11-10', status: 'published', _mock: true, ...extra,
});

// Viernes 4 de diciembre de 2026, mediodía local.
const FRIDAY = new Date(2026, 11, 4, 12);

describe('agendaDays', () => {
  test('entre semana: hoy, sábado y domingo', () => {
    assert.deepEqual(agendaDays(FRIDAY), ['2026-12-04', '2026-12-05', '2026-12-06']);
    assert.deepEqual(agendaDays(new Date(2026, 11, 7, 9)), ['2026-12-07', '2026-12-12', '2026-12-13']);
  });
  test('sábado: sábado y domingo; domingo: solo hoy', () => {
    assert.deepEqual(agendaDays(new Date(2026, 11, 5, 9)), ['2026-12-05', '2026-12-06']);
    assert.deepEqual(agendaDays(new Date(2026, 11, 6, 9)), ['2026-12-06']);
  });
  test('cruza el fin de mes', () => {
    assert.deepEqual(agendaDays(new Date(2026, 11, 31, 9)), ['2026-12-31', '2027-01-02', '2027-01-03']);
  });
});

test('agendaUrl pide la capital sin town y Guadalupe con town', () => {
  assert.equal(agendaUrl('2026-12-04', null), '/api/py/events?date=2026-12-04');
  assert.equal(agendaUrl('2026-12-04', 'guadalupe'), '/api/py/events?date=2026-12-04&town=guadalupe');
});

test('showable: nunca sin fuente ni pendiente', () => {
  assert.equal(showable(ev('a')), true);
  assert.equal(showable(ev('b', { sourceUrl: null })), false);
  assert.equal(showable(ev('c', { sourceUrl: 'sin-esquema' })), false);
  assert.equal(showable(ev('d', { status: 'pending' })), false);
});

describe('buildAgenda', () => {
  const days = ['2026-12-04', '2026-12-05', '2026-12-06'];
  const requests = days.flatMap((day) => [null, 'guadalupe'].map((town) => ({ day, town })));

  test('junta capital y Guadalupe, quita repetidos y separa hoy del fin de semana', () => {
    const feria = ev('feria-virgen-guadalupe', { townId: 'guadalupe', placeId: 'guadalupe-pueblo-magico' });
    const concierto = ev('concierto', { start: '2026-12-05', end: '2026-12-05', provisional: false });
    const temporada = ev('navidad-base', { kind: 'season' });
    const responses = [[temporada], [feria], [concierto], [feria], [], [feria]];
    const agenda = buildAgenda(days, requests, responses);
    assert.ok(agenda);
    assert.deepEqual(agenda.today.map((i) => [i.event.id, i.days]), [['feria-virgen-guadalupe', days]]);
    assert.deepEqual(agenda.weekend.map((i) => [i.event.id, i.days]), [['concierto', ['2026-12-05']]]);
    assert.equal(agendaCount(agenda), 2);
  });

  test('con una llamada caída muestra lo que sí llegó', () => {
    const agenda = buildAgenda(days, requests, [null, [ev('feria')], null, null, null, null]);
    assert.equal(agenda?.today.length, 1);
  });

  test('si fallan todas, no hay agenda; si no hay eventos, agenda vacía', () => {
    assert.equal(buildAgenda(days, requests, requests.map(() => null)), null);
    const empty = buildAgenda(days, requests, requests.map(() => []));
    assert.deepEqual(empty && [empty.today, empty.weekend], [[], []]);
    assert.equal(agendaCount(null), 0);
  });

  test('no muestra eventos sin fuente', () => {
    const agenda = buildAgenda(days, requests, [[ev('sin', { sourceUrl: null })], [], [], [], [], []]);
    assert.equal(agendaCount(agenda), 0);
  });
});

test('loadAgenda hace una llamada por día y pueblo, y tolera las que fallan', async () => {
  const asked: string[] = [];
  const fake = (async (url: string) => {
    asked.push(url);
    if (url.includes('town=guadalupe')) throw new Error('sin red');
    return new Response(JSON.stringify({ events: [ev('feria')] }), { status: 200 });
  }) as unknown as typeof fetch;
  const agenda = await loadAgenda(FRIDAY, fake);
  assert.equal(asked.length, 6);
  assert.equal(agenda?.today[0].event.id, 'feria');
});

test('townLabel', () => {
  assert.equal(townLabel(null), 'Zacatecas');
  assert.equal(townLabel('guadalupe'), 'Guadalupe');
  assert.equal(townLabel('villanueva'), 'Villanueva');
});
