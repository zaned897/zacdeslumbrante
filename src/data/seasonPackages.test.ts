/// <reference types="node" />
// Paquetes de temporada en el front (#212). Corren en CI con `bun run test`.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  activePackage,
  forcedNow,
  isOn,
  isSeasonPackage,
  lightsOff,
  lightsOn,
  loadActivePackage,
  resolvePieces,
  snowZones,
  type ClassedRoad,
  type NamedStreet,
  type SeasonPackage,
} from './seasonPackages.ts';

const read = (path: string): unknown => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const NAVIDAD = read('../../public/data/temporadas/navidad-2026.json') as SeasonPackage;
const STREETS = (read('../../public/data/centro-alumbrado.json') as { streets: NamedStreet[] }).streets;
const PLAZA = { id: 'plaza-armas', lat: 22.77617, lng: -102.5721 };

describe('cuándo está encendido navidad-2026', () => {
  test('el respaldo local es un paquete válido sin noche forzada', () => {
    assert.ok(isSeasonPackage(NAVIDAD));
    assert.equal(NAVIDAD.id, 'navidad-2026');
    assert.equal(NAVIDAD.sky?.forceNight, false);
  });
  test('se enciende el 1 dic y se apaga el 7 ene a las 00:00 de Zacatecas (06:00 UTC)', () => {
    assert.equal(lightsOn(NAVIDAD).toISOString(), '2026-12-01T06:00:00.000Z');
    assert.equal(lightsOff(NAVIDAD).toISOString(), '2027-01-07T06:00:00.000Z');
  });
  test('un segundo antes de la medianoche sigue; a la medianoche ya no', () => {
    assert.equal(isOn(NAVIDAD, new Date('2027-01-06T23:59:59-06:00')), true);
    assert.equal(isOn(NAVIDAD, new Date('2027-01-07T00:00:00-06:00')), false);
    assert.equal(isOn(NAVIDAD, new Date('2026-11-30T23:59:59-06:00')), false);
    assert.equal(isOn(NAVIDAD, new Date('2026-12-20T12:00:00-06:00')), true);
  });
  test('entre dos encendidos gana la menor prioridad', () => {
    const carrera = { ...NAVIDAD, id: 'carrera-2026', priority: 0, starts: '2026-12-20', ends: '2026-12-20' };
    assert.equal(activePackage([NAVIDAD, carrera], new Date('2026-12-20T10:00:00-06:00'))?.id, 'carrera-2026');
    assert.equal(activePackage([NAVIDAD, carrera], new Date('2026-12-21T10:00:00-06:00'))?.id, 'navidad-2026');
    assert.equal(activePackage([NAVIDAD], new Date('2027-01-07T00:00:00-06:00')), null);
  });
});

describe('?ahora', () => {
  test('sin zona es hora de Zacatecas', () => {
    assert.equal(forcedNow('?ahora=2027-01-07T00:00')?.toISOString(), '2027-01-07T06:00:00.000Z');
    assert.equal(forcedNow('?ahora=2027-01-06T23:59:59')?.toISOString(), '2027-01-07T05:59:59.000Z');
    assert.equal(forcedNow('?ahora=2027-01-07T06:00:00Z')?.toISOString(), '2027-01-07T06:00:00.000Z');
  });
  test('sin parámetro o ilegible, null', () => {
    assert.equal(forcedNow(''), null);
    assert.equal(forcedNow('?ahora=mañana'), null);
  });
});

type Res = { ok: boolean; json(): Promise<unknown> };
const ok = (body: unknown): Res => ({ ok: true, json: async () => body });
const missing: Res = { ok: false, json: async () => ({}) };

describe('loadActivePackage', () => {
  const night = new Date('2026-12-20T21:00:00-06:00');
  test('usa lo que manda la API', async () => {
    const urls: string[] = [];
    const pkg = await loadActivePackage(night, 50, async (url) => {
      urls.push(url);
      return ok({ at: '2026-12-20T21:00:00-06:00', package: NAVIDAD });
    });
    assert.equal(pkg?.id, 'navidad-2026');
    assert.equal(urls.length, 1);
    assert.match(urls[0], /^\/api\/py\/season-packages\/active\?at=2026-12-21T03%3A00%3A00\.000Z$/);
  });
  test('si la API dice que no hay paquete, no hay adornos', async () => {
    assert.equal(await loadActivePackage(night, 50, async () => ok({ package: null })), null);
  });
  test('sin la ruta en la API (404), la copia local', async () => {
    const pkg = await loadActivePackage(night, 50, async (url) => (url.startsWith('/data/temporadas/') ? ok(NAVIDAD) : missing));
    assert.equal(pkg?.id, 'navidad-2026');
  });
  test('sin API, la copia local también se apaga el 7 ene', async () => {
    const fetcher = async (url: string) => {
      if (url.startsWith('/api/')) throw new Error('sin red');
      return ok(NAVIDAD);
    };
    assert.equal((await loadActivePackage(new Date('2027-01-06T23:59:59-06:00'), 50, fetcher))?.id, 'navidad-2026');
    assert.equal(await loadActivePackage(new Date('2027-01-07T00:00:00-06:00'), 50, fetcher), null);
  });
});

