/**
 * Sellar una parada al llegar (#448): pregunta a `POST /api/py/visits/check` si la ubicación (o un
 * código opcional del lugar) alcanza, y solo entonces anota la visita en el dispositivo
 * (`recordPlaceVisit`, src/pet/visits.ts). Sin DOM, para probarlo en CI (`visitCheck.test.ts`).
 */
export interface VisitCheckInput {
  placeId: string;
  lat?: number;
  lng?: number;
  /** `coords.accuracy` del navegador, en metros. */
  accuracyM?: number;
  code?: string;
}

export interface VisitCheckResult {
  placeId: string;
  sealed: boolean;
  method: 'ubicacion' | 'codigo' | null;
  radiusM: number;
  distanceM: number | null;
  /** Dentro del radio con GPS impreciso: preguntar «¿Estás en …?» antes de sellar. */
  confirm: boolean;
  code: 'correcto' | 'incorrecto' | null;
  _mock?: boolean;
}

export const VISIT_CHECK_URL = '/api/py/visits/check';
export const VISIT_CHECK_TIMEOUT_MS = 5000;

/** null si la API no responde o rechaza la petición: la app sigue con su flujo de siempre. */
export async function checkVisit(input: VisitCheckInput, fetchImpl: typeof fetch = fetch): Promise<VisitCheckResult | null> {
  try {
    const res = await fetchImpl(VISIT_CHECK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(VISIT_CHECK_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    return (await res.json()) as VisitCheckResult;
  } catch {
    return null;
  }
}

/** Verifica y, si se sella, anota la visita. Devuelve el resultado para que la pantalla lo diga. */
export async function sealStop(
  input: VisitCheckInput,
  record: (placeId: string) => void,
  fetchImpl: typeof fetch = fetch,
): Promise<VisitCheckResult | null> {
  const result = await checkVisit(input, fetchImpl);
  if (result?.sealed) record(result.placeId);
  return result;
}
