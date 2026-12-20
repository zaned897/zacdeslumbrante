/// <reference types="node" />
// Geometría de los adornos de temporada (#212). Corren en CI con `bun run test`.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { archGeometry, piecesGeometry, sampleAlong, treeGeometry, TUNNEL_STEP_M } from './seasonPieces.ts';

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
  test('un túnel de 100 m lleva un arco cada paso', () => {
    const path = [{ lat: 0, lng: 0 }, { lat: 0, lng: 0.001 }];
    const g = piecesGeometry([{ kind: 'tunel', id: 't', paths: [path] }], project, flat);
    const arches = Math.floor(100 / TUNNEL_STEP_M + 0.5);
    assert.equal(g.lights.length, arches * 13);
  });
  test('sin formas, nada', () => {
    assert.deepEqual(piecesGeometry([], project, flat), { lights: [], stars: [], lines: [] });
  });
});