describe('resolvePieces con navidad-2026', () => {
  const { shapes, skipped } = resolvePieces(NAVIDAD, [PLAZA], STREETS);
  test('dibuja el árbol de 27 m en Plaza de Armas, la villa y el túnel de Avenida Hidalgo', () => {
    assert.deepEqual(
      shapes.map((s) => [s.kind, s.id]),
      [
        ['arbol', 'arbol-plaza-armas'],
        ['zona', 'villa-navidena'],
        ['tunel', 'tunel-hidalgo'],
      ],
    );
    const tree = shapes[0];
    assert.ok(tree.kind === 'arbol' && tree.heightM === 27 && tree.at.lat === PLAZA.lat && tree.at.lng === PLAZA.lng);
    const tunnel = shapes[2];
    assert.ok(tunnel.kind === 'tunel' && tunnel.paths.length === STREETS.filter((s) => s.name === 'Avenida Hidalgo').length);
  });
  test('no inventa lugares: lo que no trae ancla se salta', () => {
    assert.deepEqual(
      skipped.map((s) => s.id),
      ['nacimiento-palacio', 'arco-reloj', 'cortinas-de-luz', 'arcos-callejon'],
    );
  });
  test('un lugar fuera del catálogo o una calle desconocida tampoco se dibujan', () => {
    const r = resolvePieces(NAVIDAD, [], []);
    assert.equal(r.shapes.length, 0);
    assert.equal(r.skipped.length, NAVIDAD.pieces.length);
  });
  test('un tipo desconocido no rompe nada', () => {
    const raro = { ...NAVIDAD, pieces: [{ id: 'x', type: 'cometa' } as unknown as SeasonPackage['pieces'][number]] };
    assert.deepEqual(resolvePieces(raro, [PLAZA], STREETS), { shapes: [], skipped: [{ id: 'x', reason: 'tipo desconocido cometa' }] });
  });
});

describe('nieve por zonas', () => {
  const { shapes } = resolvePieces(NAVIDAD, [PLAZA], STREETS);
  const MONUMENTS = (read('../../public/data/monumentos.json') as { monuments: Array<{ position: { lat: number; lng: number } }> })
    .monuments.map((m) => m.position);
  const near = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => Math.abs(a.lat - b.lat) < 1e-6 && Math.abs(a.lng - b.lng) < 1e-6;

  test('navidad-2026: Plaza de Armas y las maquetas, no las calles del túnel', () => {
    const zones = snowZones(NAVIDAD, shapes, MONUMENTS);
    // Árbol y villa en Plaza de Armas.
    assert.equal(zones.filter((z) => near(z.at, PLAZA)).length, 2);
    // Cada otra zona es una maqueta.
    const others = zones.filter((z) => !near(z.at, PLAZA));
    assert.ok(others.length > 5);
    assert.ok(others.every((z) => MONUMENTS.some((m) => near(m, z.at)) && z.radiusM === 30));
  });
  test('una maqueta dentro de Plaza de Armas no suma otra zona', () => {
    const zones = snowZones(NAVIDAD, shapes, [{ lat: PLAZA.lat + 0.0001, lng: PLAZA.lng }]);
    assert.equal(zones.length, 2);
  });
  test('con calles: true también cae sobre el túnel', () => {
    const conCalles = { ...NAVIDAD, effects: [{ type: 'nieve', params: { calles: true } }] };
    assert.ok(snowZones(conCalles, shapes).length > 2);
  });
  test('sin el efecto, sin nieve', () => {
    assert.deepEqual(snowZones({ ...NAVIDAD, effects: [] }, shapes, MONUMENTS), []);
  });
  test('sin piezas ni maquetas, sin nieve', () => {
    assert.deepEqual(snowZones(NAVIDAD, []), []);
  });
  test('radioM cambia el radio', () => {
    const zones = snowZones({ ...NAVIDAD, effects: [{ type: 'nieve', params: { radioM: 60 } }] }, shapes);
    assert.equal(zones[0].radiusM, 60);
  });
});

describe('callejones (pedido del dueño, 28 dic)', () => {
  const ROADS = (read('../../public/data/centro-calles.json') as { roads: ClassedRoad[] }).roads;
  const { shapes, skipped } = resolvePieces(NAVIDAD, [PLAZA], STREETS, ROADS);
  test('la lluvia de luces y los arcos de callejón van en los callejones peatonales cerca de Plaza de Armas', () => {
    const cortinas = shapes.find((s) => s.id === 'cortinas-de-luz');
    const arcos = shapes.find((s) => s.id === 'arcos-callejon');
    assert.ok(cortinas && cortinas.kind === 'cascada' && cortinas.paths.length > 10);
    assert.ok(arcos && arcos.kind === 'arcos' && arcos.paths.length === cortinas.paths.length);
    // Ningún tramo a más de ~500 m de la plaza.
    for (const path of arcos.paths) {
      const mid = path[Math.floor(path.length / 2)];
      assert.ok(Math.abs(mid.lat - PLAZA.lat) < 0.0055 && Math.abs(mid.lng - PLAZA.lng) < 0.0055);
    }
  });
  test('siguen sin dibujarse el arco con reloj y el nacimiento', () => {
    assert.deepEqual(skipped.map((s) => s.id), ['nacimiento-palacio', 'arco-reloj']);
  });
});
