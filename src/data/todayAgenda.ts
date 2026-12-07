/**
 * «Hoy en Zacatecas» (#163, propuesta M): los eventos publicados de hoy y del fin de semana, con su
 * fuente. Sin DOM, para probarlo en CI (`todayAgenda.test.ts`).
 *
 * Por decisión del dueño (6 dic, experimento de la opción 1) se pide cada día dos veces: la capital y
 * todo el estado (`GET /api/py/events`) y Guadalupe (`?town=guadalupe`), que está pegada a la capital
 * y la API no la trae sin `town`. Se juntan y se quitan los repetidos por `id`. Si una llamada falla,
 * se muestra lo que sí llegó; si fallan todas, no hay agenda (null) y el chip «Hoy» no sale.
 */
import type { BackendEvent } from './seasons';

/** El evento que «Agregar al paseo» pide a «Arma tu paseo» (#163 → #167). */
export interface PlanWanted {
  placeId: string;
  name: { es: string; en: string };
  townId: string | null;
}

/** Pueblos que se piden además de la capital: null = sin `town`. */
export const AGENDA_TOWNS: readonly (string | null)[] = [null, 'guadalupe'];
export const AGENDA_TIMEOUT_MS = 3000;

/** Un evento de la agenda y los días pedidos en que cae (AAAA-MM-DD, en orden). */
export interface AgendaItem {
  event: BackendEvent;
  days: string[];
  today: boolean;
}

export interface Agenda {
  /** Hoy, el sábado y el domingo que siguen (sin repetir; el domingo es solo hoy). */
  days: string[];
  /** Los que caen hoy, aunque sigan el fin de semana. */
  today: AgendaItem[];
  /** Los que solo caen en el fin de semana. */
  weekend: AgendaItem[];
}

const pad = (n: number) => String(n).padStart(2, '0');
/** Fecha local AAAA-MM-DD, como `dayKey` de seasons.ts. */
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Hoy y los días del fin de semana que siguen: lunes a viernes, hoy + sábado + domingo. */
export function agendaDays(now: Date): string[] {
  const days = [dayKey(now)];
  const dow = now.getDay(); // 0 domingo … 6 sábado
  if (dow === 0) return days;
  const add = (n: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n);
  const toSaturday = (6 - dow + 7) % 7;
  for (const n of [toSaturday, toSaturday + 1]) {
    const key = dayKey(add(n));
    if (!days.includes(key)) days.push(key);
  }
  return days;
}

/** Ruta de `GET /api/py/events` para un día y un pueblo. */
export const agendaUrl = (day: string, town: string | null) =>
  `/api/py/events?date=${day}${town ? `&town=${encodeURIComponent(town)}` : ''}`;

/** Lo que cuenta como evento mostrable: publicado y con fuente (nunca uno sin fuente, #163). */
export function showable(e: BackendEvent): boolean {
  return (e.status ?? 'published') === 'published' && typeof e.sourceUrl === 'string' && /^https?:\/\//.test(e.sourceUrl);
}

/**
 * Junta las respuestas: `responses[i]` son los eventos de `requests[i]` o null si esa llamada falló.
 * Devuelve null si fallaron todas. Las temporadas base (`kind: season`) no son eventos de la agenda.
 */
export function buildAgenda(
  days: string[],
  requests: { day: string; town: string | null }[],
  responses: (BackendEvent[] | null)[],
): Agenda | null {
  if (!responses.some((r) => r !== null)) return null;
  const byId = new Map<string, AgendaItem>();
  responses.forEach((events, i) => {
    for (const e of events ?? []) {
      if (e.kind === 'season' || !showable(e)) continue;
      const item = byId.get(e.id) ?? { event: e, days: [], today: false };
      const day = requests[i].day;
      if (!item.days.includes(day)) item.days.push(day);
      byId.set(e.id, item);
    }
  });
  const items = [...byId.values()].map((it) => {
    const sorted = days.filter((d) => it.days.includes(d));
    return { ...it, days: sorted, today: sorted[0] === days[0] };
  });
  return { days, today: items.filter((i) => i.today), weekend: items.filter((i) => !i.today) };
}

/** Cuántos eventos tiene la agenda (el número del chip). */
export const agendaCount = (a: Agenda | null) => (a ? a.today.length + a.weekend.length : 0);

/** Pide la agenda: una llamada por día y pueblo, en paralelo, cada una con su tiempo límite. */
export async function loadAgenda(now: Date = new Date(), fetchImpl: typeof fetch = fetch): Promise<Agenda | null> {
  const days = agendaDays(now);
  const requests = days.flatMap((day) => AGENDA_TOWNS.map((town) => ({ day, town })));
  const responses = await Promise.all(
    requests.map(async ({ day, town }) => {
      try {
        const res = await fetchImpl(agendaUrl(day, town), { signal: AbortSignal.timeout(AGENDA_TIMEOUT_MS) });
        if (!res.ok) return null;
        const body: unknown = await res.json();
        const events = (body as { events?: unknown }).events;
        return Array.isArray(events) ? (events as BackendEvent[]) : null;
      } catch {
        return null;
      }
    }),
  );
  return buildAgenda(days, requests, responses);
}

/** Nombre del pueblo de un evento. PROTO: solo se piden la capital y Guadalupe; el resto, con el id. */
export function townLabel(townId: string | null | undefined): string {
  if (!townId) return 'Zacatecas';
  const known: Record<string, string> = { guadalupe: 'Guadalupe' };
  return known[townId] ?? townId.replace(/-/g, ' ').replace(/^\p{L}/u, (c) => c.toUpperCase());
}
