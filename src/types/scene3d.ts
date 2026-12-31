// Contrato del modo 3D (ver docs/MAPA3D.md). Compartido: cambios con acuerdo.
import type { Language, PlaceCategory, PlaceTier, PointKind } from './index';
import type { PackagePalette, PieceShape, SnowZone } from '../data/seasonPackages';

export interface Localized {
  es: string;
  en: string;
}

/** Cámara en coordenadas reales: centro observado, distancia, inclinación y rumbo. */
/** Estilo de la línea de `setRoute`: continua (por calles) o punteada (esquemática). */
export type SceneRouteStyle = 'solid' | 'dashed';

export interface SceneCamera {
  lat: number;
  lng: number;
  /** Metros sobre el nivel del mar del punto observado. */
  altitude: number;
  /** Metros de la cámara al centro. */
  range: number;
  /** 0 = vista cenital, 90 = horizonte. */
  tilt: number;
  /** 0 = norte. */
  heading: number;
}

export type ScenePoiKind = 'place' | 'photo' | 'recommendation' | 'challenge' | 'vendor';

/** Punto que una capa pinta en la escena. */
export interface ScenePoi {
  id: string;
  kind: ScenePoiKind;
  title: Localized;
  summary?: Localized;
  /** Línea corta sobre el título de la tarjeta, p. ej. "Música · cerca de Plaza de Armas". */
  subtitle?: Localized;
  /** Dato extra con ícono de reloj en la tarjeta, p. ej. cuándo suele verse un puesto. */
  note?: Localized;
  lat: number;
  lng: number;
  /** Id en src/data/places.ts, si el punto es (o pertenece a) un lugar conocido. */
  placeId?: string;
  color?: string;
  /** Glifo corto (emoji) que el motor pone en el marcador, p. ej. la categoría de un puesto. */
  icon?: string;
  /** Si existe, Explorar lo muestra como aviso cuando el jugador se acerca (sin coleccionarlo). */
  nearbyNotice?: Localized;
  /** true si el dato es de ejemplo. */
  isMock?: boolean;
  /** Nivel del lugar (#295): con él, el motor dibuja pin, punto mediano o punto chico según la distancia. */
  tier?: PlaceTier;
  /** Categoría del catálogo (#294), para el icono del pin de nivel 1. */
  category?: PlaceCategory;
  /** Puesto, referencia o secreto (#312): manda sobre `tier` al dibujar el marcador. */
  pointKind?: PointKind;
  /** Número de parada de un plan en el mapa (#168): el marcador lo lleva en lugar del icono. */
  stopNumber?: number;
  /** Fuera del plan en el mapa (#168): el motor lo dibuja atenuado. */
  dimmed?: boolean;
}

/** Jugador en la escena (marcador o avatar). */
export interface ScenePlayer {
  lat: number;
  lng: number;
  heading: number;
}

export interface TourStop {
  placeId: string;
  camera: SceneCamera;
  /** Pausa en la parada antes de volar a la siguiente. */
  holdMillis: number;
  caption: Localized;
}

export interface Tour {
  id: string;
  title: Localized;
  stops: TourStop[];
  /** Solo se ofrece durante esa temporada (id de src/data/seasons.ts). */
  season?: string;
  _mock: true;
}

/**
 * Una capa aporta puntos a la escena: lugares, fotos, recomendaciones, retos...
 * Para enchufar algo nuevo basta con escribir una capa y registrarla en
 * src/scene3d/layers/index.ts; el motor no cambia.
 */
export interface SceneLayer {
  id: string;
  label: Localized;
  /** Encendida al abrir la vista. */
  enabledByDefault: boolean;
  /** Se ofrece como interruptor en el HUD de exploración. */
  toggleable?: boolean;
  /** Volver a cargar cuando el jugador descubre un lugar (p. ej. recomendaciones). */
  reloadOnDiscover?: boolean;
  load(context?: SceneLayerContext): Promise<ScenePoi[]>;
}

/** Lo que el motor necesita saber de la temporada activa. */
export interface SceneSeasonLook {
  night: boolean;
  petals: boolean;
  /** Temporada de lluvias: el matorral se ve más verde (#231). */
  rainy?: boolean;
  /** Ruta de una carrera con autos clásicos que la recorren (Carrera Panamericana, #87). */
  raceRoute?: Array<{ lat: number; lng: number }>;
}

/** Adornos del paquete de temporada encendido (#212), ya con coordenadas, y su paleta. */
export interface SceneSeasonPieces {
  shapes: PieceShape[];
  palette?: Partial<PackagePalette>;
  /** Zonas con nieve (efecto `nieve` del paquete); vacío o ausente, sin nieve. */
  snow?: SnowZone[];
}

