/// <reference types="node" />
// Pruebas del tren de carga pedido (#361): cuenta, descanso, apagado, movimiento reducido y seguirlo.
// Corren en CI con `bun run test`; el ciclo al azar de siempre (#246) está en scripts/test-freight-train.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { RailLayer } from './rail';
import { FreightTrain, SUMMON_REST_SECONDS, SUMMON_SECONDS } from './freightTrain.ts';

// El tren lee «reducir movimiento» y si la pestaña está oculta.
const motion = { matches: false };
Object.assign(globalThis, { matchMedia: () => motion, document: { hidden: false } });

/** Vía sintética de 1 km hacia el sur, solo para la prueba; nunca datos de vía reales. */
function makeTrain() {
  motion.matches = false;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  const controls = { target: new THREE.Vector3(), update() {} } as unknown as OrbitControls;
  const rail = { lineA: [[new THREE.Vector3(), new THREE.Vector3(0, 0, 1000)]], crossings: [] } as unknown as RailLayer;
  const train = new FreightTrain(THREE, scene, rail, camera, controls);
  const advance = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) train.tick(1 / 60);
  };
  const head = () => scene.getObjectByName('freight-train')!.children[0].position;
  return { train, advance, head, camera, controls };
}

test('#361: «Que pase ahora» cuenta 10 s y la locomotora pasa frente a la cámara al terminar', () => {
  const { train, advance, head } = makeTrain();
  const view = train.summon();
  assert.ok(view);
  assert.equal(train.state, 'warning');
  assert.deepEqual(train.summonInfo, { arrivesIn: SUMMON_SECONDS, restFor: 0, active: true });
  // La cámara mira de lado a la vía (norte–sur): el tren cruza la pantalla.
  assert.ok(Math.abs(Math.sin((view.heading * Math.PI) / 180)) > 0.99, `rumbo ${view.heading}`);
  // Mientras viene no se pide otro.
  assert.equal(train.summon(), null);
  advance(5);
  assert.ok(Math.abs((train.summonInfo.arrivesIn ?? 0) - 5) < 0.05, `faltan ${train.summonInfo.arrivesIn} s`);
  // Durante la cuenta el tren ya corre fuera de cuadro, pero para la vista todavía viene.
  assert.equal(train.state, 'warning');
  advance(5.02);
  assert.equal(train.summonInfo.arrivesIn, null);
  assert.equal(train.state, 'running');
  assert.ok(head().distanceTo(view.target) < 15, `la locomotora está a ${head().distanceTo(view.target).toFixed(1)} m del punto encuadrado`);
});

test('#361: tras la pasada pedida descansa 2 minutos; luego se puede pedir otra', () => {
  const { train, advance } = makeTrain();
  assert.ok(train.summon());
  // 1 km a 22 m/s más el largo del tren: termina de pasar en ~57 s.
  advance(70);
  assert.equal(train.state, 'waiting');
  assert.equal(train.summonInfo.active, false);
  assert.ok(train.summonInfo.restFor > SUMMON_REST_SECONDS - 20, `descanso ${train.summonInfo.restFor}`);
  assert.equal(train.summon(), null, 'se pudo pedir durante el descanso');
  // El descanso corre aunque el tren esté apagado.
  train.setEnabled(false);
  advance(SUMMON_REST_SECONDS);
  train.setEnabled(true);
  assert.equal(train.summonInfo.restFor, 0);
  assert.ok(train.summon());
});

test('#361: apagado o con movimiento reducido no se pide, y una cuenta en curso se cancela sin descanso', () => {
  const { train, advance } = makeTrain();
  train.setEnabled(false);
  assert.equal(train.state, 'disabled');
  assert.equal(train.summon(), null);
  train.setEnabled(true);

  motion.matches = true;
  assert.equal(train.summon(), null);
  motion.matches = false;

  // Movimiento reducido a media cuenta: se estaciona y la cuenta desaparece.
  assert.ok(train.summon());
  motion.matches = true;
  advance(1);
  assert.equal(train.state, 'parked');
  assert.deepEqual(train.summonInfo, { arrivesIn: null, restFor: 0, active: false });
  motion.matches = false;
  advance(1);

  // Apagarlo a media cuenta la cancela, sin descanso.
  assert.ok(train.summon());
  advance(2);
  train.setEnabled(false);
  assert.deepEqual(train.summonInfo, { arrivesIn: null, restFor: 0, active: false });
});

test('#361: «Seguir al tren» durante la cuenta: la cámara lo toma en cuanto sale', () => {
  const { train, advance, head, camera } = makeTrain();
  assert.ok(train.summon());
  train.watch(true);
  assert.equal(train.state, 'warning');
  advance(1);
  assert.equal(train.state, 'following');
  assert.ok(camera.position.distanceTo(head()) < 200, 'la cámara no sigue a la locomotora');
  // Dejar de seguir a media cuenta: para la vista el tren todavía viene, y pasa al terminar.
  train.stopFollowing();
  assert.equal(train.state, 'warning');
  advance(9.1);
  assert.equal(train.state, 'running');
});
