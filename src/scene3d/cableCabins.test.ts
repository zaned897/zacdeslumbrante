/// <reference types="node" />
// Pruebas de pedir una cabina (#362): la próxima en salir del Grillo se salta su espera y sale en 3 s;
// las demás siguen su ritmo. Corren en CI con `bun run test`; las del horario y el avance de siempre
// están en scripts/test-cable-cabins.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { CableCarLayer } from './cableCar';
import { CABIN_CALL_SECONDS, CABIN_TURN_SECONDS, CableCabins, cabinCall, cabinPhase, parseCabinConfig, secondsToGrilloDeparture } from './cableCabins.ts';

const config = parseCabinConfig(JSON.parse(readFileSync(new URL('../../public/data/teleferico.json', import.meta.url), 'utf8')));
const period = 2 * (config.tripSeconds + CABIN_TURN_SECONDS);
const none = Array.from({ length: config.count }, () => 0);

test('#362: la cabina que espera en el andén del Grillo se salta su espera y sale en 3 s', () => {
  // La cabina 0 está en la vuelta del Grillo (tramo 3), a 15 s de salir.
  const elapsed = period - 15;
  assert.equal(cabinPhase(elapsed, 0, config).leg, 3);
  assert.ok(Math.abs(secondsToGrilloDeparture(elapsed, 0, config) - 15) < 1e-9);
  const { index, advance } = cabinCall(elapsed, none, config);
  assert.equal(index, 0);
  assert.ok(Math.abs(advance - 12) < 1e-9, `adelanto ${advance}`);
  // Con el adelanto sigue en el andén hasta los 3 s y entonces sale: entra al tramo 0.
  assert.equal(cabinPhase(elapsed + advance + CABIN_CALL_SECONDS - 0.05, 0, config).leg, 3);
  assert.equal(cabinPhase(elapsed + advance + CABIN_CALL_SECONDS + 0.05, 0, config).leg, 0);
});

test('#362: si ninguna espera, sale la que va llegando; la que ya sale en menos de 3 s sigue su curso', () => {
  // La cabina 0 sale en 1 s: no se le toca y se pide la siguiente en llegar.
  const elapsed = period - 1;
  const { index, advance } = cabinCall(elapsed, none, config);
  assert.notEqual(index, 0);
  const wait = secondsToGrilloDeparture(elapsed, index, config);
  assert.ok(Math.abs(advance - (wait - CABIN_CALL_SECONDS)) < 1e-9);
  // Nunca adelanta más que el espacio entre dos cabinas: no da una vuelta entera.
  assert.ok(advance > 0 && advance < period / config.count, `adelanto ${advance}`);
});

test('#362: otra pedida después toma en cuenta el adelanto de la anterior', () => {
  const elapsed = period - 15;
  const first = cabinCall(elapsed, none, config);
  const shifts = none.map((_, i) => (i === first.index ? first.advance : 0));
  // Cuando la primera ya salió, la siguiente pedida es otra cabina.
  const later = elapsed + CABIN_CALL_SECONDS + 1;
  assert.equal(cabinPhase(later + shifts[first.index], first.index, config).leg, 0);
  const second = cabinCall(later, shifts, config);
  assert.notEqual(second.index, first.index);
  assert.ok(second.advance >= 0);
});

// Las cabinas leen «reducir movimiento» y si la pestaña está oculta.
const motion = { matches: false };
Object.assign(globalThis, { matchMedia: () => motion, document: { hidden: false } });
/** Mediodía de un sábado en Zacatecas: dentro de horario. */
const NOON = new Date('2026-11-28T12:00:00-06:00');

/** Línea sintética de 640 m del Grillo (oeste) a la Bufa (este), solo para la prueba. */
function makeCabins() {
  const line = (z: number) => Array.from({ length: 33 }, (_, i) => new THREE.Vector3(i * 20, i * 3, z));
  const layer = {
    cabinConfig: config,
    cables: [line(-3), line(3)],
    stations: [
      { id: 'grillo', position: new THREE.Vector3(0, 0, 0), elevationM: 0 },
      { id: 'bufa', position: new THREE.Vector3(640, 96, 0), elevationM: 96 },
    ],
  } as unknown as CableCarLayer;
  const scene = new THREE.Scene();
  const controls = { target: new THREE.Vector3(), update() {}, enabled: true } as unknown as OrbitControls;
  const cabins = new CableCabins(THREE, scene, layer, new THREE.PerspectiveCamera(), controls, () => 0, '', false);
  const positions = () => scene.getObjectByName('cable-cabins')!.children.map((c) => c.position.clone());
  const advance = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) cabins.tick(1 / 60, NOON);
  };
  return { cabins, positions, advance };
}

test('#362: con la cabina en marcha, pedirla adelanta solo a una; las demás siguen su ritmo y la pedida sale a los 3 s', () => {
  const called = makeCabins();
  const plain = makeCabins();
  called.advance(1);
  plain.advance(1);
  assert.equal(called.cabins.getState().status, 'running');
  assert.equal(called.cabins.getState().callIn, null);
  assert.ok(called.cabins.call());
  assert.equal(called.cabins.getState().callIn, CABIN_CALL_SECONDS);
  // Mientras viene la pedida no se pide otra.
  assert.equal(called.cabins.call(), false);
  called.advance(0.5);
  plain.advance(0.5);
  const moved = called.positions().map((p, i) => p.distanceTo(plain.positions()[i]) > 0.01);
  assert.equal(moved.filter(Boolean).length, 1, 'se movió más de una cabina');
  const index = moved.indexOf(true);
  // A los 3 s la pedida sale del Grillo: deja el andén (x ≈ 0) y avanza por la línea.
  called.advance(CABIN_CALL_SECONDS - 0.5 - 0.1);
  const before = called.positions()[index].x;
  called.advance(2);
  assert.equal(called.cabins.getState().callIn, null);
  assert.ok(called.positions()[index].x > before + 0.5, 'la cabina pedida no salió');
});

test('#362: fuera de horario o con movimiento reducido no se pide', () => {
  const night = makeCabins();
  night.cabins.tick(1 / 60, new Date('2026-11-28T20:00:00-06:00'));
  assert.equal(night.cabins.getState().status, 'closed');
  assert.equal(night.cabins.call(), false);

  const reduced = makeCabins();
  motion.matches = true;
  reduced.advance(0.1);
  assert.equal(reduced.cabins.getState().status, 'reduced');
  assert.equal(reduced.cabins.call(), false);
  motion.matches = false;
});