/** Hora de la escena (#128, #129): día, tarde o noche. */
export type SceneTimeOfDay = 'day' | 'dusk' | 'night';

/** Clima de la escena (#201): soleado, nublado o lluvia. */
export type SceneWeatherCondition = 'soleado' | 'nublado' | 'lluvia';

/**
 * Tarjeta de foto flotante sobre un lugar en la ciudad 3D (#232), con texto alternativo y nombre del
 * lugar ya traducidos. Sin crédito: autor y licencia viven en el visor de fotos (#307).
 */
export interface FloatingPhoto {
  id: string;
  placeId: string;
  lat: number;
  lng: number;
  thumbUrl: string;
  thumbWidth: number;
  thumbHeight: number;
  alt: string;
  /** Nombre del lugar, el único texto de la tarjeta. */
  title: string;
}

/** Lo que sabe la vista al pedir los puntos de una capa. */
export interface SceneLayerContext {
  player?: { lat: number; lng: number };
  visitedPlaceIds?: string[];
}

/**
 * Lo que la UI necesita de un motor 3D. Hoy: Google Maps 3D (fotorrealista).
 * Mañana: CesiumJS o Three.js, sin tocar los componentes.
 */
export interface SceneEngine {
  getCableCabinState?(): CabinState;
  rideCableCabin?(on: boolean): void;
  /**
   * Pedir que pase una cabina (#362): encuadra de perfil la línea con las dos estaciones y la próxima
   * cabina sale del Grillo en 3 s, saltándose su espera; las demás siguen su ritmo. false si no se puede.
   */
  callCableCabin?(): boolean;
  /** Cambia la vista a bordo sin bajarse (#311). */
  setCableCabinView?(view: CabinView): void;
  getFreightState?(): FreightState;
  setFreightEnabled?(enabled: boolean): void;
  watchFreight?(follow: boolean): void;
  stopFreightFollowing?(): void;
  /**
   * Pedir que el tren de carga pase ahora (#361): aviso con cuenta de 10 s hasta que pasa frente a la
   * cámara, que vuela a la vía. false si no se puede (apagado, ya viene, descansa, movimiento reducido).
   */
  summonFreight?(): boolean;
  /** La pasada pedida del tren de carga (#361): cuenta y descanso. */
  getFreightSummon?(): FreightSummon;
  /** Arranca una vuelta del trenecito de La Encantada y encuadra el parque (#361); false fuera de horario o con movimiento reducido. */
  summonTrenecito?(): boolean;
  mount(container: HTMLElement, initial: SceneCamera): Promise<void>;
  /** Resuelve cuando la primera vista terminó de cargar (para medir tiempo hasta primer render). */
  ready(): Promise<void>;
  setPois(pois: ScenePoi[], language: Language): void;
  /** Reduce nombres de lugares en la vista libre móvil, conservando los marcadores. */
  setCompactPlaceLabels?(compact: boolean): void;
  onPoiClick(handler: (poi: ScenePoi) => void): void;
  /** Resuelve cuando la cámara llega. */
  flyTo(camera: SceneCamera, durationMillis: number): Promise<void>;
  orbit(camera: SceneCamera, durationMillis: number): Promise<void>;
  stop(): void;
  /** Mueve la cámara sin animación (seguir al jugador). */
  jumpTo(camera: SceneCamera): void;
  /** Clic en el suelo o en un edificio (no en un marcador). */
  onGroundClick(handler: (at: { lat: number; lng: number }) => void): void;
  /** Muestra, mueve u oculta (null) al jugador. */
  setPlayer(player: ScenePlayer | null): void;
  /** Modelo .glb del jugador; null = marcador simple. */
  setAvatar(src: string | null): void;
  /**
   * Dibuja una línea sobre el terreno (p. ej. la ruta de un recorrido). `dashed` la pinta punteada y en
   * otro color: para una línea esquemática que no sigue calles (#474). Los motores que no la distinguen
   * la dibujan continua.
   */
  setRoute(points: Array<{ lat: number; lng: number }> | null, style?: SceneRouteStyle): void;
  /** Viste la escena según la temporada (#68); null = como siempre. Opcional: Google y Cesium usan un filtro CSS. */
  setSeason?(look: SceneSeasonLook | null): void;
  /** Adornos del paquete de temporada (#212); null los quita. Opcional: solo la ciudad estilizada los dibuja. */
  setSeasonPieces?(pieces: SceneSeasonPieces | null): void;
  /** Día, tarde o noche con luz propia (#128, #129). Opcional: Google y Cesium no dejan cambiar su luz. */
  setTimeOfDay?(time: SceneTimeOfDay): void;
  /** Mirar el cielo estrellado desde la plaza (solo de noche). Opcional: solo la ciudad estilizada lo tiene. */
  setSkyView?(on: boolean): void;
  /** Clima en 3D (#201); null = como hoy. Opcional: los motores que no lo implementen lo ignoran. */
  setWeather?(condition: SceneWeatherCondition | null): void;
  /** Tarjetas de fotos flotantes sobre los lugares (#232). Opcional: Google 3D y Cesium no lo implementan. */
  setFloatingPhotos?(photos: FloatingPhoto[]): void;
  /** Toque en una tarjeta de foto flotante: abre el visor (#307). Opcional, como `setFloatingPhotos`. */
  onFloatingPhotoClick?(handler: (photo: { id: string; placeId: string }) => void): void;
  /** Fotos de los lugares cercanos y en cuadro (#309), al cambiar; en celular se cuentan en un chip. */
  onNearbyPhotos?(handler: (photos: { id: string; placeId: string }[]) => void): void;
  /** Rumbo (0 = norte, grados) e inclinación (0 = desde arriba) cada vez que la cámara se mueve (#292). Opcional. */
  onViewChange?(handler: (view: { heading: number; tilt: number }) => void): void;
  /** Ajusta la vista actual sin moverse de lugar: rumbo, inclinación o acercar (factor del alcance). Opcional (#292). */
  adjustView?(change: { heading?: number; tilt?: number; rangeFactor?: number }): Promise<void>;
  /**
   * Elegir un edificio (#334): vuela a su encuadre, saca su maqueta, atenúa lo demás y resuelve al
   * aterrizar. Si el punto no es edificio vuela a un encuadre fijo y resuelve `{}` al llegar, sin
   * atenuar (#293); si el usuario mueve la cámara antes de aterrizar, null sin atenuar; si otro modo
   * la toma, `{ cancelled: true }`. null suelta el que esté elegido. Opcional: solo la ciudad
   * estilizada lo tiene.
   */
  focusPlace?(poi: ScenePoi | null, options?: { compactBuilding?: boolean }): Promise<SceneFocus | null>;
  /** Lo que tapa la tarjeta del lugar elegido (px): el motor lo centra en el resto de la vista (#334, #293). */
  setFocusInset?(inset: { bottom: number; right: number }): void;
  /**
   * Cámara que encuadra esos puntos (#296), sin moverla: `inset` es lo que tapan la fila de filtros,
   * la tarjeta y los controles (px); `inView`, cuántos quedan a la vista (si no caben todos, se dejan
   * fuera los más alejados). null sin cámara o sin puntos. Opcional: solo la ciudad estilizada lo tiene.
   */
  fitView?(
    points: Array<{ lat: number; lng: number }>,
    inset: { top: number; right: number; bottom: number; left: number },
  ): { camera: SceneCamera; inView: number } | null;
  /** El edificio elegido cambió después de aterrizar (#334); p. ej. su maqueta no cargó y ya no lleva crédito. */
  onFocusChange?(handler: (focus: SceneFocus) => void): void;
  destroy(): void;
}

