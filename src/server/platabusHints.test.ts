/// <reference types="node" />
// PlataBús en el chat (#459). Correr con `bun run test`.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { PLATABUS_FACTS, PLATABUS_SOURCES } from '../data/platabus.ts';
import {
  asksAboutPlatabus,
  farePhase,
  platabusFallbackText,
  platabusInstruction,
  platabusSources,
  zacatecasToday,
} from './platabusHints.ts';

describe('asksAboutPlatabus', () => {
  const yes = [
    '¿A qué hora pasa el PlataBús?',
    'cuanto cuesta el plata bus',
    '¿Qué camión me lleva a la Bufa?',
    'Is there public transport to Guadalupe?',
    'How much is the bus?',
    'horario del transporte público',
  ];
  const no = [
    '¿Qué actividades hay en el Museo Goitia?',
    'Ármame un paseo por el centro',
    'Is there a tour bus around the city?',
    'Horario del teleférico',
  ];
  for (const q of yes) test(`sí: ${q}`, () => assert.equal(asksAboutPlatabus(q), true));
  for (const q of no) test(`no: ${q}`, () => assert.equal(asksAboutPlatabus(q), false));
});

describe('datos con fuente', () => {
  test('cada fuente es https y trae fechas', () => {
    for (const s of PLATABUS_SOURCES) {
      assert.match(s.url, /^https:\/\//, s.id);
      assert.match(s.published, /^\d{4}-\d{2}-\d{2}$/, s.id);
      assert.match(s.readOn, /^\d{4}-\d{2}-\d{2}$/, s.id);
    }
  });

  test('cada dato cita fuentes que existen y su estado cuadra con ellas', () => {
    const ids = new Set(PLATABUS_SOURCES.map((s) => s.id));
    for (const f of PLATABUS_FACTS) {
      assert.ok(f.claims.length > 0, f.id);
      for (const c of f.claims) {
        assert.ok(c.sources.length > 0, f.id);
        for (const id of c.sources) assert.ok(ids.has(id), `${f.id}: ${id}`);
      }
      if (f.status === 'en-conflicto') assert.ok(f.claims.length > 1, `${f.id}: un conflicto trae dos versiones`);
      if (f.status === 'verificado') {
        assert.equal(f.claims.length, 1, f.id);
        assert.ok(f.claims[0].sources.length >= 2, `${f.id}: verificado pide dos fuentes`);
      }
      if (f.status === 'sin-verificar') assert.equal(f.claims[0].sources.length, 1, f.id);
    }
  });

  test('la lista de fuentes del chat va numerada desde 1', () => {
    const list = platabusSources();
    assert.equal(list.length, PLATABUS_SOURCES.length);
    assert.deepEqual(list.map((s) => s.n), list.map((_, i) => i + 1));
  });
});

describe('farePhase', () => {
  test('etapas por fecha', () => {
    assert.equal(farePhase('2026-12-10'), 'antes');
    assert.equal(farePhase('2026-12-11'), 'gratis');
    assert.equal(farePhase('2026-12-31'), 'gratis');
    assert.equal(farePhase('2027-01-01'), 'en-duda');
    assert.equal(farePhase('2027-01-31'), 'en-duda');
    assert.equal(farePhase('2027-02-01'), 'con-tarifa');
  });

  test('la fecha es la de Zacatecas, no la de UTC', () => {
    // 1 ene 2027 a las 03:00 UTC sigue siendo 31 dic en Zacatecas (UTC-6).
    assert.equal(zacatecasToday(new Date('2027-01-01T03:00:00Z')), '2026-12-31');
  });
});

describe('platabusInstruction', () => {
  const text = platabusInstruction('es', '2026-12-29');
  test('marca los conflictos y prohíbe rutas y paradas', () => {
    assert.match(text, /Horario de lunes a viernes \[EN CONFLICTO\]: 5:00 a 24:00 .* \/ contra \/ 5:30 a 23:00/);
    assert.match(text, /Viajes gratis para todos \[EN CONFLICTO\]/);
    assert.match(text, /No des rutas, paradas, recorridos, horas de paso/);
  });
  test('a «¿a qué hora pasa?» contesta con el horario de operación, y la cobertura no pinta lugares', () => {
    assert.match(text, /Si preguntan a qué hora pasa, .*da el horario de operación con su cita/);
    assert.match(text, /\[LUGARES: …\] pon solo los lugares que la pregunta nombra/);
  });
  test('trae cada fuente con su número y URL', () => {
    PLATABUS_SOURCES.forEach((s, i) => assert.ok(text.includes(`[${i + 1}] ${s.title}`), s.id));
  });
});

describe('platabusFallbackText', () => {
  test('en diciembre: gratis, con la otra versión a la vista', () => {
    const t = platabusFallbackText('es', '2026-12-29');
    assert.match(t, /^Hoy PlataBús es gratis, hasta el 31 de diciembre de 2026 \[\d\].*otra nota dice hasta el 31 de enero de 2027/);
    assert.match(t, /5:00 a 24:00 .*otra nota dice 5:30 a 23:00/);
    assert.match(t, /\$11 general; \$8/);
    assert.match(t, /Rutas, paradas y horas de paso aún no están confirmadas/);
  });
  test('en enero: no afirma que se cobre ni que sea gratis', () => {
    const t = platabusFallbackText('es', '2027-01-10');
    assert.match(t, /^Las fuentes no coinciden sobre si hoy ya se cobra/);
    assert.doesNotMatch(t, /^Hoy PlataBús es gratis/);
  });
  test('en inglés', () => {
    const t = platabusFallbackText('en', '2027-02-02');
    assert.match(t, /^Fares now apply\./);
    assert.match(t, /Routes, stops and arrival times are not confirmed yet/);
  });
  test('no da rutas ni paradas', () => {
    for (const lang of ['es', 'en'] as const) {
      assert.doesNotMatch(platabusFallbackText(lang, '2026-12-29'), /\b(?:TR\d|AL\d{1,2})\b/);
    }
  });
});
