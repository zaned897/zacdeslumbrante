/**
 * Cliente de `POST /api/py/agent/plan` (#165; contrato en docs/API.md) para la hoja «Arma tu paseo»
 * (#167). Tipos locales, como los de BadgesScreen. Todo lo que se muestra sale de la API: si no
 * contesta, no hay plan (nunca uno armado en el front).
 * Sin imports de valores, para probarlo con `bun run test` (agentPlan.test.ts).
 */
import type { Localized } from '../types/scene3d';
import type { PlanBudget, PlanMobility, PlanParams } from './planLink';

export interface AgentPlanRequest {
  start: { lat: number; lng: number };
  /** 15–480. */
  minutes: number;
  budget?: PlanBudget;
  interests?: string[];
  mobility?: PlanMobility;
  hungry?: boolean;
  /** ISO 8601; sin él, la hora del servidor. */
  at?: string;
  /** Paradas que no se quieren («dame otra opción»). */
  avoid?: string[];
}

export interface AgentPlanStop {
  placeId: string;
  kind: 'vendor' | 'place';
  name: Localized;
  lat: number;
  lng: number;
  reason: Localized;
  /** Hora de llegada en Zacatecas, ISO 8601 con zona. */
  arriveAt: string;
  stayMin: number;
  walkMin: number;
  /** null si no hay dato de espera. */
  waitMin: number | null;
  signal?: 'pattern' | 'live' | null;
  source: string;
}

export interface AgentPlan {
  _mock?: boolean;
  at: string;
  stops: AgentPlanStop[];
  totalMin: number;
  notes: Localized[];
  /** Por qué no hay paradas (#428): solo había datos de prueba o ninguno, o lo verificado no cabe. */
  emptyReason?: 'sin-verificados' | 'no-caben' | null;
}

export const PLAN_URL = '/api/py/agent/plan';
export const PLAN_TIMEOUT_MS = 8000;
/** De dónde sale el paseo si no hay posición del jugador: la posición exacta nunca se guarda ni se comparte. */
export const PLAZA_DE_ARMAS = { lat: 22.77617, lng: -102.5721 };
/** Chips de tiempo: 30 min, 1 h, 2 h y medio día. */
export const PLAN_TIMES = [30, 60, 120, 240] as const;
export const DEFAULT_MINUTES = 60;
/** Intereses que ofrece la hoja; todos están en el vocabulario del agente (PLAN_INTERESTS, src/server/planHints.ts). */
export const PLAN_SHEET_INTERESTS = ['historia', 'museos', 'arte', 'arquitectura', 'vista', 'tradicional', 'artesania', 'para-ninos'] as const;
export const PLAN_BUDGETS: PlanBudget[] = ['$', '$$', '$$$'];
export const PLAN_MOBILITIES: PlanMobility[] = ['a-pie', 'carriola', 'silla-de-ruedas'];
/** Id del paseo de la mascota que empieza «Empezar»: uno a la vez, como los recorridos. */
export const AGENT_WALK_ID = 'tu-paseo';

const isLocalized = (v: unknown): v is Localized =>
  !!v && typeof (v as Localized).es === 'string' && typeof (v as Localized).en === 'string';

function isStop(v: unknown): v is AgentPlanStop {
  const s = v as AgentPlanStop;
  return (
    !!s &&
    typeof s.placeId === 'string' &&
    (s.kind === 'vendor' || s.kind === 'place') &&
    isLocalized(s.name) &&
    isLocalized(s.reason) &&
    Number.isFinite(s.lat) &&
    Number.isFinite(s.lng) &&
    typeof s.arriveAt === 'string' &&
    Number.isFinite(s.stayMin) &&
    Number.isFinite(s.walkMin)
  );
}

