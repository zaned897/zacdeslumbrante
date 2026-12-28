import type { Localized } from '../types/scene3d';

/**
 * Paquetes de temporada en el front (#212). El formato es el de #211: `docs/TEMPORADAS.md` y
 * `services/api/app/fixtures/temporadas/schema.json`. Aquí solo va lo que la ciudad 3D usa: fechas,
 * paleta y piezas. `src/data/seasons.ts` sigue siendo la fuente del chip y de los efectos.
 *
 * De dónde sale el paquete: `GET /api/py/season-packages/active`. Si la API no contesta a tiempo o
 * no tiene la ruta (la preview de cada PR usa la API de producción), se lee la copia local de
 * `public/data/temporadas/`; una prueba de Python comprueba que la copia es idéntica a la de la API.
 */

/** Zacatecas no cambia de horario desde 2022: UTC-6 todo el año (igual que `ZACATECAS` en Python). */
const ZACATECAS_OFFSET = '-06:00';
const DAY_MS = 86_400_000;

/** Paquetes con copia local en `public/data/temporadas/` (respaldo sin API). */
export const LOCAL_PACKAGE_IDS = ['navidad-2026'] as const;

export interface PackageAnchor {
  placeId?: string;
  point?: { lat: number; lng: number };
}

interface PieceCommon {
  id: string;
  name: Localized;
  verified: boolean;
  pending?: string | null;
  _mock?: boolean;
}

/** Callejones por tipo de vía de OSM, cerca de un ancla (pedido del dueño, 28 dic). */
export interface PackageAlleys {
  near: PackageAnchor;
  radiusM: number;
  roadClasses: string[];
}

export type PackagePiece =
  | (PieceCommon & { type: 'tunel'; street: string; toward?: PackageAnchor | null })
  | (PieceCommon & { type: 'arco'; model: string; at?: PackageAnchor | null; alleys?: PackageAlleys | null })
  | (PieceCommon & { type: 'modelo'; model: string; at: PackageAnchor; heightM?: number | null })
  | (PieceCommon & { type: 'zona'; at: PackageAnchor; models: string[]; skyBeams?: boolean })
  | (PieceCommon & { type: 'cascada'; streets: string[]; alleys?: PackageAlleys | null })
  | (PieceCommon & { type: 'fachada'; building: PackageAnchor; model?: string | null });

export interface PackagePalette {
  background: string;
  wine: string;
  gold: string;
  light: string;
  paper: string;
}

export interface SeasonPackage {
  id: string;
  seasonId: string;
  year: number;
  name: Localized;
  /** AAAA-MM-DD, inclusivos, en hora de Zacatecas. */
  starts: string;
  ends: string;
  priority: number;
  accent: string;
  style?: { id: string; palette: PackagePalette } | null;
  sky?: { forceNight?: boolean };
  /** Efectos del catálogo (`docs/TEMPORADAS.md`); el front de #212 solo dibuja `nieve`. */
  effects?: Array<{ type: string; params?: Record<string, string | number | boolean> }>;
  pieces: PackagePiece[];
  _mock?: boolean;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Revisión mínima de lo que llega por red; la validación completa la hace Pydantic en la API. */
export function isSeasonPackage(value: unknown): value is SeasonPackage {
  if (!value || typeof value !== 'object') return false;
  const p = value as Partial<SeasonPackage>;
  return (
    typeof p.id === 'string' &&
    typeof p.starts === 'string' &&
    DAY.test(p.starts) &&
    typeof p.ends === 'string' &&
    DAY.test(p.ends) &&
    typeof p.priority === 'number' &&
    Array.isArray(p.pieces)
  );
}

/** Primer instante encendido: las 00:00 de `starts` en Zacatecas. */
export function lightsOn(pkg: SeasonPackage): Date {
  return new Date(`${pkg.starts}T00:00:00${ZACATECAS_OFFSET}`);
}

/** Primer instante ya apagado: las 00:00 del día siguiente a `ends` en Zacatecas. */
export function lightsOff(pkg: SeasonPackage): Date {
  return new Date(new Date(`${pkg.ends}T00:00:00${ZACATECAS_OFFSET}`).getTime() + DAY_MS);
}

export function isOn(pkg: SeasonPackage, now: Date): boolean {
  const t = now.getTime();
  return lightsOn(pkg).getTime() <= t && t < lightsOff(pkg).getTime();
}

/** El único paquete encendido: el de menor `priority` (igual que `active_package` en la API). */
export function activePackage(packages: SeasonPackage[], now: Date): SeasonPackage | null {
  return (
    packages
      .filter((p) => isOn(p, now))
      .sort((a, b) => a.priority - b.priority || a.starts.localeCompare(b.starts))[0] ?? null
  );
}

/**
 * PROTO: `?ahora=2027-01-07T00:00` fija la hora con que se eligen los adornos, para probar el
 * encendido y el apagado en la preview. Sin zona, es hora de Zacatecas. null si no viene o no se lee.
 */
export function forcedNow(search: string): Date | null {
  const value = new URLSearchParams(search).get('ahora');
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})?$/.test(value)) return null;
  const withSeconds = /T\d{2}:\d{2}(Z|[+-]|$)/.test(value) ? value.replace(/(T\d{2}:\d{2})/, '$1:00') : value;
  const withZone = /(Z|[+-]\d{2}:\d{2})$/.test(withSeconds) ? withSeconds : `${withSeconds}${ZACATECAS_OFFSET}`;
  const date = new Date(withZone);
  return Number.isNaN(date.getTime()) ? null : date;
}

