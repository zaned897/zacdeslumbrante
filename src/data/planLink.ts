/**
 * Liga para compartir el paseo (#169), sin cuenta ni backend: el plan viaja en `/?plan=…#3d`.
 *
 * Formato v1, legible y URL-safe (solo `a-z 0-9 - . ~`), campos separados por `.`:
 *   1.pcatedral-zacatecas~cerro-de-la-bufa.m60.b2.wa-pie.h.imuseos~arte
 *   ^ versión  ^ paradas en orden (p)         ^ minutos ^ $$ ^ movilidad ^ hambre ^ intereses
 * Solo los `placeId` y los parámetros del paseo: nunca la ubicación de inicio ni nada personal.
 * Sin imports de valores, para probarlo con `node scripts/test-plan-link.mjs`.
 */

export type PlanBudget = '$' | '$$' | '$$$';
export type PlanMobility = 'a-pie' | 'carriola' | 'silla-de-ruedas';

/** Los parámetros de `POST /api/py/agent/plan` que se pueden compartir (sin `start`, `at` ni `avoid`). */
export interface PlanParams {
  minutes?: number;
  interests?: string[];
  budget?: PlanBudget;
  mobility?: PlanMobility;
  hungry?: boolean;
}

export interface SharedPlan {
  /** En orden de visita. */
  placeIds: string[];
  params: PlanParams;
}

export const PLAN_LINK_VERSION = 1;
export const PLAN_LINK_MAX_LENGTH = 1500;
/** Parámetro de la URL que lleva el plan. */
export const PLAN_LINK_PARAM = 'plan';

const SLUG = /^[a-z0-9-]{1,80}$/;
const MOBILITY: PlanMobility[] = ['a-pie', 'carriola', 'silla-de-ruedas'];
const MAX_STOPS = 30;
const MAX_INTERESTS = 12;

const cleanParams = (p: PlanParams): PlanParams => {
  const out: PlanParams = {};
  if (Number.isInteger(p.minutes) && p.minutes! >= 15 && p.minutes! <= 480) out.minutes = p.minutes;
  // PROTO: aquí solo se valida la forma; el vocabulario (PLAN_INTERESTS) lo revisa el agente.
  const interests = [...new Set((p.interests ?? []).filter((i) => SLUG.test(i)))].slice(0, MAX_INTERESTS);
  if (interests.length) out.interests = interests;
  if (p.budget === '$' || p.budget === '$$' || p.budget === '$$$') out.budget = p.budget;
  if (p.mobility && MOBILITY.includes(p.mobility)) out.mobility = p.mobility;
  if (p.hungry === true) out.hungry = true;
  return out;
};

/** El plan como texto para `?plan=`. Si no cabe en 1,500 caracteres, se quitan paradas del final. */
export function encodePlan(plan: SharedPlan): string {
  const params = cleanParams(plan.params);
  const tail: string[] = [];
  if (params.minutes) tail.push(`m${params.minutes}`);
  if (params.budget) tail.push(`b${params.budget.length}`);
  if (params.mobility) tail.push(`w${params.mobility}`);
  if (params.hungry) tail.push('h');
  if (params.interests) tail.push(`i${params.interests.join('~')}`);
  const ids = plan.placeIds.filter((id) => SLUG.test(id)).slice(0, MAX_STOPS);
  const build = (n: number) => [String(PLAN_LINK_VERSION), `p${ids.slice(0, n).join('~')}`, ...tail].join('.');
  let n = ids.length;
  while (n > 0 && build(n).length > PLAN_LINK_MAX_LENGTH) n--;
  return build(n);
}

/**
 * Lee el texto de `?plan=`. Ignora los ids que ya no existen y los parámetros que no pasan;
 * devuelve null si la versión no se conoce, si el texto está roto o si no queda ninguna parada.
 */
export function decodePlan(text: string | null | undefined, knownPlaceIds: Iterable<string>): SharedPlan | null {
  if (!text || text.length > PLAN_LINK_MAX_LENGTH) return null;
  const [version, ...fields] = text.trim().split('.');
  if (version !== String(PLAN_LINK_VERSION)) return null;
  const known = new Set(knownPlaceIds);
  let placeIds: string[] = [];
  const params: PlanParams = {};
  for (const field of fields) {
    const key = field[0];
    const value = field.slice(1);
    if (key === 'p') placeIds = value.split('~').filter((id) => known.has(id)).slice(0, MAX_STOPS);
    else if (key === 'm' && /^\d{1,3}$/.test(value)) params.minutes = Number(value);
    else if (key === 'b' && /^[123]$/.test(value)) params.budget = '$'.repeat(Number(value)) as PlanBudget;
    else if (key === 'w') params.mobility = value as PlanMobility;
    else if (key === 'h' && value === '') params.hungry = true;
    else if (key === 'i') params.interests = value.split('~');
    // Campos desconocidos: se ignoran, para que una v1 con extras siga abriendo.
  }
  if (!placeIds.length) return null;
  return { placeIds, params: cleanParams(params) };
}

/** Liga completa que abre el plan en la ciudad 3D. */
export function planUrl(origin: string, plan: SharedPlan): string {
  return `${origin}/?${PLAN_LINK_PARAM}=${encodePlan(plan)}#3d`;
}
