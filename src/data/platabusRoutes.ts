// Rutas de PlataBús (#474, propuesta W): lista del planeador oficial de Seduvot (nombres, claves y
// sentidos, tal como los publica). El planeador no publica licencia ni datos descargables, así que sus
// trazos y paradas no se copian, ni los de platabus.live. Los trazos que sí hay son APROXIMADOS: se
// infieren de notas de prensa sobre calles de OpenStreetMap (scripts/gen-platabus-trazos.py).

import { PLATABUS_TRAZOS } from './platabusTrazos';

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

export interface TrazoSource {
  title: string;
  url: string;
  published: string;
}

/** Trazo aproximado de una ruta: inferido, nunca copiado del mapa de Seduvot ni de platabus.live. */
export interface PlatabusTrazo {
  code: string;
  /** «media»: la prensa nombra las vialidades; los extremos son aproximados. */
  confidence: 'alta' | 'media' | 'baja';
  lengthM: number;
  notes: { es: string; en: string };
  sources: readonly TrazoSource[];
  /** Un solo recorrido: las notas no distinguen los dos sentidos. */
  points: readonly LatLng[];
}

/** Calles de donde sale la línea y cuándo se generó (atribución ODbL). */
export const PLATABUS_TRAZOS_META = {
  generated: PLATABUS_TRAZOS.generated,
  method: PLATABUS_TRAZOS.method,
  roadsSource: PLATABUS_TRAZOS.roadsSource,
  roadsLicense: PLATABUS_TRAZOS.roadsLicense,
} as const;

const TRAZOS: Readonly<Record<string, PlatabusTrazo>> = Object.fromEntries(
  Object.entries(PLATABUS_TRAZOS.routes).map(([code, r]) => [
    code,
    {
      code,
      confidence: r.confidence,
      lengthM: r.lengthM,
      notes: r.notes,
      sources: r.sources,
      points: r.p.map(([lng, lat]) => ({ lat, lng })),
    },
  ]),
);

/** Trazo aproximado de la ruta, o null si falta («Trazo pendiente»). */
export function routeTrazo(code: string): PlatabusTrazo | null {
  return TRAZOS[code] ?? null;
}

export function routeHasPath(code: string): boolean {
  return (routeTrazo(code)?.points.length ?? 0) >= 2;
}

/** Zona que dibuja la maqueta (el relieve del Centro). Fuera de ella no hay suelo donde apoyar la línea. */
export const MAQUETA_BBOX = { lngMin: -102.596, latMin: 22.756, lngMax: -102.548, latMax: 22.794 } as const;

/**
 * Tramos del trazo que caen dentro de la maqueta, cortados en el borde. Devuelve el tramo más largo:
 * la maqueta dibuja una sola línea a la vez.
 */
export function clipToMaqueta(
  points: readonly LatLng[],
  box: { lngMin: number; latMin: number; lngMax: number; latMax: number } = MAQUETA_BBOX,
): LatLng[] {
  const inside = (p: LatLng) => p.lng >= box.lngMin && p.lng <= box.lngMax && p.lat >= box.latMin && p.lat <= box.latMax;
  // Punto del segmento a→b sobre el borde (Liang–Barsky de un solo corte, desde el punto de dentro).
  const edge = (a: LatLng, b: LatLng): LatLng => {
    let t = 1;
    const dx = b.lng - a.lng;
    const dy = b.lat - a.lat;
    if (dx > 0) t = Math.min(t, (box.lngMax - a.lng) / dx);
    if (dx < 0) t = Math.min(t, (box.lngMin - a.lng) / dx);
    if (dy > 0) t = Math.min(t, (box.latMax - a.lat) / dy);
    if (dy < 0) t = Math.min(t, (box.latMin - a.lat) / dy);
    return { lat: a.lat + dy * t, lng: a.lng + dx * t };
  };
  const runs: LatLng[][] = [];
  let run: LatLng[] = [];
  points.forEach((p, i) => {
    const prev = points[i - 1];
    if (inside(p)) {
      if (!run.length && prev) run.push(edge(p, prev));
      run.push(p);
    } else if (run.length) {
      run.push(edge(points[i - 1], p));
      runs.push(run);
      run = [];
    }
  });
  if (run.length) runs.push(run);
  const len = (r: LatLng[]) => r.reduce((s, p, i) => (i ? s + Math.hypot(p.lat - r[i - 1].lat, p.lng - r[i - 1].lng) : 0), 0);
  return runs.filter((r) => r.length >= 2).sort((a, b) => len(b) - len(a))[0] ?? [];
}

/** Filtra por clave o por nombre, sin acentos ni mayúsculas. */
export function searchRoutes(query: string, routes: readonly PlatabusRoute[] = PLATABUS_ROUTES): PlatabusRoute[] {
  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '');
  const q = norm(query.trim());
  if (!q) return [...routes];
  return routes.filter((r) => norm(`${r.code} ${r.name}`).includes(q));
}