/** La respuesta tal cual, si tiene la forma del contrato; si no, null. */
export function parsePlan(body: unknown): AgentPlan | null {
  const p = body as AgentPlan;
  if (!p || !Array.isArray(p.stops) || !p.stops.every(isStop) || !Array.isArray(p.notes) || !p.notes.every(isLocalized)) return null;
  return { ...p, stops: p.stops.map((s) => ({ ...s, waitMin: Number.isFinite(s.waitMin) ? s.waitMin : null })) };
}

/**
 * El cuerpo de la petición con los parámetros de la hoja; sin claves vacías. `at`: la hora del plan;
 * «Otra opción» manda la del plan que ya se ve, para que las demás paradas conserven sus horas.
 */
export function planRequest(params: PlanParams, start: { lat: number; lng: number }, at: Date | string, avoid: string[] = []): AgentPlanRequest {
  return {
    start,
    minutes: params.minutes ?? DEFAULT_MINUTES,
    ...(params.budget ? { budget: params.budget } : {}),
    ...(params.interests?.length ? { interests: params.interests } : {}),
    ...(params.mobility ? { mobility: params.mobility } : {}),
    ...(params.hungry ? { hungry: true } : {}),
    at: typeof at === 'string' ? at : at.toISOString(),
    ...(avoid.length ? { avoid } : {}),
  };
}

/** Pide el plan; null si la API no contesta en 8 s, responde con error o algo que no es un plan. */
export async function fetchPlan(request: AgentPlanRequest, signal?: AbortSignal, fetcher: typeof fetch = fetch): Promise<AgentPlan | null> {
  const timeout = AbortSignal.timeout(PLAN_TIMEOUT_MS);
  try {
    const res = await fetcher(PLAN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!res.ok) return null;
    return parsePlan(await res.json());
  } catch {
    return null;
  }
}

/** Cuántos intentos hace «Otra opción» para conservar las demás paradas. */
export const ANOTHER_OPTION_TRIES = 4;

export interface AnotherOption {
  plan: AgentPlan;
  /** Paradas de antes que ya no están (si no cupieron todas con el cambio). */
  dropped: AgentPlanStop[];
}

/**
 * «Otra opción» para la parada `index`: el plan se vuelve a pedir con ella en `avoid`. El agente
 * arma todo de nuevo y a veces cambia otras paradas (el nuevo lugar queda en otro camino o choca
 * con otro puesto del mismo tipo); entonces también se evita lo nuevo que no sirvió y se pide otra
 * vez, hasta `ANOTHER_OPTION_TRIES` veces. Gana el plan que conserva más paradas de antes (a igual
 * número, el primero). null si la API no contesta.
 */
export async function anotherOption(
  plan: AgentPlan,
  index: number,
  ask: (avoid: string[]) => Promise<AgentPlan | null>,
  rejected: string[] = [],
): Promise<AnotherOption | null> {
  const target = plan.stops[index];
  if (!target) return null;
  const others = plan.stops.filter((_, i) => i !== index);
  const keptIds = new Set(others.map((s) => s.placeId));
  let avoid = [...new Set([...rejected, target.placeId])];
  let best: { plan: AgentPlan; kept: number } | null = null;
  for (let attempt = 0; attempt < ANOTHER_OPTION_TRIES; attempt++) {
    const next = await ask(avoid);
    if (!next) return best ? { plan: best.plan, dropped: others.filter((s) => !best!.plan.stops.some((n) => n.placeId === s.placeId)) } : null;
    const ids = new Set(next.stops.map((s) => s.placeId));
    const kept = others.filter((s) => ids.has(s.placeId)).length;
    if (!best || kept > best.kept) best = { plan: next, kept };
    if (kept === others.length) break;
    const fresh = next.stops.map((s) => s.placeId).filter((id) => !keptIds.has(id) && !avoid.includes(id));
    if (!fresh.length) break;
    avoid = [...avoid, ...fresh];
  }
  const chosen = best!.plan;
  return { plan: chosen, dropped: others.filter((s) => !chosen.stops.some((n) => n.placeId === s.placeId)) };
}
