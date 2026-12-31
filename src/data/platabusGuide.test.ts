/// <reference types="node" />
// Guía de PlataBús (#467). Correr con `bun run test`.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { PLATABUS_FACTS } from './platabus.ts';
import { badgeFor, conflictParts, dayLabel, fill, platabusFact, sourcesSpan } from './platabusGuide.ts';
import { farePhase } from './platabusPhase.ts';
import { TRANSLATIONS } from './i18n.ts';
import { readFileSync } from 'node:fs';

describe('badgeFor', () => {
  test('verificado, una nota o en conflicto, según el dato', () => {
    assert.deepEqual(badgeFor(platabusFact('transbordo')), { kind: 'verificado', n: 4 });
    assert.deepEqual(badgeFor(platabusFact('tarjeta-costo')), { kind: 'una', n: 1 });
    assert.equal(badgeFor(platabusFact('horario-lv')).kind, 'choca');
    assert.equal(badgeFor(platabusFact('gratuidad')).kind, 'choca');
  });
  test('ningún dato verificado se marca con menos de dos notas', () => {
    for (const f of PLATABUS_FACTS) if (badgeFor(f).kind === 'verificado') assert.ok(badgeFor(f).n >= 2, f.id);
  });
});

describe('conflictParts', () => {
  test('la versión con más notas va primero', () => {
    assert.deepEqual(conflictParts(platabusFact('horario-lv'), 'es'), { n: 5, a: '5:00 a 24:00', b: '5:30 a 23:00' });
    const free = conflictParts(platabusFact('gratuidad'), 'es');
    assert.equal(free.n, 6);
    assert.equal(fill(TRANSLATIONS.es.platabusConflictNote, free), '6 notas dicen hasta el 31 de diciembre de 2026; una dice hasta el 31 de enero de 2027.');
  });
  test('un dato sin conflicto no se parte', () => {
    assert.throws(() => conflictParts(platabusFact('transbordo'), 'es'));
  });
});

describe('fechas', () => {
  test('el día no depende de la zona del aparato', () => {
    assert.equal(dayLabel('2026-12-29', 'es'), '29 de diciembre');
    assert.equal(dayLabel('2027-01-10', 'en'), 'January 10');
  });
  test('la tarjeta de Planes tiene una línea para cada etapa', () => {
    for (const lang of ['es', 'en'] as const) {
      const t = TRANSLATIONS[lang];
      for (const d of ['2026-12-01', '2026-12-29', '2027-01-10', '2027-02-02']) {
        const key = { antes: 'platabusCardAntes', gratis: 'platabusCardGratis', 'en-duda': 'platabusCardEnDuda', 'con-tarifa': 'platabusCardConTarifa' }[farePhase(d)] as keyof typeof t;
        assert.ok(t[key], `${lang} ${d}`);
      }
    }
  });
  test('las fuentes van del 2 al 22 dic', () => {
    assert.deepEqual(sourcesSpan('es'), { n: 11, from: '2 de diciembre', to: '22 de diciembre', checked: '28 de diciembre' });
  });
});

describe('carga', () => {
  test('Planes no importa la guía ni los datos completos: la guía se carga al tocar', () => {
    const plans = readFileSync(new URL('../components/app/PlansScreen.tsx', import.meta.url), 'utf8');
    assert.doesNotMatch(plans, /from '\.\.\/\.\.\/data\/platabus(?:Guide)?'/);
    assert.doesNotMatch(plans, /import \{[^}]*\} from '\.\/PlatabusGuideSheet'/);
    assert.match(plans, /lazy\(\(\) => import\('\.\/PlatabusGuideSheet'\)/);
  });
});
