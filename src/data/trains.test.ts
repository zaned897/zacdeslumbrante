import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isTrenecitoRunning, trenecitoNextOpening } from './trains';

// Fechas inyectadas, nunca el reloj del equipo (#361). Zacatecas está en UTC−6 todo el año.
const zacatecas = (iso: string) => new Date(`${iso}-06:00`);

test('#361: sábado 12:30 en Zacatecas el trenecito está en horario', () => {
  assert.equal(isTrenecitoRunning(zacatecas('2026-11-28T12:30:00')), true);
});

test('#361: martes 19:40 está cerrado y abre el miércoles a las 11:00', () => {
  const tuesday = zacatecas('2026-12-01T19:40:00');
  assert.equal(isTrenecitoRunning(tuesday), false);
  assert.deepEqual(trenecitoNextOpening(tuesday), { weekday: 3, hour: 11 });
});

test('#361: antes de las 11 de un día de horario abre ese mismo día; después de las 18, al siguiente', () => {
  assert.deepEqual(trenecitoNextOpening(zacatecas('2026-12-02T09:15:00')), { weekday: 3, hour: 11 });
  assert.equal(isTrenecitoRunning(zacatecas('2026-12-02T18:00:00')), false);
  assert.deepEqual(trenecitoNextOpening(zacatecas('2026-12-02T18:00:00')), { weekday: 4, hour: 11 });
  // Domingo en la noche: lunes y martes no hay, abre el miércoles.
  assert.deepEqual(trenecitoNextOpening(zacatecas('2026-11-29T20:00:00')), { weekday: 3, hour: 11 });
});

test('#361: la hora es la de Zacatecas, no la del equipo', () => {
  // Sábado 12:30 en Zacatecas es sábado 18:30 en UTC: un reloj en UTC no lo cambia.
  const saturday = new Date('2026-11-28T18:30:00Z');
  assert.equal(isTrenecitoRunning(saturday), true);
  // Domingo 00:30 en UTC todavía es sábado 18:30 en Zacatecas: ya cerró.
  const lateSaturday = new Date('2026-11-29T00:30:00Z');
  assert.equal(isTrenecitoRunning(lateSaturday), false);
  assert.deepEqual(trenecitoNextOpening(lateSaturday), { weekday: 0, hour: 11 });
});
