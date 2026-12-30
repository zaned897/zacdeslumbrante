/// <reference types="node" />
// Rutas de PlataBús en la maqueta (#474). Correr con `bun run test`.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  MAQUETA_BBOX,
  PLATABUS_ROUTES,
  PLATABUS_ROUTES_SOURCE,
  PLATABUS_TRAZOS_META,
  SHOW_ROUTES_OUTSIDE_MAQUETA,
  clipToMaqueta,
  levelCounts,
  maquetaMeters,
  routeFacts,
  routeHasPath,
  routePlaces,
  routeTrazo,
  searchRoutes,
  visibleRoutes,
} from './platabusRoutes.ts';

describe('lista de rutas', () => {
  test('27 rutas del planeador de Seduvot v3: 2 troncales y 25 alimentadoras, claves únicas', () => {
    assert.equal(PLATABUS_ROUTES.length, 27);
    assert.equal(PLATABUS_ROUTES.filter((r) => r.kind === 'troncal').length, 2);
    assert.equal(new Set(PLATABUS_ROUTES.map((r) => r.code)).size, 27);
    assert.match(PLATABUS_ROUTES_SOURCE.url, /^https:\/\/seduvot\.zacatecas\.gob\.mx\//);
  });
  test('cada ruta tiene al menos un sentido', () => {
    for (const r of PLATABUS_ROUTES) assert.ok(r.senses.length > 0, r.code);
  });
});

describe('niveles de trazo', () => {
  test('TR1 aproximada, 7 esquemáticas, ninguna grabada todavía y 19 pendientes', () => {
    assert.deepEqual(levelCounts(), { grabado: 0, aproximado: 1, esquematico: 7, pendiente: 19 });
    assert.equal(routeTrazo('TR1')?.level, 'aproximado');
    for (const code of ['TR2', 'AL02', 'AL06', 'AL07', 'AL10', 'AL14', 'AL25']) assert.equal(routeTrazo(code)?.level, 'esquematico', code);
    assert.equal(routeTrazo('AL03'), null);
    assert.equal(routeHasPath('AL03'), false);
  });
  test('cada trazo trae fuentes con fecha ajenas al mapa de Seduvot y a platabus.live; el esquemático solo une sus lugares', () => {
    for (const r of PLATABUS_ROUTES) {
      const t = routeTrazo(r.code);
      if (!t) continue;
      assert.ok(t.sources.length > 0, r.code);
      for (const src of t.sources) {
        assert.match(src.published, /^\d{4}-\d{2}-\d{2}$/);
        assert.doesNotMatch(src.url, /platabus\.live/);
      }
      if (t.level === 'aproximado') {
        assert.ok(t.confidence, r.code);
        for (const src of t.sources) assert.doesNotMatch(src.url, /seduvot/, r.code);
      }
      if (t.level === 'esquematico') {
        // Solo los lugares que nombra la ruta, en línea recta: nada de calles inventadas.
        assert.ok((t.stops?.length ?? 0) >= 2, r.code);
        assert.equal(t.points.length, t.stops!.length, r.code);
      }
      assert.ok(t.notes?.es && t.notes.en, r.code);
    }
    assert.match(PLATABUS_TRAZOS_META.roadsLicense, /ODbL/);
    assert.match(PLATABUS_TRAZOS_META.generated, /^\d{4}-\d{2}-\d{2}$/);
  });
  test('TR1 va del Hospital General hacia Guadalupe, pasa por el Campus Siglo XXI y mide entre 18 y 30 km', () => {
    const t = routeTrazo('TR1')!;
    assert.ok(t.lengthM > 18_000 && t.lengthM < 30_000, String(t.lengthM));
    // Campus UAZ Siglo XXI: a menos de 150 m de algún punto del trazo.
    const near = (lat: number, lng: number, m: number) =>
      t.points.some((p) => Math.hypot((p.lat - lat) * 111_320, (p.lng - lng) * 111_320 * Math.cos((lat * Math.PI) / 180)) < m);
    assert.ok(near(22.77089, -102.64277, 150), 'Campus UAZ Siglo XXI');
    const first = t.points[0];
    const last = t.points.at(-1)!;
    assert.ok(Math.abs(first.lat - 22.77792) < 0.002 && Math.abs(first.lng + 102.61875) < 0.002, 'inicio junto al Hospital General');
    assert.ok(last.lng > -102.49, 'final en Guadalupe');
  });
});

describe('clipToMaqueta', () => {
  const box = { lngMin: 0, latMin: 0, lngMax: 1, latMax: 1 };
  test('corta en el borde y se queda con el tramo de dentro', () => {
    const out = clipToMaqueta([{ lat: 0.5, lng: -1 }, { lat: 0.5, lng: 0.5 }, { lat: 0.5, lng: 2 }], box);
    assert.deepEqual(out, [{ lat: 0.5, lng: 0 }, { lat: 0.5, lng: 0.5 }, { lat: 0.5, lng: 1 }]);
  });
  test('sin puntos dentro no dibuja nada', () => {
    assert.deepEqual(clipToMaqueta([{ lat: 2, lng: 2 }, { lat: 3, lng: 3 }], box), []);
  });
  test('el tramo de TR1 en la maqueta queda dentro del relieve', () => {
    const part = clipToMaqueta(routeTrazo('TR1')!.points);
    assert.ok(part.length >= 10);
    for (const p of part) {
      assert.ok(p.lng >= MAQUETA_BBOX.lngMin - 1e-9 && p.lng <= MAQUETA_BBOX.lngMax + 1e-9);
      assert.ok(p.lat >= MAQUETA_BBOX.latMin - 1e-9 && p.lat <= MAQUETA_BBOX.latMax + 1e-9);
    }
  });
});

describe('qué se enseña', () => {
  test('solo las rutas que pasan por la maqueta; las demás se ocultan sin borrarse', () => {
    assert.equal(SHOW_ROUTES_OUTSIDE_MAQUETA, false);
    assert.deepEqual(visibleRoutes().map((r) => r.code), ['TR1', 'AL06', 'AL07', 'AL14']);
    // Los datos siguen ahí: con la bandera encendida vuelven las 27.
    assert.equal(visibleRoutes(PLATABUS_ROUTES, true).length, 27);
    assert.equal(routeTrazo('AL10')?.level, 'esquematico');
  });
  test('el buscador solo encuentra rutas visibles', () => {
    assert.deepEqual(searchRoutes('guadalupe', visibleRoutes()).map((r) => r.code), ['TR1']);
  });
  test('ficha: tramo en la maqueta, lugares marcados y datos generales sin horas por parada', () => {
    const inside = maquetaMeters('TR1');
    assert.ok(inside > 3_000 && inside < routeTrazo('TR1')!.lengthM, String(inside));
    const names = routePlaces('TR1').filter((p) => p.inMaqueta).map((p) => p.name);
    assert.deepEqual(names, ['Presidencia Municipal de Zacatecas', 'Plaza Bicentenario', 'Soriana (López Mateos)']);
    const facts = routeFacts();
    assert.equal(facts.find((f) => f.id === 'horario-lv')?.status, 'en-conflicto');
    assert.ok(facts.find((f) => f.id === 'horario-lv')!.claims.length >= 2);
    assert.ok(facts.some((f) => f.id === 'transbordo'));
    assert.ok(facts.some((f) => f.id === 'tarifa' || f.id === 'tarifa-general'));
  });
});

describe('searchRoutes', () => {
  test('por clave, por nombre y sin acentos', () => {
    assert.deepEqual(searchRoutes('tr1').map((r) => r.code), ['TR1']);
    assert.deepEqual(searchRoutes('san agustin').map((r) => r.code), ['AL12', 'AL13']);
    assert.equal(searchRoutes('').length, 27);
    assert.equal(searchRoutes('xyz').length, 0);
  });
});

describe('carga', () => {
  test('la Ciudad carga el submenú solo al tocar el botón', () => {
    const view = readFileSync(new URL('../components/Map3DView.tsx', import.meta.url), 'utf8');
    assert.match(view, /lazy\(\(\) => import\('\.\/map3d\/PlatabusRoutesSheet'\)\)/);
    assert.doesNotMatch(view, /from '\.\.\/data\/platabusRoutes'/);
    // Los trazos se piden solo al encender una ruta.
    assert.match(view, /import\('\.\.\/data\/platabusRoutes'\)/);
    const chip = readFileSync(new URL('../components/map3d/PlatabusRoutesChip.tsx', import.meta.url), 'utf8');
    assert.doesNotMatch(chip, /platabusRoutes/);
  });
});
