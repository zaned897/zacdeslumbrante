import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compactBuildingCamera, cityHomeCamera, focusCamera } from './buildingFocus';

const home = { lat: 22.7754, lng: -102.5724, altitude: 2440, range: 1800, tilt: 62, heading: 60 };

test('la vista inicial móvil acerca y baja la cámara sin mutar el encuadre de escritorio', () => {
  assert.deepEqual(cityHomeCamera(home, false), home);
  const mobile = cityHomeCamera(home, true);
  assert.deepEqual(mobile, { ...home, range: 820, tilt: 68 });
  assert.equal(home.range, 1800);
});

test('el enfoque móvil conserva blanco, rumbo y altitud, sin alejar maquetas ya cercanas', () => {
  const camera = focusCamera(home, { heading: 135, tilt: 60, range: 400 }, home.heading, home.altitude);
  assert.deepEqual(compactBuildingCamera(camera), { ...camera, range: 272, tilt: 68 });
  const close = { ...camera, range: 100, tilt: 76 };
  assert.deepEqual(compactBuildingCamera(close), close);
});
