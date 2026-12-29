// Rutas de PlataBús (#474, propuesta W): lista del planeador oficial de Seduvot. Solo nombres, claves y
// sentidos, tal como los publica. Los trazos y paradas NO van aquí: el planeador no publica licencia ni
// datos descargables, y no se copian de él ni de platabus.live hasta tener el archivo o el permiso de Seduvot.

export const PLATABUS_ROUTES_SOURCE = {
  title: 'Seduvot, planeador de viajes PlataBús, versión 3 (red P9)',
  url: 'https://seduvot.zacatecas.gob.mx/SIT/Platabus_V3.html',
  /** Fecha de la red que dice el planeador (AAAA-MM-DD). */
  published: '2026-12-17',
  readOn: '2026-12-29',
} as const;

export type PlatabusRouteKind = 'troncal' | 'alimentadora';

export interface PlatabusRoute {
  /** Clave de Seduvot: TR1, AL01… */
  code: string;
  /** Nombre como lo escribe el planeador. */
  name: string;
  kind: PlatabusRouteKind;
  /** Sentidos que publica el planeador (S1, S2). */
  senses: readonly ('S1' | 'S2')[];
}

const S12 = ['S1', 'S2'] as const;

export const PLATABUS_ROUTES: readonly PlatabusRoute[] = [
  { code: 'TR1', name: 'Troncal-Zacatecas-Guadalupe', kind: 'troncal', senses: S12 },
  { code: 'TR2', name: 'Troncal-Guadalupe-Cieneguillas', kind: 'troncal', senses: ['S1'] },
  { code: 'AL01', name: 'UAZ Picones Centro', kind: 'alimentadora', senses: S12 },
  { code: 'AL02', name: 'La Comarca-Las huerta-El Orito', kind: 'alimentadora', senses: S12 },
  { code: 'AL03', name: 'Ciudad administrativa', kind: 'alimentadora', senses: ['S1'] },
  { code: 'AL04', name: 'Universidad-Centro', kind: 'alimentadora', senses: S12 },
  { code: 'AL05', name: 'Villas del Padre-Centro', kind: 'alimentadora', senses: S12 },
  { code: 'AL06', name: 'Bracho-Centro', kind: 'alimentadora', senses: S12 },
  { code: 'AL07', name: 'Colinas del Padre-Centro-Depósito', kind: 'alimentadora', senses: S12 },
  { code: 'AL08', name: 'Pedro Coronel-Campus II', kind: 'alimentadora', senses: S12 },
  { code: 'AL09', name: 'El Mezquital-Conventos', kind: 'alimentadora', senses: S12 },
  { code: 'AL10', name: 'Jardines de Sauceda-Centro Gpe.', kind: 'alimentadora', senses: S12 },
  { code: 'AL11', name: 'Villas de Guadalupe-San Ramón', kind: 'alimentadora', senses: S12 },
  { code: 'AL12', name: 'San Agustín-Tierra y Libertad', kind: 'alimentadora', senses: S12 },
  { code: 'AL13', name: 'San Agustín-Terminal Guadalupe', kind: 'alimentadora', senses: S12 },
  { code: 'AL14', name: 'Lazaro cardenas-Alma obrera-Feria', kind: 'alimentadora', senses: S12 },
  { code: 'AL15', name: 'San Gabriel-Las Quintas', kind: 'alimentadora', senses: S12 },
  { code: 'AL16', name: 'Villas de Bugambilias-Centro Gpe.', kind: 'alimentadora', senses: S12 },
  { code: 'AL17', name: 'San Francisco de Herrera', kind: 'alimentadora', senses: ['S1'] },
  { code: 'AL18', name: 'Arroyo de las sirenas', kind: 'alimentadora', senses: S12 },
  { code: 'AL19', name: 'San Fernando', kind: 'alimentadora', senses: ['S2'] },
  { code: 'AL20', name: 'Paseos del valle', kind: 'alimentadora', senses: ['S1'] },
  { code: 'AL21', name: 'Alberca Olimpica', kind: 'alimentadora', senses: S12 },
  { code: 'AL22', name: 'Volantín', kind: 'alimentadora', senses: S12 },
  { code: 'AL23', name: 'CTM-Nueva Celaya', kind: 'alimentadora', senses: S12 },
  { code: 'AL24', name: 'Circuito Huerta vieja', kind: 'alimentadora', senses: S12 },
  { code: 'AL25', name: 'Osiris Guadalupe centro', kind: 'alimentadora', senses: S12 },
];

export interface LatLng {
  lat: number;
  lng: number;
}

/**
 * Trazos por clave y sentido. Vacío a propósito hasta tener el archivo o el permiso de Seduvot (#474).
 * PROTO: cuando lleguen, se dibujan con `engine.setRoute` desde la hoja de rutas.
 */
export const PLATABUS_ROUTE_PATHS: Readonly<Record<string, Partial<Record<'S1' | 'S2', readonly LatLng[]>>>> = {};

export function routeHasPath(code: string): boolean {
  const p = PLATABUS_ROUTE_PATHS[code];
  return !!p && Object.values(p).some((pts) => (pts?.length ?? 0) >= 2);
}

/** Filtra por clave o por nombre, sin acentos ni mayúsculas. */
export function searchRoutes(query: string, routes: readonly PlatabusRoute[] = PLATABUS_ROUTES): PlatabusRoute[] {
  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '');
  const q = norm(query.trim());
  if (!q) return [...routes];
  return routes.filter((r) => norm(`${r.code} ${r.name}`).includes(q));
}