/** Lugar elegido: un edificio (#334) o un punto (#293). */
export interface SceneFocus {
  /** Crédito de su maqueta, de `public/data/monumentos.json`; sin maqueta no viene. */
  model?: { author: string; license: string };
  /** Otro modo (teleférico, tren, cielo) o un toque nuevo tomó la cámara antes de aterrizar: sin tarjeta. */
  cancelled?: boolean;
}

/** Estado de las cabinas del teleférico (#263). */
/** Vista a bordo del teleférico (#311): de perfil hacia la ciudad, o desde arriba siguiendo la cabina. */
export type CabinView = 'side' | 'above';

export interface CabinState {
  status: 'unavailable' | 'closed' | 'running' | 'reduced';
  riding: boolean;
  heightM: number | null;
  /** Vista elegida a bordo; por defecto de perfil. */
  view?: CabinView;
  /** Avance de la cabina propia de 0 (Cerro del Grillo) a 1 (La Bufa); null sin datos. */
  progress?: number | null;
  /** Segundos para que salga del Grillo la cabina pedida (#362); null si no hay una pedida en camino. */
  callIn?: number | null;
}

export type FreightState = 'unavailable' | 'disabled' | 'waiting' | 'warning' | 'running' | 'following' | 'parked';

/** Pasada pedida del tren de carga (#361). */
export interface FreightSummon {
  /** Segundos para que la locomotora pase frente a la cámara; null sin pasada pedida en camino. */
  arrivesIn: number | null;
  /** Segundos de descanso que faltan para pedir otra; 0 = ya se puede. */
  restFor: number;
  /** Hay una pasada pedida en curso, desde que se pide hasta que el tren termina de pasar. */
  active: boolean;
}
