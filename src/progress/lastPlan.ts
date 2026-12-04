/**
 * El último plan en el mapa (#169), en la clave `plan` del ProgressStore: en el dispositivo y, con
 * cuenta, también en ella. Se ofrece al volver a la ciudad.
 */
import { progress } from './progressStore';
import type { Localized } from '../types/scene3d';
import type { PlanParams } from '../data/planLink';
import type { PlanPlace } from '../scene3d/mapPlan';

export interface LastPlan {
  version: 1;
  updatedAt: string;
  title: Localized;
  placeIds: string[];
  params: PlanParams;
  /** Paradas fuera del catálogo (los puestos del plan del agente, #167), para que al retomar no falten. */
  places?: PlanPlace[];
  /** Si vino de un itinerario sugerido, para volver a él al salir. */
  itineraryId?: string;
  dayIndex?: number;
}

const isPlanPlace = (v: unknown): v is PlanPlace => {
  const p = v as PlanPlace;
  return !!p && typeof p.id === 'string' && typeof p.name === 'string' && typeof p.nameEs === 'string' && Number.isFinite(p.lat) && Number.isFinite(p.lng);
};

export function readLastPlan(): LastPlan | null {
  const raw = progress.read<Partial<LastPlan>>('plan');
  if (!raw || raw.version !== 1 || !Array.isArray(raw.placeIds) || !raw.placeIds.length) return null;
  if (typeof raw.title?.es !== 'string' || typeof raw.title?.en !== 'string') return null;
  return {
    version: 1,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
    title: raw.title,
    placeIds: raw.placeIds.filter((id): id is string => typeof id === 'string'),
    params: raw.params && typeof raw.params === 'object' ? raw.params : {},
    ...(Array.isArray(raw.places) && raw.places.some(isPlanPlace) ? { places: raw.places.filter(isPlanPlace) } : {}),
    ...(typeof raw.itineraryId === 'string' ? { itineraryId: raw.itineraryId } : {}),
    ...(typeof raw.dayIndex === 'number' ? { dayIndex: raw.dayIndex } : {}),
  };
}

export function saveLastPlan(plan: Omit<LastPlan, 'version' | 'updatedAt'>): void {
  progress.write<LastPlan>('plan', { version: 1, updatedAt: new Date().toISOString(), ...plan });
}