type Fetch = (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

/**
 * El paquete encendido en `now`. Primero la API; sin respuesta útil en `timeoutMs`, la copia local.
 * La API ya lo eligió para `now`, pero se vuelve a revisar aquí por si su reloj difiere.
 */
export async function loadActivePackage(now: Date, timeoutMs = 1200, fetcher: Fetch = fetch): Promise<SeasonPackage | null> {
  try {
    const res = await fetcher(`/api/py/season-packages/active?at=${encodeURIComponent(now.toISOString())}`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.ok) {
      const body = (await res.json()) as { package?: unknown };
      if (body && 'package' in body) {
        if (body.package === null) return null;
        if (isSeasonPackage(body.package) && isOn(body.package, now)) return body.package;
      }
    }
  } catch {
    // Sin la API Python: copia local.
  }
  const local = await Promise.all(
    LOCAL_PACKAGE_IDS.map(async (id) => {
      try {
        const res = await fetcher(`/data/temporadas/${id}.json`);
        if (!res.ok) return null;
        const body = await res.json();
        return isSeasonPackage(body) ? body : null;
      } catch {
        return null;
      }
    }),
  );
  return activePackage(
    local.filter((p): p is SeasonPackage => p !== null),
    now,
  );
}

/** Calles de `public/data/centro-alumbrado.json`: `p` son pares [lng, lat]. */
export interface NamedStreet {
  name: string;
  p: Array<[number, number]>;
}

/** Las calles con nombre de `centro-alumbrado.json`; sin el archivo, ninguna (y no hay túnel). */
export async function loadNamedStreets(fetcher: Fetch = fetch): Promise<NamedStreet[]> {
  try {
    const res = await fetcher('/data/centro-alumbrado.json');
    if (!res.ok) return [];
    const body = (await res.json()) as { streets?: unknown };
    return Array.isArray(body.streets) ? (body.streets as NamedStreet[]) : [];
  } catch {
    return [];
  }
}

/** Vías de `public/data/centro-calles.json`: clase de OSM y pares [lng, lat], sin nombre. */
export interface ClassedRoad {
  c: string;
  p: Array<[number, number]>;
}

/** Todas las vías del centro; sin el archivo, ninguna (y no hay adornos en callejones). */
export async function loadRoads(fetcher: Fetch = fetch): Promise<ClassedRoad[]> {
  try {
    const res = await fetcher('/data/centro-calles.json');
    if (!res.ok) return [];
    const body = (await res.json()) as { roads?: unknown };
    return Array.isArray(body.roads) ? (body.roads as ClassedRoad[]) : [];
  } catch {
    return [];
  }
}

export interface LatLng {
  lat: number;
  lng: number;
}

/** Lo que la ciudad 3D sabe dibujar, ya con coordenadas reales. */
export type PieceShape =
  /** Árbol de luces (pieza `modelo` con el modelo `arbol-navidad-27m`). */
  | { kind: 'arbol'; id: string; at: LatLng; heightM: number }
  /** Arcos seguidos sobre los tramos de una calle (`tunel`). */
  | { kind: 'tunel'; id: string; paths: LatLng[][] }
  /** Un arco suelto en un punto (`arco` con ancla). */
  | { kind: 'arco'; id: string; at: LatLng }
  /** Arcos de callejón seguidos sobre varios tramos (`arco` con `alleys`). */
  | { kind: 'arcos'; id: string; paths: LatLng[][] }
  /** Contorno de luces alrededor del ancla (`zona`). */
  | { kind: 'zona'; id: string; at: LatLng; radiusM: number }
  /** Cortinas de luz colgadas sobre calles (`cascada`). */
  | { kind: 'cascada'; id: string; paths: LatLng[][] };

/** Modelos que la ciudad 3D dibuja con luces mientras no existan sus `.glb`. */
const TREE_MODELS = new Set(['arbol-navidad-27m']);
const DEFAULT_TREE_HEIGHT_M = 12;
/**
 * PROTO: radio del contorno de una `zona` mientras el paquete no traiga su área (la Villa Navideña
 * dice en `pending` que falta el área exacta). El ancla sí viene del paquete.
 */
export const ZONE_RADIUS_M = 16;

export interface SkippedPiece {
  id: string;
  reason: string;
}

/**
 * Convierte las piezas del paquete en formas con coordenadas. Nunca inventa un lugar: la pieza sin
 * ancla, con un lugar que no está en el catálogo, con calles que no están en `centro-alumbrado.json`
 * o con un edificio sin elegir se salta y dice por qué.
 */
export function resolvePieces(
  pkg: SeasonPackage,
  places: ReadonlyArray<{ id: string; lat: number; lng: number }>,
  streets: ReadonlyArray<NamedStreet>,
  roads: ReadonlyArray<ClassedRoad> = [],
): { shapes: PieceShape[]; skipped: SkippedPiece[] } {
  const shapes: PieceShape[] = [];
  const skipped: SkippedPiece[] = [];
  const anchor = (a: PackageAnchor | null | undefined): LatLng | null => {
    if (!a) return null;
    if (a.point) return { lat: a.point.lat, lng: a.point.lng };
    const place = a.placeId ? places.find((p) => p.id === a.placeId) : undefined;
    return place ? { lat: place.lat, lng: place.lng } : null;
  };
  const pathsOf = (names: string[]): LatLng[][] =>
    streets.filter((s) => names.includes(s.name) && s.p.length >= 2).map((s) => s.p.map(([lng, lat]) => ({ lat, lng })));
  /** Callejones: vías de esas clases cuyo punto medio cae dentro del radio del ancla. */
  const alleysOf = (alleys: PackageAlleys | null | undefined): LatLng[][] => {
    if (!alleys) return [];
    const center = anchor(alleys.near);
    if (!center) return [];
    return roads
      .filter((r) => alleys.roadClasses.includes(r.c) && r.p.length >= 2)
      .map((r) => r.p.map(([lng, lat]) => ({ lat, lng })))
      .filter((path) => metersBetween(path[Math.floor(path.length / 2)], center) <= alleys.radiusM);
  };

  for (const piece of pkg.pieces) {
    switch (piece.type) {
      case 'modelo': {
        const at = anchor(piece.at);
        if (!at) skipped.push({ id: piece.id, reason: 'su lugar no está en el catálogo' });
        else if (!TREE_MODELS.has(piece.model)) skipped.push({ id: piece.id, reason: `no hay dibujo para el modelo ${piece.model}` });
        else shapes.push({ kind: 'arbol', id: piece.id, at, heightM: piece.heightM ?? DEFAULT_TREE_HEIGHT_M });
        break;
      }
      case 'tunel': {
        const paths = pathsOf([piece.street]);
        if (paths.length) shapes.push({ kind: 'tunel', id: piece.id, paths });
        else skipped.push({ id: piece.id, reason: `la calle ${piece.street} no está en centro-alumbrado.json` });
        break;
      }
      case 'arco': {
        const at = anchor(piece.at);
        const alleyPaths = alleysOf(piece.alleys);
        if (at) shapes.push({ kind: 'arco', id: piece.id, at });
        else if (alleyPaths.length) shapes.push({ kind: 'arcos', id: piece.id, paths: alleyPaths });
        else skipped.push({ id: piece.id, reason: piece.alleys ? 'no hay callejones cerca de su ancla' : 'sin lugar' });
        break;
      }
      case 'zona': {
        const at = anchor(piece.at);
        if (at) shapes.push({ kind: 'zona', id: piece.id, at, radiusM: ZONE_RADIUS_M });
        else skipped.push({ id: piece.id, reason: 'su lugar no está en el catálogo' });
        break;
      }
      case 'cascada': {
        const paths = [...pathsOf(piece.streets), ...alleysOf(piece.alleys)];
        if (paths.length) shapes.push({ kind: 'cascada', id: piece.id, paths });
        else skipped.push({ id: piece.id, reason: 'sin calles' });
        break;
      }
      case 'fachada':
        // Resaltar un edificio pide elegirlo; el catálogo junta Plaza de Armas y Palacio en un lugar.
        skipped.push({ id: piece.id, reason: 'falta elegir el edificio' });
        break;
      default: {
        const unknown = piece as { id?: string; type?: string };
        skipped.push({ id: unknown.id ?? '?', reason: `tipo desconocido ${String(unknown.type)}` });
      }
    }
  }
  return { shapes, skipped };
}

/** Una zona donde cae nieve: un círculo sobre el relieve. */
export interface SnowZone {
  at: LatLng;
  radiusM: number;
}

/** Radio por omisión de la nieve alrededor de una pieza puntual (árbol, villa, arco). */
const SNOW_RADIUS_M = 45;
/** Radio por omisión sobre cada maqueta (`params.radioMaquetasM`). */
const SNOW_MODEL_RADIUS_M = 30;
/** Sobre una calle (túnel, cortinas): un círculo cada tantos metros, de la mitad del radio. */
const SNOW_STREET_STEP_M = 30;

function metersBetween(a: LatLng, b: LatLng): number {
  const dLat = (b.lat - a.lat) * 111_320;
  const dLng = (b.lng - a.lng) * 111_320 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(dLat, dLng);
}

const positive = (v: unknown, fallback: number): number => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

/**
 * Nieve por zonas (pedidos del dueño, 27 y 28 dic): si el paquete trae el efecto `nieve`, cae sobre
 * las piezas puntuales que se dibujan (árbol, villa, arco) y, con `params.maquetas`, sobre cada
 * maqueta de `public/data/monumentos.json`. Sobre las calles del túnel y las cortinas solo con
 * `params.calles`. Nunca en toda la ciudad. Una maqueta que ya cae dentro de otra zona no suma otra.
 */
export function snowZones(pkg: SeasonPackage, shapes: PieceShape[], models: ReadonlyArray<LatLng> = []): SnowZone[] {
  const effect = pkg.effects?.find((e) => e.type === 'nieve');
  if (!effect) return [];
  const params = effect.params ?? {};
  const radiusM = positive(params.radioM, SNOW_RADIUS_M);
  const zones: SnowZone[] = [];
  for (const shape of shapes) {
    if (shape.kind === 'tunel' || shape.kind === 'cascada' || shape.kind === 'arcos') {
      if (params.calles !== true) continue;
      for (const path of shape.paths) {
        let walked = SNOW_STREET_STEP_M;
        for (let i = 1; i < path.length; i++) {
          const d = metersBetween(path[i - 1], path[i]);
          while (walked <= d) {
            const f = walked / d;
            zones.push({
              at: { lat: path[i - 1].lat + (path[i].lat - path[i - 1].lat) * f, lng: path[i - 1].lng + (path[i].lng - path[i - 1].lng) * f },
              radiusM: radiusM / 2,
            });
            walked += SNOW_STREET_STEP_M;
          }
          walked -= d;
        }
      }
    } else {
      zones.push({ at: shape.at, radiusM: shape.kind === 'zona' ? Math.max(radiusM, shape.radiusM + 10) : radiusM });
    }
  }
  if (params.maquetas === true) {
    const modelRadius = positive(params.radioMaquetasM, SNOW_MODEL_RADIUS_M);
    for (const at of models) {
      if (zones.some((z) => metersBetween(z.at, at) < z.radiusM)) continue;
      zones.push({ at, radiusM: modelRadius });
    }
  }
  return zones;
}

/** Dónde está cada maqueta (`public/data/monumentos.json`); sin el archivo, ninguna. */
export async function loadModelPoints(fetcher: Fetch = fetch): Promise<LatLng[]> {
  try {
    const res = await fetcher('/data/monumentos.json');
    if (!res.ok) return [];
    const body = (await res.json()) as { monuments?: Array<{ position?: { lat?: unknown; lng?: unknown } }> };
    return (body.monuments ?? []).flatMap((m) => {
      const lat = Number(m.position?.lat);
      const lng = Number(m.position?.lng);
      return Number.isFinite(lat) && Number.isFinite(lng) ? [{ lat, lng }] : [];
    });
  } catch {
    return [];
  }
}
