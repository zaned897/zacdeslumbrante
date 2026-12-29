/// <reference types="node" />
// Rutas de PlataBús en la maqueta (#474). Correr con `bun run test`.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PLATABUS_ROUTES, PLATABUS_ROUTE_PATHS, PLATABUS_ROUTES_SOURCE, routeHasPath, searchRoutes } from './platabusRoutes.ts';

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

describe('trazos', () => {
  test('sin permiso de Seduvot no hay trazos: ninguna ruta se puede dibujar', () => {
    assert.deepEqual(Object.keys(PLATABUS_ROUTE_PATHS), []);
    for (const r of PLATABUS_ROUTES) assert.equal(routeHasPath(r.code), false, r.code);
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
    const chip = readFileSync(new URL('../components/map3d/PlatabusRoutesChip.tsx', import.meta.url), 'utf8');
    assert.doesNotMatch(chip, /platabusRoutes/);
  });
});
