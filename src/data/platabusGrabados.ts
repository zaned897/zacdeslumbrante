// Generado por scripts/gpx-a-trazo.py (#474). No editar a mano.
// Recorridos de PlataBús grabados en campo con GPS: tienen prioridad sobre los aproximados y esquemáticos.

export interface GrabadoStop {
  name: string;
  lat: number;
  lng: number;
}

export interface GrabadoSense {
  /** [lng, lat] cada ~25 m. */
  p: readonly (readonly [number, number])[];
  stops: readonly GrabadoStop[];
  /** Fecha de la grabación (AAAA-MM-DD). */
  recordedOn: string;
}

export const PLATABUS_GRABADOS: Readonly<Record<string, Partial<Record<'S1' | 'S2', GrabadoSense>>>> =
// GRABADOS:INICIO
{}
// GRABADOS:FIN
;
