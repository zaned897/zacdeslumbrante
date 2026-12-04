import { progress } from '../progress/progressStore';
import { readVisits } from './visits';
import { startWalk, tick, toPetState, type PetState } from './petEngine';

/** La mascota guardada, al día con la hora y las visitas, sin guardar nada. */
export function readPetNow(now = new Date()): PetState | null {
  const stored = toPetState(progress.read<unknown>('pet'));
  return stored ? tick(stored, now, readVisits()).state : null;
}

/**
 * Empieza un paseo desde fuera de la pestaña Mascota: la tarjeta de la ciudad 3D (#112) y «Empezar»
 * de «Arma tu paseo» (#167). Como en la pestaña, primero cuentan las visitas pendientes y luego
 * empieza. Devuelve si la mascota quedó de paseo (sin mascota, cansada o sin paradas, no).
 */
export function startWalkNow(tourId: string, stops: string[], now = new Date()): boolean {
  const pet = readPetNow(now);
  if (!pet) return false;
  const next = startWalk(pet, tourId, stops, now);
  progress.write('pet', next);
  return next.walk?.tourId === tourId;
}
