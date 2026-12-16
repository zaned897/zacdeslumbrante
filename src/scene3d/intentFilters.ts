/**
 * Filtros por intención de la ciudad 3D (#296, Propuesta N): «qué hago ahora». Un filtro deja solo
 * sus lugares, los encuadra y atenúa lo demás, como el plan en el mapa (#168). Sin DOM, para probarlo
 * en CI (`intentFilters.test.ts`).
 */
import type { PlaceCategory } from '../types';
import type { SceneCamera, ScenePoi } from '../types/scene3d';
import { PLAN_DIM_COLOR, inCity3d, planCamera } from './mapPlan';

export type IntentFilterId = 'comer' | 'museos' | 'miradores' | 'templos' | 'hoy';

/** En el orden de la fila. «Hoy» va al final y solo sale si la API mandó los eventos del día. */
export const INTENT_FILTERS: IntentFilterId[] = ['comer', 'museos', 'miradores', 'templos', 'hoy'];

/**
 * Qué deja cada filtro: categorías del catálogo (#294) y lugares conocidos cuya categoría es
 * «monumento» pero que son lo que se busca: la Catedral es templo y La Bufa, el mirador de la ciudad.
 */
const RULES: Record<Exclude<IntentFilterId, 'hoy'>, { categories: PlaceCategory[]; placeIds?: string[] }> = {
  comer: { categories: ['gastronomy', 'market'] },
  museos: { categories: ['museum'] },
  miradores: { categories: ['viewpoint'], placeIds: ['cerro-de-la-bufa'] },
  templos: { categories: ['temple'], placeIds: ['catedral-zacatecas'] },
};

/**
 * Solo cuentan lugares y puestos: un reto o una recomendación sobre el mismo lugar no es el lugar.
 * `todayPlaceIds`: dónde son los eventos de hoy (filtro «Hoy»).
 */
export function matchesIntent(poi: ScenePoi, filter: IntentFilterId, todayPlaceIds: readonly string[] = []): boolean {
  if (poi.kind !== 'place' && poi.kind !== 'vendor') return false;
  if (filter === 'hoy') return poi.kind === 'place' && !!poi.placeId && todayPlaceIds.includes(poi.placeId);
  const rule = RULES[filter];
  return (!!poi.category && rule.categories.includes(poi.category)) || (!!poi.placeId && !!rule.placeIds?.includes(poi.placeId));
}

/**
 * Los puntos con el filtro encima. Los que quedan van primero (ganan al agruparse) y como
 * imprescindibles: así se ven y llevan nombre desde el encuadre (un puesto chico no saldría de lejos).
 * Los demás con nivel se atenúan y pasan a punto chico, como en el plan; los que no tienen nivel
 * (pines 3D) se quitan.
 */
export function applyIntentFilter(
  pois: ScenePoi[],
  filter: IntentFilterId,
  todayPlaceIds: readonly string[] = [],
): { pois: ScenePoi[]; matches: ScenePoi[] } {
  const matches = pois.filter((p) => matchesIntent(p, filter, todayPlaceIds));
  const kept = new Set(matches);
  const rest = pois
    .filter((p) => !kept.has(p) && (p.tier || p.pointKind))
    .map((p) => ({ ...p, dimmed: true, color: PLAN_DIM_COLOR, ...(p.tier && !p.pointKind ? { tier: 3 as const } : {}) }));
  // Suben a imprescindibles, también los puestos (#312): así se ven desde la distancia del encuadre.
  const shown = matches.map((p) => ({ ...p, tier: 1 as const, pointKind: undefined }));
  return { pois: [...shown, ...rest], matches };
}

/** Cámara que encuadra los lugares que quedan (la misma cuenta que el plan en el mapa); null si ninguno está en la ciudad. */
export function intentCamera(matches: ScenePoi[], base: SceneCamera): SceneCamera | null {
  return planCamera(
    matches.map((p, i) => ({ number: i + 1, place: { id: p.id, name: p.title.en, nameEs: p.title.es, lat: p.lat, lng: p.lng }, inCity: inCity3d(p) })),
    base,
  );
}
