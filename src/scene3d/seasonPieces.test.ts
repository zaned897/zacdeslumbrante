/// <reference types="node" />
// Geometría de los adornos de temporada (#212). Corren en CI con `bun run test`.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { archGeometry, discTriangles, FULL_BUDGET, LITE_BUDGET, pieceBudget, snowFlakeCounts, SNOW_MAX_FLAKES, piecesGeometry, ribbonTriangles, sampleAlong, treeGeometry, TUNNEL_STEP_M } from './seasonPieces.ts';

const flat = () => 100;
const project = (lat: number, lng: number) => ({ x: lng * 100_000, z: -lat * 100_000 });

describe('sampleAlong', () => {
  test('un punto cada paso, empezando a medio paso', () => {
    const pts = sampleAlong([{ x: 0, z: 0 }, { x: 50, z: 0 }], 14);
    assert.deepEqual(pts.map((p) => Math.round(p.x * 1e6) / 1e6), [7, 21, 35, 49]);
    assert.ok(pts.every((p) => p.angle === 0));
  });
  test('sigue el quiebre de la calle', () => {
    const pts = sampleAlong([{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 20 }], 10);
    assert.equal(pts.length, 3);
    assert.equal(pts[1].x, 10);
    assert.equal(pts[2].angle, Math.PI / 2);
  });
});

describe('árbol', () => {
  const g = treeGeometry({ x: 0, y: 100, z: 0 }, 27);
  test('va del suelo a 27 m y lleva la estrella arriba', () => {
    const ys = g.lights.map((p) => p.y);
    assert.equal(Math.min(...ys), 100);
    assert.ok(Math.max(...ys) < 127);
    assert.deepEqual(g.stars, [{ x: 0, y: 128, z: 0 }]);
    // El faro va en la punta, para encontrarlo desde la vista aérea.
    assert.deepEqual(g.beacons, g.stars);
  });
  test('los segmentos van en pares', () => {
    assert.equal(g.lines.length % 2, 0);
  });
});

describe('arco', () => {
  test('cruza la calle: los postes quedan a los lados del rumbo', () => {
    // Calle hacia +x: el arco va de lado a lado en z.
    const g = archGeometry({ x: 0, y: 0, z: 0 }, 0);
    const [a, , b] = g.lines;
    assert.ok(Math.abs(a.x) < 1e-9 && Math.abs(b.x) < 1e-9);
    assert.ok(Math.abs(a.z + b.z) < 1e-9 && Math.abs(a.z) > 3);
    assert.ok(g.lights.every((p) => p.y >= 4));
  });
});

describe('piecesGeometry', () => {
  test('el túnel y el árbol dejan franja dorada en el suelo', () => {
    const path = [{ lat: 0, lng: 0 }, { lat: 0, lng: 0.001 }];
    const tunnel = piecesGeometry([{ kind: 'tunel', id: 't', paths: [path] }], project, flat);
    assert.ok(tunnel.ribbons.length > 0 && tunnel.ribbons.length % 3 === 0);
    const tree = piecesGeometry([{ kind: 'arbol', id: 'a', at: { lat: 0, lng: 0 }, heightM: 27 }], project, flat);
    assert.ok(tree.ribbons.length > 0 && tree.beacons.length === 1);
  });
  test('un túnel de 100 m lleva un arco cada paso', () => {
    const path = [{ lat: 0, lng: 0 }, { lat: 0, lng: 0.001 }];
    const g = piecesGeometry([{ kind: 'tunel', id: 't', paths: [path] }], project, flat);
    const arches = Math.floor(100 / TUNNEL_STEP_M + 0.5);
    assert.equal(g.lights.length, arches * 13);
  });
  test('sin formas, nada', () => {
    assert.deepEqual(piecesGeometry([], project, flat), { lights: [], stars: [], beacons: [], lines: [], ribbons: [] });
  });
});

describe('franjas sobre el suelo', () => {
  test('una franja recta de 7 m: dos triángulos por tramo, a ambos lados de la línea y sobre el relieve', () => {
    const tris = ribbonTriangles([{ x: 0, z: 0 }, { x: 20, z: 0 }], 7, flat);
    assert.equal(tris.length, 5 * 6); // 20 m en tramos de 4 m
    const zs = tris.map((p) => p.z);
    assert.equal(Math.min(...zs), -3.5);
    assert.equal(Math.max(...zs), 3.5);
    assert.ok(tris.every((p) => p.y > 100 && p.y < 101));
  });
  test('cerrada vuelve al inicio', () => {
    const square = [{ x: 0, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 4 }, { x: 0, z: 4 }];
    assert.equal(ribbonTriangles(square, 2, flat, true).length, 4 * 6);
    assert.equal(ribbonTriangles(square, 2, flat).length, 3 * 6);
  });
  test('el disco del árbol es un abanico de 32 triángulos', () => {
    assert.equal(discTriangles({ x: 0, z: 0 }, 10, flat).length, 32 * 3);
  });
});

describe('nieve', () => {
  test('copos proporcionales al área de cada zona', () => {
    const [a, b] = snowFlakeCounts([
      { at: { lat: 0, lng: 0 }, radiusM: 10 },
      { at: { lat: 0, lng: 0 }, radiusM: 20 },
    ]);
    assert.ok(Math.abs(b / a - 4) < 0.1);
  });
  test('con muchas zonas no pasa del tope', () => {
    const zones = Array.from({ length: 200 }, () => ({ at: { lat: 0, lng: 0 }, radiusM: 45 }));
    const total = snowFlakeCounts(zones).reduce((x, y) => x + y, 0);
    assert.ok(total <= SNOW_MAX_FLAKES);
  });
});

describe('presupuesto (celular)', () => {
  test('celular con toque usa el ligero; computadora o ?adornos los fija', () => {
    assert.equal(pieceBudget('', true, 390), LITE_BUDGET);
    assert.equal(pieceBudget('', false, 390), FULL_BUDGET);
    assert.equal(pieceBudget('', true, 1024), FULL_BUDGET);
    assert.equal(pieceBudget('?adornos=completo', true, 390), FULL_BUDGET);
    assert.equal(pieceBudget('?adornos=ligero', false, 1440), LITE_BUDGET);
  });
  test('el ligero dibuja menos focos en callejones y menos copos', () => {
    const path = [{ lat: 0, lng: 0 }, { lat: 0, lng: 0.002 }];
    const shapes = [
      { kind: 'arcos' as const, id: 'a', paths: [path] },
      { kind: 'cascada' as const, id: 'c', paths: [path] },
    ];
    const full = piecesGeometry(shapes, project, flat, FULL_BUDGET).lights.length;
    const lite = piecesGeometry(shapes, project, flat, LITE_BUDGET).lights.length;
    assert.ok(lite < full * 0.6);
    const zones = Array.from({ length: 50 }, () => ({ at: { lat: 0, lng: 0 }, radiusM: 45 }));
    assert.ok(snowFlakeCounts(zones, LITE_BUDGET.maxFlakes).reduce((a, b) => a + b, 0) <= LITE_BUDGET.maxFlakes);
  });
});
