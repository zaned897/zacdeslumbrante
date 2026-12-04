/**
 * «Plan en el mapa» (#168): una lista ordenada de `placeId` que la ciudad 3D muestra como ruta con
 * paradas numeradas, con las demás atracciones atenuadas. Hoy la llenan los itinerarios de
 * `src/data/itineraries.ts`; después, los planes del agente (#167) y las ligas compartidas (#169).
 * Sin imports de valores, para probarlo con `node scripts/test-street-route.mjs`.
 */
import type { PlaceCategory, PlaceTier } from '../types';
import type { Localized, SceneCamera, ScenePoi } from '../types/scene3d';

export interface MapPlan {
  /** Estable por plan (p. ej. itinerario y día), para no volver a volar si no cambió. */
  id: string;
  title: Localized;
  /** En orden de visita. Los ids que no existen se ignoran. */
  placeIds: string[];
  /** Paradas que no están en el catálogo, p. ej. los puestos del plan del agente (#167). */
  places?: PlanPlace[];
}

/** Lo que el plan necesita de un lugar (subconjunto de `Place`). */
export interface PlanPlace {
  id: string;
  name: string;
  nameEs: string;
  lat: number;
  lng: number;
  tier?: PlaceTier;
  category?: PlaceCategory;
}

export interface PlanStop {
  number: number;
  place: PlanPlace;
  /** false si queda fuera de la ciudad 3D (p. ej. un pueblo mágico). */
  inCity: boolean;
}

/** Caja de la ciudad 3D: la de `public/data/centro-calles.json`. Fuera de ella no hay calles ni maqueta. */
const CITY_BBOX = { lngMin: -102.59, latMin: 22.756, lngMax: -102.555, latMax: 22.79 };

export const inCity3d = (p: { lat: number; lng: number }): boolean =>
  p.lat >= CITY_BBOX.latMin && p.lat <= CITY_BBOX.latMax && p.lng >= CITY_BBOX.lngMin && p.lng <= CITY_BBOX.lngMax;

/** Color de las paradas del plan (cantera) y de lo atenuado. */
export const PLAN_STOP_COLOR = '#9A3412';
export const PLAN_DIM_COLOR = '#A8A29E';

/** Paradas numeradas 1, 2, 3…; una parada repetida seguida (p. ej. mañana y tarde en Jerez) cuenta una vez. */
export function planStops(plan: MapPlan, places: PlanPlace[], inCity = inCity3d): PlanStop[] {
  const stops: PlanStop[] = [];
  for (const id of plan.placeIds) {
    const place = places.find((p) => p.id === id);
    if (!place || stops[stops.length - 1]?.place.id === id) continue;
    stops.push({ number: stops.length + 1, place, inCity: inCity(place) });
  }
  return stops;
}

/**
 * Puntos de la escena con el plan encima: las paradas van primero (ganan al agrupar), como pin
 * grande con su número; el resto queda atenuado y como punto chico.
 */
export function applyPlan(pois: ScenePoi[], stops: PlanStop[]): ScenePoi[] {
  const shown = stops.filter((s) => s.inCity);
  // Un lugar repetido no seguido conserva el primer número.
  const byPlace = new Map<string, PlanStop>();
  for (const s of shown) if (!byPlace.has(s.place.id)) byPlace.set(s.place.id, s);
  const stopPois: ScenePoi[] = [...byPlace.values()].map((s) => ({
    id: `plan:${s.number}:${s.place.id}`,
    kind: 'place',
    placeId: s.place.id,
    title: { es: s.place.nameEs, en: s.place.name },
    lat: s.place.lat,
    lng: s.place.lng,
    color: PLAN_STOP_COLOR,
    tier: 1,
    category: s.place.category,
    stopNumber: s.number,
  }));
  const rest = pois
    .filter((p) => !(p.kind === 'place' && p.placeId && byPlace.has(p.placeId)))
    .map((p) => ({ ...p, dimmed: true, color: PLAN_DIM_COLOR, ...(p.tier && !p.pointKind ? { tier: 3 as const } : {}) }));
  return [...stopPois, ...rest];
}

/** Cámara que encuadra las paradas en la ciudad; null si ninguna está dentro. */
export function planCamera(stops: PlanStop[], base: SceneCamera): SceneCamera | null {
  const inside = stops.filter((s) => s.inCity);
  if (!inside.length) return null;
  const lats = inside.map((s) => s.place.lat);
  const lngs = inside.map((s) => s.place.lng);
  const lat = (Math.min(...lats) + Math.max(...lats)) / 2;
  const lng = (Math.min(...lngs) + Math.max(...lngs)) / 2;
  const spanM = Math.max(
    (Math.max(...lats) - Math.min(...lats)) * 111320,
    (Math.max(...lngs) - Math.min(...lngs)) * 111320 * Math.cos((lat * Math.PI) / 180),
  );
  // PROTO: factores a ojo para que la ruta quepa con margen en celular.
  const range = Math.min(3000, Math.max(900, spanM * 2.8));
  // La hoja del plan tapa la parte de abajo: el centro se corre hacia la cámara para que la ruta suba.
  const back = (((base.heading + 180) % 360) * Math.PI) / 180;
  const shiftM = range * 0.1;
  return {
    ...base,
    lat: lat + (Math.cos(back) * shiftM) / 111320,
    lng: lng + (Math.sin(back) * shiftM) / (111320 * Math.cos((lat * Math.PI) / 180)),
    range,
    tilt: 50,
  };
}
