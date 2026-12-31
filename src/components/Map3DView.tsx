import React, { Suspense, lazy, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Box,
  CableCar,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Footprints,
  Globe,
  Home,
  Landmark,
  Layers,
  LocateFixed,
  Minus,
  Navigation2,
  Pickaxe,
  Plus,
  MapPin,
  MessageCircle,
  Play,
  RotateCcw,
  RotateCw,
  Route,
  SlidersHorizontal,
  Sparkles,
  Square,
  Store,
  Tag,
  TrainFront,
  Trophy,
  X,
} from 'lucide-react';
import { Language, type Place } from '../types';
import type { Localized, SceneEngine, SceneLayerContext, ScenePoi, SceneTimeOfDay, Tour } from '../types/scene3d';
import { TRANSLATIONS } from '../data/i18n';
import { SEASONAL_TOURS_3D, TOURS_3D, ZACATECAS_3D_HOME, loadTours } from '../data/tours3d';
import { activeSeason, backendEvents, type Season } from '../data/seasons';
import { SeasonOverlay } from '../scene3d/SeasonOverlay';
import { forcedNow, lightsOff, loadActivePackage, loadModelPoints, loadNamedStreets, loadRoads, resolvePieces, snowZones } from '../data/seasonPackages';
import {
  BANDERA_A_CUADROS,
  BANDERAZO,
  DESFILE_ROUTE,
  PANAMERICANA_SOURCE_URL,
  PANAMERICANA_TEXT,
  PREMIACION,
  awardSeasonBadge,
  readSeasonBadges,
} from '../data/panamericana';
import { ZACATECAS_PLACES } from '../data/places';
import { SCENE_LAYERS } from '../scene3d/layers';
import { createEngine, selectedEngineId, type EngineId } from '../scene3d/createEngine';
import { guardEngine } from '../scene3d/guardEngine';
import { SceneStats, isStatsEnabled } from '../scene3d/SceneStats';
import { distanceMeters } from '../scene3d/geo';
import { usePlayerPosition, type FallbackReason } from '../scene3d/usePlayerPosition';
import { useCollection } from '../scene3d/useCollection';
import { useAvatarControls, type AvatarAction } from '../scene3d/useAvatarControls';
import { loadAllPhotos, loadPlacePhotos, type PlacePhoto } from '../scene3d/placePhotos';
import { warmPyApi } from '../scene3d/pyApi';
import { MapAssistantSheet } from './app/MapAssistantSheet';
import { PlaceReport } from './app/PlaceReport';
import { VendorFormSheet } from './app/VendorFormSheet';
import { EMPTY_DRAFT, clearDraft, inCenter, readDraft, saveDraft, type VendorDraft } from '../scene3d/vendorRequest';
import { recordLegendaryFind, recordPlaceVisit } from '../pet/visits';
import { resolveMapsApiKey } from '../data/mapsApiKey';
import { forcedTimeOfDay, forcedZacatecasDate, zacatecasTimeOfDay } from '../scene3d/timeOfDay';
import { forcedWeather } from '../scene3d/weather';
import { FreightNotice } from './map3d/FreightNotice';
import { FreightSummonView } from './map3d/FreightSummon';
import { TrainsCard } from './map3d/TrainsCard';
import { ProposePhotoSheet } from './map3d/ProposePhotoSheet';
import { PhotoViewer } from './map3d/PhotoViewer';
import { PrizeMoment, PrizeToast } from './map3d/PrizeCelebration';
import { placedPrizes, type PlacedPrize } from '../data/placePrizes';
import { awardPrize, wearPrize } from '../pet/prizes';
import { CableCabinView } from './map3d/CableCabinView';
import { CableCallView } from './map3d/CableCall';
import { ReleaseDrop } from './map3d/ReleaseDrop';
import { GestureHelp } from './map3d/GestureHelp';
import { useGlassFallback } from '../scene3d/useGlassFallback';
import { CableCarCard } from './map3d/CableCarCard';
import { RadialMenu, type RadialNode } from './map3d/RadialMenu';
import { NoticeChips, useIsPhone, type Notice } from './map3d/NoticeChips';
import { PetCard } from './map3d/PetCard';
import { AccountAvatarButton } from './account/AccountAvatarButton';
import { CableRideCard, CollectionCard } from './map3d/MenuCards';
import { usePrivacyGate } from './app/PrivacySheet';
import { PlanSheet } from './map3d/PlanSheet';
import { IntentFilterCard, IntentFilterChips } from './map3d/IntentFilters';
import { TodayChip, TodaySheet } from './map3d/TodaySheet';
import { PlatabusRoutesChip } from './map3d/PlatabusRoutesChip';

// Submenú de rutas de PlataBús (#474): la lista se carga solo al tocar el botón.
const PlatabusRoutesSheet = lazy(() => import('./map3d/PlatabusRoutesSheet'));
import { loadAgenda, type Agenda, type PlanWanted } from '../data/todayAgenda';
import { INTENT_FILTERS, applyIntentFilter, intentCamera, type IntentFilterId } from '../scene3d/intentFilters';
import { applyPlan, inCity3d, planCamera, planStops, type MapPlan, type PlanStop } from '../scene3d/mapPlan';
import { loadStreetGraph, routeThroughStops } from '../scene3d/streetRoute';
import { cityHomeCamera } from '../scene3d/buildingFocus';


/** Recorridos que tocan hoy: los de temporada solo en su temporada, y primero. */
function toursForSeason(all: Tour[], season: Season | null): Tour[] {
  const seasonal = all.filter((x) => x.season && x.season === season?.id);
  return [...seasonal, ...all.filter((x) => !x.season)];
}

const todayKey = () => new Date().toISOString().slice(0, 10);
const METEOR_STORAGE_KEY = 'zacatecas_meteorito';

function meteorFoundToday(): boolean {
  try {
    return localStorage.getItem(METEOR_STORAGE_KEY) === todayKey();
  } catch {
    return false;
  }
}

/** Avisa a la mascota (#65) que se encontró el meteorito en esa parada. */
function recordLegendary(placeId: string, seasonId: string): void {
  try {
    localStorage.setItem(METEOR_STORAGE_KEY, todayKey());
  } catch {
    // Sin almacenamiento: vale solo en esta visita.
  }
  recordLegendaryFind(placeId);
}

type Status = 'loading' | 'ready' | 'error';

const FLIGHT_MILLIS = 4500;
const DISCOVER_RADIUS_M = 40;
/** Premios al pasar (#313): lugares de `places.ts` y del catálogo con su nivel. */
const PRIZES = placedPrizes();
const NEAREST_HINT_M = 200;
const AVATARS = ['minero', 'danzante', 'visitante'] as const;
type AvatarId = (typeof AVATARS)[number];
const AVATAR_STORAGE_KEY = 'zacatecas_avatar';

function readAvatar(): AvatarId {
  try {
    const stored = localStorage.getItem(AVATAR_STORAGE_KEY);
    return AVATARS.find((a) => a === stored) ?? 'minero';
  } catch {
    return 'minero';
  }
}
const UNDISCOVERED_COLOR = '#A8A29E';
const DEFAULT_LAYERS = new Set(SCENE_LAYERS.filter((l) => l.enabledByDefault).map((l) => l.id));
const TOGGLEABLE_LAYERS = SCENE_LAYERS.filter((l) => l.toggleable);
// PROTO: altitud fija del centro para la cámara que sigue al jugador; el terreno varía ±100 m.
const FOLLOW_ALTITUDE = 2450;
const SIMULATED_PATH = (TOURS_3D[0]?.stops ?? []).map((s) => ({ lat: s.camera.lat, lng: s.camera.lng }));


function placeName(placeId: string | undefined, language: Language): string {
  const place = ZACATECAS_PLACES.find((p) => p.id === placeId);
  return place ? (language === 'es' ? place.nameEs : place.name) : '';
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** Lo que tapan la fila de filtros, su tarjeta, los controles y el botón de la rueda (px), al encuadrar un filtro (#296). */
const FILTER_INSET = { top: 120, right: 72, bottom: 210, left: 24 };

type GoogleAuthWindow = Window & { gm_authFailure?: () => void };

interface Map3DViewProps {
  /** Idioma de toda la app: lo guarda App, así el cambio llega también a la barra inferior (#181). */
  language: Language;
  onToggleLanguage: () => void;
  /** Abre la hoja de la cuenta desde el encabezado (#112); sin él no hay botón. */
  onOpenAccount?: () => void;
  /** «Arma tu paseo» (#167) desde la tarjeta de la mascota; `start`, el jugador si lo hay. */
  onBuildPlan?: (start: { lat: number; lng: number } | null, wanted?: PlanWanted) => void;
  /** «Empezar» de «Arma tu paseo»: entrar a Explorar en cuanto la ciudad esté lista (y avisar con `onExploreHandled`). */
  exploreRequest?: boolean;
  onExploreHandled?: () => void;
  /** Plan en el mapa (#168): ruta por las calles, paradas numeradas y lo demás atenuado. */
  plan?: MapPlan | null;
  onExitPlan?: () => void;
  /** «Compartir» el plan (#169); sin él no hay botón. */
  onSharePlan?: () => void;
  /** Aviso corto que manda App (liga copiada, liga rota); `at` permite repetir el mismo texto. */
  flash?: { text: string; at: number } | null;
  /** Último plan guardado (#169), ofrecido como aviso al volver. */
  resumePlan?: { id: string; title: Localized } | null;
  onResumePlan?: () => void;
  /** Algo tapa la ciudad (la bienvenida): la ayuda de gestos de la primera visita espera (#293). */
  covered?: boolean;
}

/** Vista 3D de la ciudad (nivel mock). Es la pantalla de inicio (/ o /#3d). */
export const Map3DView: React.FC<Map3DViewProps> = (props) => (
  <Map3DErrorBoundary language={props.language}>
    <Map3DScene {...props} />
  </Map3DErrorBoundary>
);

const Map3DScene: React.FC<Map3DViewProps> = ({
  language,
  onToggleLanguage,
  onOpenAccount,
  onBuildPlan,
  exploreRequest = false,
  onExploreHandled,
  plan = null,
  onExitPlan,
  onSharePlan,
  flash = null,
  resumePlan = null,
  onResumePlan,
  covered = false,
}) => {
  const [status, setStatus] = useState<Status>('loading');
  // A bordo de la cabina (#272): en móvil se ocultan avisos y botones para dejar ver por el piso de cristal.
  const [cabinRiding, setCabinRiding] = useState(false);
  /** Alto de la tarjeta de la mascota (#112): los chips de avisos van encima de ella en celular. */
  const [petCardHeight, setPetCardHeight] = useState(0);
  /** Menú radial abierto: la tarjeta de la mascota se guarda para no quedar debajo del abanico. */
  const [menuOpen, setMenuOpen] = useState(false);
  const rideHide = cabinRiding ? 'max-md:hidden' : '';
  const [errorDetail, setErrorDetail] = useState('');
  const [enabledLayers, setEnabledLayers] = useState<Set<string>>(DEFAULT_LAYERS);
  const [layerPois, setLayerPois] = useState<Record<string, ScenePoi[]>>({});
  const [selected, setSelected] = useState<ScenePoi | null>(null);
  const [placeDetailsOpen, setPlaceDetailsOpen] = useState(false);
  const [placeDetailsMounted, setPlaceDetailsMounted] = useState(false);
  const placeDetailsId = useId();
  useEffect(() => {
    setPlaceDetailsOpen(false);
    setPlaceDetailsMounted(false);
  }, [selected]);
  // Lugar elegido: la cámara voló a él; si es edificio (#334), la ciudad está atenuada y `model` trae el crédito
  // de su maqueta; si es un punto (#293), solo se corre la vista para que la tarjeta no lo tape.
  const [focus, setFocus] = useState<{ poiId: string; model?: { author: string; license: string } } | null>(null);
  const focusRef = useRef(focus);
  focusRef.current = focus;
  const focusRunRef = useRef(0);
  /** Un edificio va en vuelo y su tarjeta aún no sale (#334). */
  const pendingRef = useRef(false);
  // Parada en curso del recorrido: alimenta la hoja con subtítulo y progreso.
  const [tourStep, setTourStep] = useState<{ tour: Tour; index: number } | null>(null);
  const [isTouring, setIsTouring] = useState(false);
  // Temporada o fiesta de hoy (#68); fechas provisionales hasta confirmarlas.
  const season = useMemo(() => activeSeason(new Date()), []);
  const [tours, setTours] = useState<Tour[]>(() => toursForSeason([...TOURS_3D, ...SEASONAL_TOURS_3D], season));
  const [meteorFound, setMeteorFound] = useState(meteorFoundToday);
  const [meteorCard, setMeteorCard] = useState(false);
  // Misión de la Carrera Panamericana (#87): llegar al banderazo da la insignia y un meteorito.
  const [raceBadgeCard, setRaceBadgeCard] = useState(false);
  const [raceMissionDone, setRaceMissionDone] = useState(() =>
    readSeasonBadges().some((b) => b.id === BANDERA_A_CUADROS.id),
  );
  const [tourId, setTourId] = useState<string | null>(null);
  const [photos, setPhotos] = useState<PlacePhoto[]>([]);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [allPhotos, setAllPhotos] = useState<PlacePhoto[]>([]);
  const [proposePlaceId, setProposePlaceId] = useState<string | null>(null);
  /** Visor de fotos abierto (#307): las fotos de un lugar y desde cuál empieza. */
  const [viewer, setViewer] = useState<{ placeId: string; photos: PlacePhoto[]; index: number } | null>(null);
  const allPhotosRef = useRef<PlacePhoto[]>([]);
  /** Fotos de los lugares cerca y en cuadro (#309): en celular se cuentan en el chip «N fotos cerca». */
  const [nearbyPhotoIds, setNearbyPhotoIds] = useState<string[]>([]);
  const isPhone = useIsPhone();
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const mobileFiltersId = useId();
  const mobileControlOptionsId = useId();
  const mobileFiltersButtonRef = useRef<HTMLButtonElement>(null);
  /** Premio recién ganado (#313): aviso arriba si es menor, momento a pantalla completa si es mayor. */
  const [prize, setPrize] = useState<PlacedPrize | null>(null);
  const [askPlace, setAskPlace] = useState<Place | null>(null);
  const [nearby, setNearby] = useState<ScenePoi | null>(null);
  // Puestos ya anunciados en esta visita: el aviso sale una sola vez por puesto.
  const announcedRef = useRef(new Set<string>());
  const [isExploring, setIsExploring] = useState(false);
  const [timeOfDay, setTimeOfDay] = useState<SceneTimeOfDay>('day');
  // Mirar el cielo estrellado desde la plaza (solo de noche y en la ciudad estilizada).
  const [isStargazing, setIsStargazing] = useState(false);
  const [avatar, setAvatar] = useState<AvatarId>(readAvatar);
  const [toast, setToast] = useState<string | null>(null);
  // Dar de alta un puesto (#173): la hoja, su borrador y el modo de marcar la ubicación en la ciudad.
  const [vendorOpen, setVendorOpen] = useState(false);
  /** Filtro por intención encendido (#296); null = la ciudad con su jerarquía normal. */
  const [intent, setIntent] = useState<IntentFilterId | null>(null);
  /** Cuántos de sus lugares quedaron a la vista al encuadrarlo; null mientras no se sabe. */
  const [filterInView, setFilterInView] = useState<number | null>(null);
  /** Eventos de hoy que mandó la API al arrancar; null sin API, y entonces «Hoy» no sale. */
  const todayEvents = useMemo(() => backendEvents(), []);
  /** «Hoy en Zacatecas» (#163): hoy y el fin de semana; null sin API, y entonces no hay chip. */
  const [agenda, setAgenda] = useState<Agenda | null>(null);
  const [todayOpen, setTodayOpen] = useState(false);
  const [busRoutesOpen, setBusRoutesOpen] = useState(false);
  const [busRoutes, setBusRoutes] = useState<string[]>([]);
  /** Lugares por donde pasa la ruta de PlataBús encendida, como marcadores con nombre (#474). */
  const [busPois, setBusPois] = useState<ScenePoi[]>([]);
  useEffect(() => {
    let live = true;
    void loadAgenda().then((a) => live && setAgenda(a));
    return () => {
      live = false;
    };
  }, []);
  const [pickingSpot, setPickingSpot] = useState(false);
  const [vendorDraft, setVendorDraft] = useState<VendorDraft>(readDraft);
  const updateVendorDraft = useCallback((draft: VendorDraft) => {
    setVendorDraft(draft);
    saveDraft(draft);
  }, []);
  const [timings, setTimings] = useState<{ mountMs: number | null; readyMs: number | null }>({
    mountMs: null,
    readyMs: null,
  });
  const apiKey = useMemo(resolveMapsApiKey, []);
  // Si Google rechaza la llave o no hay 3D Tiles, se cae a la ciudad estilizada en vez de quedar en error.
  const [engineFallback, setEngineFallback] = useState<EngineId | null>(null);
  const [keyErrorCode, setKeyErrorCode] = useState<string | null>(null);
  const [engineFailure, setEngineFailure] = useState<string | null>(null);
  const engineId = useMemo(
    () => engineFallback ?? selectedEngineId(Boolean(apiKey)),
    [apiKey, engineFallback],
  );
  const mobileCity = isPhone && engineId === 'three';
  const showStats = useMemo(isStatsEnabled, []);

  const containerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<SceneEngine | null>(null);
  const tourRunRef = useRef(0);

  const t = TRANSLATIONS[language];
  const privacy = usePrivacyGate(language);
  // Los puestos del plan del agente (#167) no están en el catálogo: llegan con el plan.
  const stops = useMemo<PlanStop[]>(() => (plan ? planStops(plan, plan.places ? [...ZACATECAS_PLACES, ...plan.places] : ZACATECAS_PLACES) : []), [plan]);
  const planCam = useMemo(() => planCamera(stops, ZACATECAS_3D_HOME), [stops]);

  const { position, fallbackReason, isManual, teleport, resume } = usePlayerPosition({
    enabled: isExploring,
    simulatedPath: SIMULATED_PATH,
    playArea: ZACATECAS_3D_HOME,
  });
  const { collection, discover, reset } = useCollection();
  const act = useAvatarControls(isExploring, position, teleport);
  const teleportRef = useRef<typeof teleport | null>(null);
  teleportRef.current = isExploring ? teleport : null;
  /**
   * Tocar un lugar (#334): si es edificio, la cámara vuela y la tarjeta sale al aterrizar; si no, vuela
   * a un encuadre fijo sobre el punto y la tarjeta sale al llegar (#293). Un toque nuevo durante el
   * vuelo gana. En Explorar, en un recorrido o a bordo del teleférico la cámara la lleva otro, así que
   * ahí no vuela.
   */
  const selectPoi = async (poi: ScenePoi) => {
    const run = ++focusRunRef.current;
    const busy = isExploring || isTouring || cabinRiding;
    pendingRef.current = !busy;
    const found = busy ? null : ((await engineRef.current?.focusPlace?.(poi, { compactBuilding: mobileCity && !plan && !isStargazing && !pickingSpot && !vendorOpen })) ?? null);
    if (run !== focusRunRef.current) return;
    pendingRef.current = false;
    // Otro modo tomó la cámara a medio vuelo (p. ej. subir al teleférico): la tarjeta ya no sale.
    if (found?.cancelled) {
      setFocus(null);
      return;
    }
    setFocus(found ? { poiId: poi.id, model: found.model } : null);
    setSelected(poi);
  };
  const selectPoiRef = useRef(selectPoi);
  selectPoiRef.current = selectPoi;
  /** Suelta el lugar elegido, o el que va en vuelo, antes de que otro modo tome la cámara (#334). */
  const dropFocus = () => {
    focusRunRef.current++;
    pendingRef.current = false;
    setFocus(null);
    void engineRef.current?.focusPlace?.(null);
  };
  // Al cerrar la tarjeta (✕, tocar fuera…) o elegir otra cosa, la ciudad y la vista vuelven (#334).
  useEffect(() => {
    if (focus && selected?.id !== focus.poiId) dropFocus();
  }, [selected, focus]);
  // Cerrar o cambiar la tarjeta abierta (✕, «Preguntar al asistente»…) mientras un edificio va en vuelo lo
  // cancela: su tarjeta ya no sale (#334).
  useEffect(() => {
    if (pendingRef.current) dropFocus();
  }, [selected]);
  // La tarjeta no tapa el lugar elegido: el motor lo centra en lo que queda libre (#334, #293).
  const cardRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const card = cardRef.current;
    const box = containerRef.current;
    if (!focus || !card || !box) return;
    const measure = () => {
      const c = card.getBoundingClientRect();
      const b = box.getBoundingClientRect();
      // Angosta a un lado (escritorio): libra la derecha. A lo ancho (celular): libra lo de abajo.
      engineRef.current?.setFocusInset?.(
        c.width < b.width / 2 ? { bottom: 0, right: b.right - c.left } : { bottom: b.bottom - c.top, right: 0 },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(card);
    observer.observe(box);
    return () => observer.disconnect();
  }, [focus, selected]);
  const pickSpotRef = useRef<((at: { lat: number; lng: number }) => void) | null>(null);
  pickSpotRef.current = pickingSpot
    ? (at) => {
        if (!inCenter(at)) {
          setToast(TRANSLATIONS[language].vendorFormOutside);
          return;
        }
        updateVendorDraft({ ...vendorDraft, spot: { lat: Number(at.lat.toFixed(6)), lng: Number(at.lng.toFixed(6)) } });
        setPickingSpot(false);
      }
    : null;

  const pois = useMemo(
    () => SCENE_LAYERS.filter((l) => enabledLayers.has(l.id)).flatMap((l) => layerPois[l.id] ?? []),
    [enabledLayers, layerPois],
  );
  // Meteorito legendario (#74): en fechas especiales cae en una parada del primer recorrido, distinta cada día.
  const meteor = useMemo<ScenePoi | null>(() => {
    // En la carrera el meteorito lo da la misión del banderazo, no una parada.
    if (!season?.legendaryDrops || season.race || meteorFound) return null;
    const stops = tours[0]?.stops ?? [];
    if (!stops.length) return null;
    const day = Math.floor(Date.now() / 86_400_000);
    const stop = stops[day % stops.length];
    const place = ZACATECAS_PLACES.find((p) => p.id === stop.placeId);
    return {
      id: 'meteorito',
      kind: 'challenge',
      title: { es: TRANSLATIONS.es.view3dMeteorTitle, en: TRANSLATIONS.en.view3dMeteorTitle },
      summary: { es: TRANSLATIONS.es.view3dMeteorSummary, en: TRANSLATIONS.en.view3dMeteorSummary },
      subtitle: season.name,
      lat: (place?.lat ?? stop.camera.lat) + 0.00015,
      lng: (place?.lng ?? stop.camera.lng) + 0.00015,
      placeId: stop.placeId,
      color: '#4C1D95',
      icon: '☄️',
      isMock: true,
    };
  }, [season, meteorFound, tours]);
  const racePois = useMemo<ScenePoi[]>(() => {
    if (!season?.race) return [];
    const text = (k: 'view3dBanderazo' | 'view3dPremiacion') => ({ es: TRANSLATIONS.es[k], en: TRANSLATIONS.en[k] });
    return [
      {
        id: 'panamericana-banderazo',
        kind: 'challenge',
        title: text('view3dBanderazo'),
        subtitle: season.name,
        summary: PANAMERICANA_TEXT.mission,
        note: PANAMERICANA_TEXT.route,
        ...BANDERAZO,
        color: '#DC2626',
        icon: '🏁',
        isMock: true,
      },
      {
        id: 'panamericana-premiacion',
        kind: 'challenge',
        title: text('view3dPremiacion'),
        subtitle: season.name,
        summary: PANAMERICANA_TEXT.premiacion,
        ...PREMIACION,
        color: '#DC2626',
        icon: '🏆',
      },
    ];
  }, [season]);
  // El lugar marcado para el puesto se ve en la ciudad mientras dura el alta (#173).
  const spotPoi = useMemo<ScenePoi | null>(() => {
    if (!vendorDraft.spot || !(vendorOpen || pickingSpot)) return null;
    return {
      id: 'alta-puesto',
      kind: 'vendor',
      title: { es: TRANSLATIONS.es.vendorFormSpotPin, en: TRANSLATIONS.en.vendorFormSpotPin },
      ...vendorDraft.spot,
      color: '#E4007C',
      icon: '📍',
    };
  }, [vendorDraft.spot, vendorOpen, pickingSpot]);
  const scenePois = useMemo(
    () => [...pois, ...racePois, ...(meteor ? [meteor] : []), ...(spotPoi ? [spotPoi] : [])],
    [pois, racePois, meteor, spotPoi],
  );
  const placePois = useMemo(() => pois.filter((p) => p.kind === 'place' && p.placeId), [pois]);
  const discoveredCount = placePois.filter((p) => p.placeId && collection[p.placeId]).length;
  const collectedCount = Object.keys(collection).length;
  const hasPlayer = isExploring && position !== null;

  // Lo que reciben las capas al cargar; en refs para no recargar en cada paso del jugador.
  const layerContextRef = useRef<SceneLayerContext>({});
  layerContextRef.current = {
    player: hasPlayer && position ? { lat: position.lat, lng: position.lng } : undefined,
    visitedPlaceIds: Object.keys(collection),
  };
  const loadedLayersRef = useRef(new Map<string, string>());

  // Despertar la API Python mientras carga la escena: fotos y puestos dependen de ella.
  useEffect(() => warmPyApi(), []);

  // Recorridos desde la API Python; si no responde, se quedan los de src/data/tours3d.ts.
  useEffect(() => {
    void loadTours().then((all) => setTours(toursForSeason(all, season)));
  }, [season]);

  // Montar el motor una sola vez.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    const engine = guardEngine(createEngine(engineId, apiKey), (err, method) => {
      console.error(`[Map3DView] ${engineId}.${method} falló`, err);
      if (cancelled) return;
      if (engineId === 'three') {
        setErrorDetail(err instanceof Error ? err.message : String(err));
        setStatus('error');
        return;
      }
      setEngineFailure(`${method}: ${err instanceof Error ? err.message : String(err)}`);
      setEngineFallback('three');
    });
    engineRef.current = engine;
    setStatus('loading');
    // Google avisa así de una llave inválida o de un dominio no autorizado (pinta "Oops! Something went wrong").
    const authWindow = window as GoogleAuthWindow;
    const previousAuthFailure = authWindow.gm_authFailure;
    // PROTO: Map3DElement no llama gm_authFailure ni emite evento; el único aviso es el console.error de Google.
    const originalConsoleError = console.error;
    if (engineId !== 'three') {
      authWindow.gm_authFailure = () => {
        previousAuthFailure?.();
        if (!cancelled) setEngineFallback('three');
      };
      console.error = (...args: unknown[]) => {
        originalConsoleError(...args);
        const code = /Google Maps JavaScript API error: (\w+)/.exec(String(args[0]))?.[1];
        if (code && !cancelled) {
          setKeyErrorCode(code);
          setEngineFallback('three');
        }
      };
    }
    const startedAt = performance.now();

    engine
      .mount(container, cityHomeCamera(ZACATECAS_3D_HOME, mobileCity && !plan))
      .then(() => {
        if (cancelled) return;
        setTimings((prev) => ({ ...prev, mountMs: performance.now() - startedAt }));
        void engine.ready().then(() => {
          if (!cancelled) setTimings((prev) => ({ ...prev, readyMs: performance.now() - startedAt }));
        });
        // Mientras se marca la ubicación de un puesto (#173), el toque elige el lugar en vez de abrir fichas o mover al avatar.
        engine.onPoiClick((poi) => (pickSpotRef.current ? pickSpotRef.current(poi) : void selectPoiRef.current(poi)));
        engine.onGroundClick((at) => {
          // Con un lugar elegido (#334, #293), tocar fuera cierra su tarjeta y la ciudad vuelve.
          if (focusRef.current && !pickSpotRef.current) {
            setSelected(null);
            return;
          }
          return pickSpotRef.current ? pickSpotRef.current(at) : teleportRef.current?.(at);
        });
        // Si la maqueta del edificio elegido no carga después de aterrizar, la tarjeta pierde su crédito (#334).
        engine.onFocusChange?.((change) => setFocus((current) => (current ? { poiId: current.poiId, model: change.model } : current)));
        engine.onFloatingPhotoClick?.(({ id, placeId }) => {
          const list = allPhotosRef.current.filter((p) => p.placeId === placeId);
          if (!list.length) return;
          setViewer({ placeId, photos: list, index: Math.max(0, list.findIndex((p) => p.id === id)) });
        });
        engine.onNearbyPhotos?.((list) => setNearbyPhotoIds(list.map((p) => p.id)));
        setStatus('ready');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        console.error('[Map3DView] el motor no cargó', engineId, err);
        if (engineId !== 'three') {
          setEngineFallback('three');
          return;
        }
        setErrorDetail(err instanceof Error ? err.message : String(err));
        setStatus('error');
      });

    return () => {
      cancelled = true;
      if (engineId !== 'three') {
        authWindow.gm_authFailure = previousAuthFailure;
        console.error = originalConsoleError;
      }
      tourRunRef.current++;
      engine.destroy();
      engineRef.current = null;
    };
  }, [engineId, apiKey]);

  useEffect(() => {
    if (status !== 'ready') return;
    engineRef.current?.setAvatar(`/models/avatars/${avatar}.glb`);
    try {
      localStorage.setItem(AVATAR_STORAGE_KEY, avatar);
    } catch {
      // Sin almacenamiento: el avatar vale solo en esta visita.
    }
  }, [avatar, status]);

  // Cargar las capas encendidas; las de recomendaciones se recargan al descubrir un lugar.
  useEffect(() => {
    if (status !== 'ready') return;
    const loaded = loadedLayersRef.current;
    for (const id of loaded.keys()) if (!enabledLayers.has(id)) loaded.delete(id);
    for (const layer of SCENE_LAYERS) {
      if (!enabledLayers.has(layer.id)) continue;
      // Con jugador en escena cambia el origen de las recomendaciones.
      const key = layer.reloadOnDiscover ? `${hasPlayer}:${collectedCount}` : '';
      if (loaded.get(layer.id) === key) continue;
      loaded.set(layer.id, key);
      void layer.load(layerContextRef.current).then((points) => {
        // Descarta respuestas viejas (capa apagada o recargada mientras tanto).
        if (loadedLayersRef.current.get(layer.id) !== key) return;
        setLayerPois((prev) => ({ ...prev, [layer.id]: points }));
      });
    }
  }, [status, enabledLayers, collectedCount, hasPlayer]);

  const toggleLayer = (id: string) =>
    setEnabledLayers((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  // Fotos del lugar seleccionado (#23); las de la temporada activa primero (#75).
  const selectedPlaceId = selected?.placeId;
  const seasonId = season?.id;
  useEffect(() => {
    setPhotos([]);
    setPhotoIndex(0);
    if (!selectedPlaceId) return;
    const controller = new AbortController();
    void loadPlacePhotos(selectedPlaceId, seasonId, controller.signal).then((list) => {
      if (!controller.signal.aborted) setPhotos(list);
    });
    return () => controller.abort();
  }, [selectedPlaceId, seasonId]);

  // Filtros por intención (#296): en la ciudad libre de la vista estilizada; otro modo los quita.
  // Piloto #228: en móvil, el primer toque deja la maqueta a la vista.
  const catedralSheet = isPhone && engineId === 'three' && selectedPlaceId === 'catedral-zacatecas' &&
    !isExploring && !isTouring && !cabinRiding;
  const placeSheetCompact = !placeDetailsOpen;
  // Mantener el panel montado tras la primera apertura permite animar ambos sentidos.
  // Antes del primer toque no se montan ni descargan la portada ni los detalles.
  const placeSheetTiming = 'motion-safe:duration-[400ms] motion-safe:ease-in-out';
  const placeSheetRows = `grid min-h-0 motion-reduce:transition-none motion-safe:transition-[grid-template-rows] ${placeSheetTiming} ${placeDetailsOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`;
  const showFilters =
    engineId === 'three' && status === 'ready' && !plan && !isExploring && !isTouring && !isStargazing && !pickingSpot && !vendorOpen && !cabinRiding;
  const activeIntent = showFilters ? intent : null;
  const mobileMapCredits = mobileCity && showFilters && !askPlace;
  const closeMobileFilters = () => {
    setMobileFiltersOpen(false);
    mobileFiltersButtonRef.current?.focus();
  };
  useEffect(() => {
    if (status !== 'ready') return;
    engineRef.current?.setCompactPlaceLabels?.(mobileCity && showFilters && !activeIntent && !selected && !askPlace);
  }, [status, engineId, mobileCity, showFilters, activeIntent, selected, askPlace]);

  const changeIntent = (next: IntentFilterId | null) => {
    // La tarjeta del filtro toma el lugar de la del lugar elegido.
    if (next) {
      dropFocus();
      setSelected(null);
      setAskPlace(null);
    }
    setIntent(next);
  };
  useEffect(() => {
    if (!showFilters) setIntent(null);
  }, [showFilters]);
  useEffect(() => {
    if (!mobileCity || !showFilters || selected || askPlace) setMobileFiltersOpen(false);
  }, [mobileCity, showFilters, selected, askPlace]);
  const todayPlaceIds = useMemo(() => (todayEvents ?? []).flatMap((e) => (e.placeId ? [e.placeId] : [])), [todayEvents]);
  const filtered = useMemo(
    () => (activeIntent ? applyIntentFilter(scenePois, activeIntent, todayPlaceIds) : null),
    [scenePois, activeIntent, todayPlaceIds],
  );
  const filterPlaceIds = useMemo(
    () => (filtered ? new Set(filtered.matches.flatMap((m) => (m.placeId ? [m.placeId] : []))) : null),
    [filtered],
  );
  // Al encender un filtro, la cámara encuadra lo que queda; si llegan más puntos después, no vuelve a volar.
  const filteredRef = useRef(filtered);
  filteredRef.current = filtered;
  useEffect(() => {
    const engine = engineRef.current;
    setFilterInView(null);
    if (!activeIntent || !engine) return;
    const inside = (filteredRef.current?.matches ?? []).filter(inCity3d);
    if (!inside.length) return;
    const fitted = engine.fitView?.(inside, FILTER_INSET);
    if (fitted) setFilterInView(fitted.inView);
    const camera = fitted?.camera ?? intentCamera(inside, ZACATECAS_3D_HOME);
    if (camera) void engine.flyTo(camera, 2000);
  }, [activeIntent]);

  // Repintar marcadores al cambiar puntos, idioma o colección (en exploración, lo no descubierto va en gris).
  useEffect(() => {
    if (status !== 'ready') return;
    const shown = isExploring
      ? scenePois.map((p) =>
          p.kind === 'place' && p.placeId && !collection[p.placeId] ? { ...p, color: UNDISCOVERED_COLOR } : p,
        )
      : scenePois;
    engineRef.current?.setPois(plan ? applyPlan(shown, stops) : [...(filtered?.pois ?? shown), ...busPois], language);
  }, [scenePois, language, status, isExploring, collection, plan, stops, filtered, busPois]);

  // Plan en el mapa (#168): se cierran recorrido, exploración y cielo; la ruta va por las calles y la
  // cámara encuadra las paradas. Al quitar el plan se borra la ruta.
  useEffect(() => {
    const engine = engineRef.current;
    if (status !== 'ready' || !plan || !engine) return;
    let cancelled = false;
    tourRunRef.current++;
    engine.stop();
    engine.setSkyView?.(false);
    setIsStargazing(false);
    setIsTouring(false);
    setTourStep(null);
    setIsExploring(false);
    setSelected(null);
    setAskPlace(null);
    if (planCam) void engine.flyTo(planCam, 2500);
    const points = stops.filter((s) => s.inCity).map((s) => ({ lat: s.place.lat, lng: s.place.lng }));
    void loadStreetGraph().then((graph) => {
      if (!cancelled) engine.setRoute(points.length >= 2 ? routeThroughStops(graph, points) : null);
    });
    return () => {
      cancelled = true;
      if (engineRef.current === engine) engine.setRoute(null);
    };
  }, [status, plan, stops, planCam, engineId]);

  // #474: trazo aproximado de la ruta de PlataBús encendida, recortado a la maqueta. Comparte la línea
  // con el plan y los recorridos, que mandan: mientras haya uno, la ruta de PlataBús espera. Los datos
  // se cargan solo al encender una ruta.
  useEffect(() => {
    const engine = engineRef.current;
    const code = busRoutes.at(-1);
    if (status !== 'ready' || !engine || !code || plan || isTouring) return;
    let cancelled = false;
    void import('../data/platabusRoutes').then(({ routeTrazo, clipToMaqueta, routePlaces }) => {
      const trazo = routeTrazo(code);
      if (cancelled || !trazo) return;
      const part = clipToMaqueta(trazo.points);
      engine.setRoute(part, trazo.level === 'esquematico' ? 'dashed' : 'solid');
      const summary = (lang: 'es' | 'en') => TRANSLATIONS[lang].busRoutesPlaceSummary.replace('{code}', code);
      setBusPois(
        routePlaces(code)
          .filter((p) => p.inMaqueta)
          .map((p, i) => ({
            id: `platabus-${code}-${i}`,
            kind: 'place' as const,
            title: { es: p.name, en: p.name },
            subtitle: { es: `PlataBús · ${code}`, en: `PlataBús · ${code}` },
            summary: { es: summary('es'), en: summary('en') },
            lat: p.lat,
            lng: p.lng,
            icon: '🚌',
            color: trazo.level === 'esquematico' ? '#6D28D9' : '#E11D48',
          })),
      );
      // Encuadra el tramo visible, como el plan: desde la vista de inicio solo se veía una esquina.
      const cam = planCamera(
        part.map((pt, i) => ({ number: i + 1, place: { id: `${code}-${i}`, name: code, nameEs: code, lat: pt.lat, lng: pt.lng }, inCity: true })),
        ZACATECAS_3D_HOME,
      );
      if (cam && part.length >= 2) void engine.flyTo(cam, 2000);
    });
    return () => {
      cancelled = true;
      setBusPois([]);
      if (engineRef.current === engine) engine.setRoute(null);
    };
  }, [status, busRoutes, plan, isTouring, engineId]);

  // La temporada aporta decoración; no reemplaza la hora real o forzada del mapa.
  useEffect(() => {
    if (status !== 'ready') return;
    engineRef.current?.setSeason?.(
      season ? { night: false, petals: season.petals, rainy: season.id === 'lluvias', raceRoute: season.race ? DESFILE_ROUTE : undefined } : null,
    );
  }, [season, status, engineId]);

  // #212: adornos del paquete de temporada encendido (navidad-2026) sobre el mapa de siempre. No
  // tocan la hora ni la luz. Se quitan solos al apagarse el paquete (Navidad: 7 ene a las 00:00 de
  // Zacatecas) aunque la vista siga abierta. PROTO: ?ahora=2027-01-07T00:00 fija la hora para probar.
  useEffect(() => {
    if (status !== 'ready') return;
    const engine = engineRef.current;
    if (!engine?.setSeasonPieces) return;
    let cancelled = false;
    let timer: number | undefined;
    // PROTO: ?adornos=0 los apaga, para comparar los fps con ?stats=1.
    if (new URLSearchParams(window.location.search).get('adornos') === '0') return;
    const forced = forcedNow(window.location.search);
    // centro-calles.json ya lo pidió el motor: el navegador lo sirve de su caché.
    void Promise.all([loadActivePackage(forced ?? new Date()), loadNamedStreets(), loadModelPoints(), loadRoads()]).then(
      ([pkg, streets, models, roads]) => {
      if (cancelled || engineRef.current !== engine) return;
      if (!pkg) {
        engine.setSeasonPieces?.(null);
        return;
      }
      const { shapes, skipped } = resolvePieces(pkg, ZACATECAS_PLACES, streets, roads);
      for (const s of skipped) console.info(`[temporada] ${pkg.id}: «${s.id}» no se dibuja: ${s.reason}`);
      engine.setSeasonPieces?.({ shapes, palette: pkg.style?.palette, snow: snowZones(pkg, shapes, models) });
      if (forced) return;
      // setTimeout no aguanta más de ~24 días; un paquete más largo se revisa al volver a abrir la vista.
      const wait = lightsOff(pkg).getTime() - Date.now();
      if (wait < 2_147_483_647) timer = window.setTimeout(() => engine.setSeasonPieces?.(null), Math.max(0, wait));
      },
    );
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [status, engineId]);

  // Día, tarde o noche según la hora de Zacatecas, sin interruptor (#128). Se revisa cada minuto
  // para cambiar sola al cruzar un corte. PROTO: ?hora=dia|tarde|noche (o ?noche=1) la fija para probar.
  useEffect(() => {
    if (status !== 'ready') return;
    const forced = forcedTimeOfDay(window.location.search);
    const apply = () => {
      const time = forced ?? zacatecasTimeOfDay(new Date());
      setTimeOfDay(time);
      engineRef.current?.setTimeOfDay?.(time);
    };
    apply();
    if (forced) return;
    const timer = window.setInterval(apply, 60_000);
    return () => window.clearInterval(timer);
  }, [status, engineId]);

  // PROTO: ?clima=soleado|nublado|lluvia para probar el clima 3D (#201).
  useEffect(() => {
    if (status !== 'ready') return;
    engineRef.current?.setWeather?.(forcedWeather(window.location.search));
  }, [status, engineId]);

  // El cielo solo se ofrece de noche en la ciudad estilizada.
  const canStargaze = engineId === 'three' && status === 'ready' && timeOfDay === 'night';
  useEffect(() => {
    if (canStargaze || !isStargazing) return;
    engineRef.current?.setSkyView?.(false);
    setIsStargazing(false);
  }, [canStargaze, isStargazing]);

  // Fotos publicadas sobre la ciudad 3D (#232): se cargan una vez y se ocultan al mirar el cielo.
  useEffect(() => {
    if (engineId !== 'three' || status !== 'ready') return;
    const controller = new AbortController();
    void loadAllPhotos(controller.signal).then((list) => {
      if (!controller.signal.aborted) {
        allPhotosRef.current = list;
        setAllPhotos(list);
      }
    });
    return () => controller.abort();
  }, [engineId, status]);

  useEffect(() => {
    if (engineId !== 'three' || status !== 'ready') return;
    // Sin tarjetas al mirar el cielo ni al marcar la ubicación de un puesto (#173): no tapan el toque.
    // A bordo de la cabina tampoco (#311): los nombres de lo que pasas ya van arriba.
    if (isStargazing || pickingSpot || cabinRiding) {
      engineRef.current?.setFloatingPhotos?.([]);
      return;
    }
    engineRef.current?.setFloatingPhotos?.(
      // Con un filtro (#296) solo quedan las fotos de sus lugares.
      allPhotos.filter((p) => !filterPlaceIds || filterPlaceIds.has(p.placeId)).map((p) => ({
        id: p.id,
        placeId: p.placeId,
        lat: p.lat,
        lng: p.lng,
        thumbUrl: p.thumbUrl,
        thumbWidth: p.thumbWidth,
        thumbHeight: p.thumbHeight,
        alt: p.caption[language],
        // Solo el nombre del lugar: autor y licencia van en el visor (#307).
        title: placeName(p.placeId, language) || p.caption[language],
      })),
    );
  }, [engineId, status, allPhotos, language, isStargazing, pickingSpot, cabinRiding, filterPlaceIds]);

  // Jugador: moverlo, seguirlo con la cámara y descubrir lugares cercanos.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || status !== 'ready') return;
    engine.setPlayer(position);
    if (!position) return;
    // Mientras se marca la ubicación de un puesto (#173), la cámara queda libre para buscarlo;
    // al terminar, vuelve al jugador.
    if (!pickingSpot) {
      engine.jumpTo({
        lat: position.lat,
        lng: position.lng,
        altitude: FOLLOW_ALTITUDE,
        range: 260,
        tilt: 62,
        heading: position.heading,
      });
    }
    const found = placePois.find(
      (p) => p.placeId && !collection[p.placeId] && distanceMeters(position, p) <= DISCOVER_RADIUS_M,
    );
    if (found?.placeId) {
      discover(found.placeId);
      setToast(t.view3dDiscovered.replace('{name}', found.title[language]));
    }
    // Regresar a un lugar ya descubierto también cuenta para los paseos de la mascota
    // (recordPlaceVisit no repite el mismo lugar en 30 min).
    const revisited = placePois.find(
      (p) => p.placeId && collection[p.placeId] && distanceMeters(position, p) <= DISCOVER_RADIUS_M,
    );
    if (revisited?.placeId) recordPlaceVisit(revisited.placeId);
    const heard = pois.find(
      (p) => p.nearbyNotice && !announcedRef.current.has(p.id) && distanceMeters(position, p) <= DISCOVER_RADIUS_M,
    );
    if (heard) {
      announcedRef.current.add(heard.id);
      setNearby(heard);
    }
    if (meteor?.placeId && season && distanceMeters(position, meteor) <= DISCOVER_RADIUS_M) {
      recordLegendary(meteor.placeId, season.id);
      setMeteorFound(true);
      setMeteorCard(true);
    }
    if (season?.race && !raceMissionDone && distanceMeters(position, BANDERAZO) <= DISCOVER_RADIUS_M) {
      setRaceMissionDone(true);
      if (awardSeasonBadge(BANDERA_A_CUADROS)) {
        recordLegendary('catedral-zacatecas', season.id);
        setRaceBadgeCard(true);
      }
    }
  }, [position, status, placePois, pois, collection, discover, t, language, meteor, season, raceMissionDone, pickingSpot]);

  // Premio al pasar por un lugar (#313): cuenta una vez por lugar, aunque se reinicie la colección.
  useEffect(() => {
    if (!position || status !== 'ready' || !isExploring || pickingSpot || prize) return;
    for (const p of PRIZES) {
      if (distanceMeters(position, p) > DISCOVER_RADIUS_M) continue;
      if (awardPrize(p.id)) {
        setPrize(p);
        break;
      }
    }
  }, [position, status, isExploring, pickingSpot, prize]);

  // PROTO: `?premio=<lugar>` muestra ese premio al cargar, para probar la animación sin caminar.
  useEffect(() => {
    if (status !== 'ready') return;
    const id = new URLSearchParams(window.location.search).get('premio');
    const p = id ? PRIZES.find((x) => x.id === id) : null;
    if (p) {
      awardPrize(p.id);
      setPrize(p);
    }
  }, [status]);

  useEffect(() => {
    if (!nearby) return;
    const id = setTimeout(() => setNearby(null), 8000);
    return () => clearTimeout(id);
  }, [nearby]);

  useEffect(() => {
    if (!isExploring) setNearby(null);
  }, [isExploring]);

  // Avisos de App: se muestran con la ciudad lista, una vez cada uno (p. ej. «liga rota» al abrir).
  const flashShownRef = useRef(0);
  useEffect(() => {
    if (!flash || status !== 'ready' || flashShownRef.current === flash.at) return;
    flashShownRef.current = flash.at;
    setToast(flash.text);
  }, [flash, status]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(id);
  }, [toast]);

  const stopTour = useCallback(() => {
    tourRunRef.current++;
    dropFocus();
    engineRef.current?.stop();
    engineRef.current?.setRoute(null);
    setIsTouring(false);
    setTourStep(null);
  }, []);

  const playTour = useCallback(
    async (tour: Tour) => {
      const engine = engineRef.current;
      if (!engine) return;
      const run = ++tourRunRef.current;
      const isCurrent = () => tourRunRef.current === run;
      dropFocus();
      engine.setSkyView?.(false);
      setIsStargazing(false);
      setSelected(null);
      setAskPlace(null);
      setIsTouring(true);
      engine.setRoute(tour.stops.map((s) => ({ lat: s.camera.lat, lng: s.camera.lng })));

      for (const [index, stop] of tour.stops.entries()) {
        setTourStep({ tour, index });
        await engine.flyTo(stop.camera, FLIGHT_MILLIS);
        if (!isCurrent()) return;
        await wait(stop.holdMillis);
        if (!isCurrent()) return;
      }
      const last = tour.stops[tour.stops.length - 1];
      if (last) await engine.orbit(last.camera, 8000);
      if (!isCurrent()) return;
      await engine.flyTo(ZACATECAS_3D_HOME, FLIGHT_MILLIS);
      if (!isCurrent()) return;
      engine.setRoute(null);
      setTourStep(null);
      setIsTouring(false);
    },
    [],
  );

  // Se avisa al motor en el momento: si se espera al efecto, deshacer la vista del cielo frenaría un vuelo recién empezado.
  const setStargazing = (on: boolean) => {
    if (on) dropFocus();
    engineRef.current?.setSkyView?.(on);
    setIsStargazing(on);
  };

  const toggleExplore = () => {
    setStargazing(false);
    stopTour();
    setSelected(null);
    setAskPlace(null);
    // Activar la ubicación pasa la primera vez por la hoja de privacidad (#97); apagarla, no.
    if (isExploring) setIsExploring(false);
    else privacy.gate('ubicacion', () => setIsExploring(true));
  };

  // «Empezar» de «Arma tu paseo» (#167): ya pasó la hoja de privacidad; aquí solo se entra a Explorar.
  useEffect(() => {
    if (!exploreRequest || status !== 'ready') return;
    onExploreHandled?.();
    if (!isExploring) toggleExplore();
  }, [exploreRequest, status]);

  const fallbackText: Record<FallbackReason, string> = {
    denied: t.view3dFallbackDenied,
    far: t.view3dFallbackFar,
    unavailable: t.view3dFallbackUnavailable,
    forced: t.view3dFallbackForced,
  };
  const sourceText = position
    ? { gps: t.view3dSourceGps, simulated: t.view3dSourceSimulated, manual: t.view3dSourceManual }[position.source]
    : null;

  const goHome = () => {
    if (plan) {
      if (planCam) void engineRef.current?.flyTo(planCam, 2500);
      return;
    }
    setStargazing(false);
    setIsExploring(false);
    stopTour();
    void engineRef.current?.flyTo(cityHomeCamera(ZACATECAS_3D_HOME, mobileCity), 2500);
  };

  const selectedPlace = selected?.placeId
    ? ZACATECAS_PLACES.find((p) => p.id === selected.placeId)
    : undefined;
  const tour = tours.find((x) => x.id === tourId) ?? tours[0];
  // Pista de juego: el lugar sin descubrir más cercano, si está a menos de NEAREST_HINT_M.
  const nearestPlace = useMemo(() => {
    if (!isExploring || !position) return null;
    let best: { poi: ScenePoi; meters: number } | null = null;
    for (const poi of placePois) {
      if (!poi.placeId || collection[poi.placeId]) continue;
      const meters = distanceMeters(position, poi);
      if (meters <= NEAREST_HINT_M && (!best || meters < best.meters)) best = { poi, meters };
    }
    return best;
  }, [isExploring, position, placePois, collection]);
  const glassSolid = useGlassFallback(status === 'ready');
  // Tarjeta de la mascota (#112): a la vista en la ciudad libre; se guarda cuando otro modo usa la parte de abajo.
  const showPetCard =
    status === 'ready' && !plan && !selected && !askPlace && !isTouring && !isExploring && !isStargazing && !pickingSpot && !vendorOpen && !cabinRiding &&
    !menuOpen && !meteorCard;
  /** Abre la ficha de un lugar del catálogo y acerca la cámara (Mina El Edén desde el menú). */
  const openPlace = (placeId: string) => {
    const poi = placePois.find((p) => p.placeId === placeId);
    if (!poi) return;
    dropFocus();
    setSelected(poi);
    void engineRef.current?.flyTo(
      { lat: poi.lat, lng: poi.lng, altitude: ZACATECAS_3D_HOME.altitude, range: 700, tilt: 55, heading: ZACATECAS_3D_HOME.heading },
      2000,
    );
  };

  const menuItems: RadialNode[] = [
    {
      id: 'attractions',
      label: t.menuAttractions,
      icon: Landmark,
      children: [
        {
          id: 'cable',
          label: t.menuCable,
          icon: CableCar,
          card: (close) => <CableRideCard engine={engineRef.current} language={language} onDone={close} />,
        },
        {
          id: 'train',
          label: t.menuTrain,
          icon: TrainFront,
          // Trenes en la ciudad (#361): pedir el tren de carga o el trenecito, y los ajustes del tren.
          card: (close) => <TrainsCard engine={engineRef.current} language={language} onDone={close} />,
        },
        { id: 'mine', label: placeName('mina-el-eden', language), icon: Pickaxe, action: () => openPlace('mina-el-eden') },
      ],
    },
    {
      id: 'sky',
      label: t.menuSky,
      icon: Sparkles,
      disabled: !canStargaze,
      hint: canStargaze ? undefined : t.menuSkyHint,
      action: () => {
        setSelected(null);
        setStargazing(true);
      },
    },
    {
      id: 'stand',
      label: t.vendorFormOpen,
      icon: Store,
      action: () => {
        // Si un edificio va en vuelo sin tarjeta todavía, cerrar no cambia `selected`: se suelta aquí (#334).
        dropFocus();
        setSelected(null);
        setVendorOpen(true);
      },
    },
    {
      id: 'walk',
      label: t.menuWalk,
      icon: Footprints,
      children: [
        ...tours.map((x) => ({
          id: `tour-${x.id}`,
          label: x.title[language],
          icon: Route,
          action: () => {
            setTourId(x.id);
            void playTour(x);
          },
        })),
        { id: 'on-foot', label: t.menuOnFoot, icon: Footprints, action: toggleExplore },
      ],
    },
    {
      id: 'collection',
      label: t.view3dCollection,
      icon: Trophy,
      card: () => <CollectionCard found={discoveredCount} total={placePois.length} onReset={reset} language={language} />,
    },
  ];

  const nearbyPhotos = useMemo(() => {
    const ids = new Set(nearbyPhotoIds);
    return allPhotos.filter((p) => ids.has(p.id));
  }, [nearbyPhotoIds, allPhotos]);
  // Avisos que antes iban encima de la ciudad (#309). El id cambia con la temporada para que una nueva sí salga.
  const notices = useMemo<Notice[]>(() => {
    const list: Notice[] = [];
    if (season?.race && !raceMissionDone) {
      list.push({
        id: `mision-${season.id}`, icon: '🏁', label: t.noticeMission, accent: '#DC2626',
        body: (
          <>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#DC2626]">{t.view3dMissionToday}</p>
            <p className="mt-1">{PANAMERICANA_TEXT.mission[language]}</p>
            <a href={PANAMERICANA_SOURCE_URL} target="_blank" rel="noreferrer" className="mt-1 inline-block text-[10px] text-stone-500 underline">
              {t.view3dSource}: Gobierno de Zacatecas
            </a>
          </>
        ),
      });
    }
    if (season && !isExploring) {
      list.push({
        id: `temporada-${season.id}`, icon: '✦', label: season.name[language], accent: season.accent,
        body: (
          <p>
            <b>{season.name[language]}</b> · {season.dateLabel[language]}
            {season.provisional && <span className="text-stone-500"> ({t.view3dSeasonUnconfirmed})</span>}
          </p>
        ),
      });
    }
    if (resumePlan && !isExploring) {
      list.push({
        id: `plan-${resumePlan.id}`, icon: '📍', label: t.noticeLastPlan, accent: '#9A3412',
        body: (
          <>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#9A3412]">{t.noticeLastPlan}</p>
            <p className="mt-1 font-semibold">{resumePlan.title[language]}</p>
            <button type="button" onClick={() => onResumePlan?.()}
              className="mt-2 h-7 px-3 rounded-full bg-[#9A3412] text-white text-[11px] font-semibold cursor-pointer hover:bg-[#7C2D12]">
              {t.planResume}
            </button>
          </>
        ),
      });
    }
    if (engineId === 'three' && !apiKey && !engineFallback && !isExploring) {
      list.push({ id: 'ciudad-estilizada', icon: 'ⓘ', label: t.noticeStylized, accent: '#78716C', body: <p>{t.view3dNoKeyBody}</p> });
    }
    return list;
  }, [season, raceMissionDone, isExploring, engineId, apiKey, engineFallback, language, t, resumePlan, onResumePlan]);
  const photo = photos[photoIndex];
  const stepPhoto = (delta: number) =>
    setPhotoIndex((i) => (i + delta + photos.length) % photos.length);

  // Portada optimizada por separado: no estira la miniatura ni descarga la foto del visor.
  const catedralCover = photos[0];
  const hasEditorialCover = catedralCover?.id === 'catedral-zacatecas-1' &&
    catedralCover.sourceUrl === 'https://commons.wikimedia.org/wiki/File:Fachada_Frontal_de_la_Catedral_de_Zacatecas,_Zac.jpg';
  const [failedCovers, setFailedCovers] = useState<string[]>([]);
  const catedralCoverSrc = [hasEditorialCover ? '/photos/places/catedral-zacatecas-1-cover.webp' : '', catedralCover?.thumbUrl]
    .find((src): src is string => !!src && !failedCovers.includes(src));
  const placeAskButton = selectedPlace ? (
    <button
      type="button"
      onClick={() => {
        setAskPlace(selectedPlace);
        setSelected(null);
      }}
      className="mt-1.5 min-h-11 shrink-0 focus-visible:outline-2 flex w-full items-center justify-center gap-2 px-3 py-2 text-sm font-semibold text-white bg-[#9A3412] rounded-full hover:bg-[#78350F] cursor-pointer"
    >
      <MessageCircle className="size-4 shrink-0" aria-hidden="true" />
      {t.view3dAsk}
    </button>
  ) : null;
  const placeSheetExtra = selected ? (
    <>
      {selected.summary &&
        (selected.kind === 'vendor' ? (
          <blockquote className="mt-2 pl-2 border-l-[3px] border-pink-200 font-serif italic font-semibold text-xs leading-relaxed text-stone-700">
            {selected.summary[language]}
          </blockquote>
        ) : (
          <p className="mt-2 text-xs leading-relaxed text-stone-700">{selected.summary[language]}</p>
        ))}
      {selected.note && (
        <p className="mt-2 flex items-center gap-1.5 text-[11px] text-stone-500">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          {selected.note[language]}
        </p>
      )}
      {/* #264, #275: el teleférico suma horario, cifras y tarifas con fuente, sin repetir título ni horario. */}
      {selected.id === 'place:teleferico-zacatecas' && (
        <CableCarCard language={language} showActions={false} embedded className="mt-3"
          now={forcedZacatecasDate(window.location.search, import.meta.env.DEV) ?? undefined} />
      )}
      {selectedPlace && (
        <>
          {!catedralSheet && selected.id !== 'place:teleferico-zacatecas' && (
            <p className="mt-2 flex items-center gap-1.5 text-[11px] text-stone-500">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              {selectedPlace.schedule}
            </p>
          )}
          {/* Reportar afluencia y recomendar (#174) */}
          <PlaceReport place={selectedPlace} language={language} />
        </>
      )}
      {selected.placeId && (
        <button
          type="button"
          onClick={() => setProposePlaceId(selected.placeId ?? null)}
          className="mt-2 flex w-full min-h-11 items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#9A3412] hover:bg-stone-200/60 rounded-full cursor-pointer"
        >
          <Camera className="w-4 h-4" />
          {t.view3dProposePhoto}
        </button>
      )}
      {/* Crédito de la maqueta del edificio elegido (#334), tal como viene en monumentos.json */}
      {focus?.poiId === selected.id && focus.model && (
        <p data-testid="model-credit" className="mt-3 flex items-center gap-1.5 border-t border-stone-200 pt-2 text-[10px] text-stone-500">
          <Box className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          {t.view3dModelCredit.replace('{author}', focus.model.author).replace('{license}', focus.model.license)}
        </p>
      )}
    </>
  ) : null;

  return (
    <div
      className="relative h-dvh w-full overflow-hidden bg-stone-900 text-stone-900"
      // Vidrio (#308): más opaco de noche y casi sólido si el fps cae de 30.
      data-scene-tone={timeOfDay === 'night' || isStargazing ? 'dark' : undefined}
      data-glass={glassSolid ? 'solid' : undefined}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !mobileFiltersOpen || event.defaultPrevented) return;
        event.preventDefault();
        closeMobileFilters();
      }}
      style={{ '--pet-card-h': `${petCardHeight}px` } as React.CSSProperties}
    >
      {/* isolate: las etiquetas CSS2D de three.js traen z-index propio y no deben tapar la UI. */}
      <div ref={containerRef} className="absolute inset-0 isolate" data-mobile-map-credits={mobileMapCredits || undefined} />
      {status === 'ready' && <ReleaseDrop target={containerRef.current} />}
      {/* Ayuda de gestos de la primera visita (#293): con la ciudad ya pintada y libre. Solo la ciudad
          estilizada: Google 3D y Cesium traen otros gestos. */}
      <GestureHelp
        active={engineId === 'three' && status === 'ready' && timings.readyMs !== null && !covered && !catedralSheet && !isExploring && !isTouring && !cabinRiding && !isStargazing && !pickingSpot}
        language={language}
      />
      {/* Avisos del tren y del teleférico: ocultos mientras se marca un puesto (#173), para no tapar el mapa; ocultar la cabina también la baja. */}
      {engineId === 'three' && status === 'ready' && (
        <div className={`absolute left-3 right-3 max-md:right-16 top-36 z-20 mx-auto grid max-h-[calc(100%_-_20rem)] max-w-sm gap-2 overflow-y-auto ${mobileCity && mobileFiltersOpen && showFilters && !catedralSheet ? 'invisible' : ''} ${cabinRiding ? 'max-md:top-auto max-md:bottom-12' : ''}`}>
          <div className={`contents ${rideHide}`}>
            <FreightNotice inline settings={false} engine={engineRef.current} language={language} hidden={Boolean(askPlace || selected || isTouring || isExploring || isStargazing || pickingSpot || vendorOpen)} />
          </div>
          <CableCabinView boardButton={false} engine={engineRef.current} language={language} frameContainer={containerRef.current} onRidingChange={setCabinRiding}
            hidden={Boolean(askPlace || selected || isTouring || isExploring || isStargazing || pickingSpot || vendorOpen)} />
        </div>
      )}
      {/* Tren pedido desde la rueda (#361): cuenta arriba y hoja abajo, fuera de la columna de avisos. */}
      {engineId === 'three' && status === 'ready' && (
        <FreightSummonView engine={engineRef.current} language={language}
          hidden={Boolean(askPlace || selected || isTouring || isExploring || isStargazing || pickingSpot || vendorOpen || cabinRiding)} />
      )}
      {season && status === 'ready' && <SeasonOverlay season={season} tintNight={engineId !== 'three' && timeOfDay === 'night'} />}

      {/* Avisos en chips del borde inferior (#309): temporada, misión y ciudad estilizada; en celular, las fotos cerca. */}
      {status === 'ready' && !plan && !selected && !askPlace && !isTouring && !isStargazing && !pickingSpot && !vendorOpen && !cabinRiding && !activeIntent && (
        <NoticeChips
          notices={notices}
          photoCount={isPhone && !isExploring ? nearbyPhotos.length : 0}
          photoLabel={t.noticePhotosNearby}
          onOpenPhotos={() => nearbyPhotos[0] && setViewer({ placeId: nearbyPhotos[0].placeId, photos: nearbyPhotos, index: 0 })}
          closeLabel={t.view3dClose}
          // Con la tarjeta de la mascota (#112): encima de ella en celular y a su lado en pantallas anchas.
          className={
            isExploring ? 'bottom-52 md:bottom-24' : showPetCard && !mobileCity ? 'max-md:bottom-[calc(var(--pet-card-h)_+_2.75rem)] md:left-[24rem]' : ''
          }
        />
      )}

      {/* Tarjeta de la mascota (#112): deja libres el botón de la rueda (#310) y los controles de #292. */}
      {showPetCard && !mobileCity && (
        <PetCard
          language={language}
          tours={tours}
          firstTourId={tour?.id}
          onTour={() => tour && void playTour(tour)}
          onExplore={toggleExplore}
          gate={privacy.gate}
          onHeight={setPetCardHeight}
          onBuildPlan={onBuildPlan ? () => onBuildPlan(isExploring && position ? { lat: position.lat, lng: position.lng } : null) : undefined}
          className="absolute bottom-9 left-3 right-20 z-10 md:bottom-5 md:left-4 md:right-auto md:w-[22rem]"
        />
      )}

      {/* Barra superior */}
      <div className="absolute top-0 inset-x-0 z-10 flex items-center justify-between gap-2 p-3 md:p-4 pointer-events-none">
        {!mobileCity && (
          <div className="pointer-events-auto flex items-center gap-2 py-1.5 pl-1.5 pr-3 glass rounded-full">
            <span className="grid h-6 w-6 place-items-center rounded-[8px] bg-cantera text-sobre-cantera text-[13px] font-extrabold leading-none" aria-hidden="true">
              Z
            </span>
            <span className="font-serif font-bold text-sm md:text-base">{t.view3d}</span>
          </div>
        )}
        <div className="ml-auto flex items-center gap-2">
          {/* Tu puesto y Mirar el cielo viven en el menú radial (#310). */}
          <button
            onClick={onToggleLanguage}
            className="pointer-events-auto flex items-center gap-1.5 px-3 py-2 text-xs font-semibold glass jelly rounded-full hover:bg-white/70 cursor-pointer"
            aria-label={t.toggleLanguage}
          >
            <Globe className="w-3.5 h-3.5 text-stone-500" />
            <span className="uppercase">{language}</span>
          </button>
          {onOpenAccount && (
            <AccountAvatarButton
              language={language}
              onClick={onOpenAccount}
              surface="pointer-events-auto glass jelly text-[#9A3412] hover:bg-white/70"
            />
          )}
        </div>
      </div>

      {/* En móvil el panel se abre bajo demanda; escritorio conserva la fila completa. */}
      {showFilters && !catedralSheet && (mobileCity ? (
        <div className="absolute left-3 right-3 top-14 z-20 pointer-events-none">
          <div className="flex max-w-full flex-wrap items-center gap-1.5">
            <button
              ref={mobileFiltersButtonRef}
              type="button"
              aria-controls={`${mobileFiltersId} ${mobileControlOptionsId}`}
              aria-expanded={mobileFiltersOpen}
              onClick={() => setMobileFiltersOpen((open) => !open)}
              className={`pointer-events-auto flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-xs font-bold shadow-sm transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9A3412] ${activeIntent ? 'border-[#B4462C] bg-[#FBE7DF] text-[#7C2D12]' : `${mobileFiltersOpen ? 'border-[#9A3412]' : 'border-[#E9E4DC]'} bg-[#FAF8F5] text-[#1A1715]`}`}
            >
              <SlidersHorizontal className="size-4" aria-hidden="true" />
              {t.filterMenu}{activeIntent && ` · ${t[`filter_${activeIntent}`]}`}
            </button>
            {showPetCard && onBuildPlan && (
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => { setMobileFiltersOpen(false); onBuildPlan(null); }}
                className="pointer-events-auto flex min-h-11 items-center gap-1.5 glass rounded-full px-3 text-xs font-bold text-stone-900 focus-visible:outline-2"
              >
                <Route className="size-4" aria-hidden="true" />
                {t.view3dWalksShort}
              </button>
            )}
            <div className="pointer-events-auto">
              <PlatabusRoutesChip language={language} active={busRoutes.length > 0} onOpen={() => { setMobileFiltersOpen(false); setBusRoutesOpen(true); }} />
            </div>
            <div className="pointer-events-auto">
              <TodayChip language={language} agenda={agenda} onOpen={() => { setMobileFiltersOpen(false); setTodayOpen(true); }} />
            </div>
          </div>
          <div id={mobileFiltersId} hidden={!mobileFiltersOpen} className="absolute left-0 top-full mt-1.5 w-max max-w-full rounded-2xl border border-[#E9E4DC] bg-[#FAF8F5] p-1.5 shadow-md pointer-events-auto">
            {mobileFiltersOpen && (
              <IntentFilterChips
                language={language}
                filters={INTENT_FILTERS.filter((f) => f !== 'hoy')}
                active={activeIntent}
                onChange={(next) => {
                  changeIntent(next);
                  closeMobileFilters();
                }}
                steady
                className="!max-w-full flex-wrap"
              />
            )}
          </div>
        </div>
      ) : (
        <IntentFilterChips
          language={language}
          filters={INTENT_FILTERS.filter((f) => f !== 'hoy')}
          leading={
            <>
              <PlatabusRoutesChip language={language} active={busRoutes.length > 0} onOpen={() => setBusRoutesOpen(true)} />
              <TodayChip language={language} agenda={agenda} onOpen={() => setTodayOpen(true)} />
            </>
          }
          active={activeIntent}
          onChange={changeIntent}
          className="absolute left-3 top-14 z-10 md:left-4 md:top-[4.25rem]"
        />
      ))}
      {activeIntent && filtered && !selected && !askPlace && (
        <IntentFilterCard
          language={language}
          filter={activeIntent}
          total={filtered.matches.filter(inCity3d).length}
          inView={filterInView}
          todayEvents={(todayEvents ?? []).map((e) => e.name[language])}
          className="absolute bottom-9 left-3 right-20 z-10 md:bottom-5 md:left-4 md:right-auto md:w-[22rem]"
        />
      )}

      {busRoutesOpen && showFilters && (
        <Suspense fallback={null}>
          <PlatabusRoutesSheet
            open
            onClose={() => setBusRoutesOpen(false)}
            language={language}
            selected={busRoutes}
            onToggle={(code) => setBusRoutes((on) => (on.includes(code) ? [] : [code]))}
          />
        </Suspense>
      )}

      {agenda && (
        <TodaySheet
          open={todayOpen && showFilters}
          onClose={() => setTodayOpen(false)}
          language={language}
          agenda={agenda}
          now={new Date()}
          canSeeOnMap={(placeId) => scenePois.some((p) => p.kind === 'place' && p.placeId === placeId && inCity3d(p))}
          onSeeOnMap={(placeId) => {
            const poi = scenePois.find((p) => p.kind === 'place' && p.placeId === placeId);
            setTodayOpen(false);
            if (!poi) return;
            setIntent(null);
            setAskPlace(null);
            void selectPoi(poi);
          }}
          onAddToWalk={
            onBuildPlan
              ? (item) => {
                  setTodayOpen(false);
                  onBuildPlan(null, { placeId: item.event.placeId as string, name: item.event.name, townId: item.event.townId ?? null });
                }
              : undefined
          }
        />
      )}

      {/* Estados sin mapa */}
      {status !== 'ready' && (
        <div className="absolute inset-0 z-0 flex items-center justify-center p-6">
          <div className="max-w-sm text-center bg-[#FBF9F5] rounded-xl p-6 shadow-lg">
            {status === 'loading' && <p className="text-sm text-stone-600">{t.view3dLoading}</p>}
            {status === 'error' && (
              <>
                <h2 className="font-serif font-bold text-lg mb-2">{t.view3dErrorTitle}</h2>
                <p className="text-xs text-stone-500 font-mono break-words">{errorDetail}</p>
              </>
            )}
          </div>
        </div>
      )}

      {/* La ciudad estilizada es la vista normal (#127): el aviso solo sale si cayó desde Google o no hay llave. */}
      {engineId === 'three' && status === 'ready' && !isExploring && !isStargazing && !pickingSpot && engineFallback && (
        <div className={`absolute ${showFilters ? 'top-28' : 'top-16'} inset-x-3 md:inset-x-auto md:left-4 md:max-w-xs z-10 text-[11px] text-stone-800 glass rounded-2xl px-3 py-2 ${rideHide}`}>
          {engineFallback ? (
            <>
              {/* Si Google avisó un error de la llave o del proyecto, esa es la causa: después de ese aviso
                  la librería ya no crea marcadores y setPois falla con "reading 'keys'" (probado con 3.66). */}
              {keyErrorCode || !engineFailure ? t.view3dKeyRejected : t.view3dEngineFailed}
              {(keyErrorCode || engineFailure) && (
                <span className="block mt-1 font-mono text-stone-500 break-words">
                  {[keyErrorCode, engineFailure].filter(Boolean).join(' · ')}
                </span>
              )}
            </>
          ) : null}
        </div>
      )}

      {showStats && <SceneStats engine={engineId} mountMs={timings.mountMs} readyMs={timings.readyMs} />}

      {/* HUD de exploración */}
      {isExploring && !pickingSpot && (
        <div className="absolute top-16 inset-x-3 md:inset-x-auto md:left-4 md:w-72 z-10 glass rounded-2xl p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 font-semibold text-stone-800">
              <Trophy className="w-4 h-4 text-[#D97706]" />
              {t.view3dCollection}: {discoveredCount}/{placePois.length}
            </span>
            <button
              onClick={reset}
              className="p-1 text-stone-500 hover:text-stone-900 cursor-pointer"
              title={t.view3dResetCollection}
              aria-label={t.view3dResetCollection}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-stone-200 overflow-hidden">
            <div
              className="h-full bg-[#9A3412] transition-all"
              style={{ width: `${placePois.length ? (discoveredCount / placePois.length) * 100 : 0}%` }}
            />
          </div>
          {nearestPlace && (
            <p className="mt-2 flex items-center gap-1.5 font-semibold text-[#B45309]">
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              {t.view3dNearestPlace
                .replace('{name}', nearestPlace.poi.title[language])
                .replace('{m}', String(Math.round(nearestPlace.meters)))}
            </p>
          )}
          <p className="mt-2 text-stone-600">
            {position?.source === 'gps' && position.accuracy !== null && (
              <span className="mr-1.5 inline-flex items-center gap-1 px-1.5 py-px text-[10px] font-bold text-green-700 bg-green-100 rounded-full">
                GPS ±{Math.round(position.accuracy)} m
              </span>
            )}
            {sourceText && <span className="font-semibold text-stone-800">{sourceText}. </span>}
            {fallbackReason && !isManual && fallbackText[fallbackReason]} {t.view3dTapToMove}
          </p>
          <div className="mt-2 flex items-center gap-1.5" role="radiogroup" aria-label={t.view3dAvatar}>
            <span className="text-stone-500">{t.view3dAvatar}:</span>
            {AVATARS.map((id) => (
              <button
                key={id}
                role="radio"
                aria-checked={avatar === id}
                onClick={() => setAvatar(id)}
                className={`px-2 py-0.5 rounded-full border cursor-pointer ${
                  avatar === id
                    ? 'bg-[#9A3412] border-[#9A3412] text-white'
                    : 'bg-white border-stone-300 text-stone-700 hover:border-stone-400'
                }`}
              >
                {t[`view3dAvatar_${id}`]}
              </button>
            ))}
          </div>
          {TOGGLEABLE_LAYERS.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="flex items-center gap-1 text-stone-500">
                <Layers className="w-3.5 h-3.5" />
                {t.view3dLayers}:
              </span>
              {TOGGLEABLE_LAYERS.map((layer) => (
                <button
                  key={layer.id}
                  role="switch"
                  aria-checked={enabledLayers.has(layer.id)}
                  onClick={() => toggleLayer(layer.id)}
                  className={`px-2 py-0.5 rounded-full border cursor-pointer ${
                    enabledLayers.has(layer.id)
                      ? 'bg-[#7C3AED] border-[#7C3AED] text-white'
                      : 'bg-white border-stone-300 text-stone-700 hover:border-stone-400'
                  }`}
                >
                  {layer.label[language]}
                </button>
              ))}
            </div>
          )}
          {isManual && (
            <button
              onClick={resume}
              className="mt-2 flex items-center gap-1.5 font-semibold text-[#9A3412] hover:underline cursor-pointer"
            >
              <LocateFixed className="w-3.5 h-3.5" />
              {t.view3dResume}
            </button>
          )}
        </div>
      )}

      {/* Aviso al acercarse a un puesto de la vida de calle (#51) */}
      {nearby?.nearbyNotice && isExploring && !selected && (
        <div className="absolute inset-x-3 bottom-52 md:inset-x-auto md:left-4 md:bottom-24 md:w-80 z-10 flex items-center gap-3 bg-[#FBF9F5] border-2 border-[#E4007C] rounded-xl shadow-lg p-3">
          <span className="grid place-items-center w-10 h-10 shrink-0 rounded-full bg-[#FCE7F3] text-xl motion-safe:animate-pulse">
            {nearby.icon ?? '📍'}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-stone-900">
              {t.view3dNearby.replace('{name}', nearby.title[language])}
            </p>
            <p className="mt-0.5 text-[11px] italic leading-snug text-stone-600 line-clamp-2">
              «{nearby.nearbyNotice[language]}»
            </p>
          </div>
          <button
            onClick={() => {
              setSelected(nearby);
              setNearby(null);
            }}
            className="shrink-0 px-2.5 py-1.5 text-xs font-bold text-white bg-[#E4007C] rounded-lg cursor-pointer hover:bg-[#BE0068]"
          >
            {t.view3dNearbyOpen}
          </button>
        </div>
      )}

      {/* Hallazgo del meteorito legendario (#74) */}
      {meteorCard && season && (
        <div className="absolute inset-x-3 bottom-52 md:inset-x-auto md:left-4 md:bottom-24 md:w-80 z-20 bg-[#FBF9F5] border-2 border-[#4C1D95] rounded-xl shadow-lg p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#4C1D95]">{t.view3dMeteorKicker} · {season.name[language]}</p>
          </div>
          <p className="mt-1 flex items-center gap-2 text-sm font-bold text-stone-900">
            <span className="text-xl motion-safe:animate-bounce" aria-hidden="true">☄️</span>
            {t.view3dMeteorFound}
          </p>
          <p className="mt-1 text-[11px] leading-snug text-stone-600">{t.view3dMeteorFoundBody}</p>
          <button
            onClick={() => setMeteorCard(false)}
            className="mt-2 w-full px-2.5 py-1.5 text-xs font-bold text-white bg-[#4C1D95] rounded-lg cursor-pointer hover:bg-[#3B1673]"
          >
            {t.view3dClose}
          </button>
        </div>
      )}

      {/* Insignia de tiempo limitado al llegar al banderazo (#87) */}
      {raceBadgeCard && (
        <div className="absolute inset-0 z-30 grid place-items-center bg-stone-900/50 p-6">
          <div className="w-full max-w-xs bg-[#FBF9F5] rounded-2xl shadow-xl p-5 text-center">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#DC2626]">{t.view3dNewBadge}</p>
            </div>
            <span
              className="mx-auto mt-4 block w-24 h-24 rounded-full -rotate-6 shadow-[0_0_0_5px_#DC2626,0_0_0_9px_#FECACA]"
              style={{ background: 'repeating-conic-gradient(#1C1917 0 25%, #fff 0 50%) 0 0 / 24px 24px' }}
              aria-hidden="true"
            />
            <p className="mt-4 text-lg font-extrabold text-stone-900">{BANDERA_A_CUADROS.title[language]}</p>
            <p className="mt-1 text-xs text-stone-600">{BANDERA_A_CUADROS.detail[language]}</p>
            <div className="mt-3 rounded-xl bg-[#F5F3FF] border border-[#DDD6FE] p-2 text-xs">
              <p className="text-[9px] font-bold uppercase tracking-wider text-[#7C3AED]">{t.view3dSeasonResource}</p>
              <p className="font-bold text-stone-900">☄️ {t.view3dMeteorLegendary}</p>
            </div>
            <button
              onClick={() => setRaceBadgeCard(false)}
              className="mt-4 w-full px-3 py-2 text-sm font-bold text-white bg-[#DC2626] rounded-full cursor-pointer hover:bg-[#B91C1C]"
            >
              {t.view3dClose}
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div className="absolute inset-x-0 top-1/3 z-20 flex justify-center px-4 pointer-events-none">
          <p className="animate-bounce text-center text-sm md:text-base font-bold text-white bg-[#9A3412] rounded-full shadow-lg px-5 py-3">
            {toast}
          </p>
        </div>
      )}

      {/* Tarjeta del lugar */}
      {selected && !isTouring && (
        <div
          ref={cardRef}
          data-testid="map3d-place-sheet"
          className={`absolute inset-x-3 ${isExploring ? 'bottom-56 md:bottom-24 md:right-48' : catedralSheet ? 'bottom-8' : 'bottom-20 md:right-4'} md:inset-x-auto md:w-80 z-10 glass-sheet glass-tinted @container flex flex-col overflow-hidden p-2.5 max-h-[42dvh] md:max-h-[62dvh] ${selected.kind === 'vendor' ? 'border-t-4 border-t-[#E4007C]' : ''}`}
        >
          <div className="flex shrink-0 items-center justify-between gap-1 px-1">
              <div className="min-w-0 flex-1 py-1.5">
                {(selectedPlace?.categoryLabel || selected.subtitle || selected.kind === 'recommendation') && (
                  <div className={placeSheetRows} aria-hidden={placeSheetCompact || undefined}>
                    <div className="min-h-0 overflow-hidden">
                      <p className={`text-[11px] font-bold tracking-wide ${selected.kind === 'vendor' ? 'text-[#A21A63]' : 'text-[#7C2D12]'}`}>
                        {selected.subtitle?.[language] ?? selectedPlace?.categoryLabel?.[language] ?? t.view3dRecommended}
                      </p>
                    </div>
                  </div>
                )}
                <h3 className="font-serif text-lg leading-tight text-stone-900">
                  {selected.icon && !catedralSheet && <span className="mr-1">{selected.icon}</span>}
                  {selected.title[language]}
                </h3>
              </div>
              <button
                type="button"
                aria-label={placeDetailsOpen ? (catedralSheet ? t.view3dBackToModel : t.view3dCollapseDetails) : t.view3dOpenDetails}
                aria-expanded={placeDetailsOpen}
                aria-controls={placeDetailsId}
                onClick={() => {
                  setPlaceDetailsMounted(true);
                  setPlaceDetailsOpen((open) => !open);
                }}
                className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border border-stone-300/80 text-[#7C2D12] focus-visible:outline-2"
              >
                <ArrowUp
                  data-testid="place-details-arrow"
                  className={`size-4 motion-reduce:transition-none motion-safe:transition-[transform] ${placeSheetTiming}`}
                  style={{ transform: `rotate(${placeDetailsOpen ? 180 : 0}deg)` }}
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label={t.view3dClose}
                className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-stone-700 focus-visible:outline-2"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
          </div>
          <div id={placeDetailsId} className={placeSheetRows} aria-hidden={placeSheetCompact || undefined} inert={placeSheetCompact || undefined}>
            <div className="flex min-h-0 flex-col overflow-hidden">
              <div className="min-h-0 overflow-y-auto overscroll-contain px-1">
                {placeDetailsMounted && <>
          {catedralSheet && (
            <div>
              {selectedPlaceId && catedralCover && catedralCoverSrc && (
                <button
                  type="button"
                  aria-label={t.view3dViewerOpen}
                  onClick={() => setViewer({ placeId: selectedPlaceId, photos, index: 0 })}
                  data-testid="catedral-photo-cover"
                  className="relative mb-2 block h-[min(24cqw,96px)] min-h-16 w-full cursor-zoom-in overflow-hidden rounded-lg bg-stone-200 focus-visible:outline-2 focus-visible:outline-[#7C2D12]"
                >
                  <img
                    key={catedralCoverSrc}
                    src={catedralCoverSrc}
                    alt={catedralCover.caption[language]}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() => setFailedCovers((failed) => [...failed, catedralCoverSrc])}
                    className="h-full w-full object-cover"
                    style={hasEditorialCover ? { objectPosition: '50% 30%' } : undefined}
                  />
                  <span className="absolute bottom-1.5 right-1.5 rounded bg-stone-950/85 px-1.5 py-0.5 text-[11px] font-medium text-white">
                    {photos.length === 1 ? t.view3dCoverPhotoOne : t.view3dCoverPhotoMany.replace('{count}', String(photos.length))}
                  </span>
                </button>
              )}
              {selectedPlace && (
                <div className="space-y-1 text-xs leading-snug text-stone-700">
                  {selectedPlace.schedule && (
                    <p className="flex items-start gap-1.5">
                      <Clock className="size-4 shrink-0 text-[#9A3412]" aria-hidden="true" />
                      {selectedPlace.schedule}
                    </p>
                  )}
                  {selectedPlace.fee && (
                    <p className="flex items-start gap-1.5">
                      <Tag className="size-4 shrink-0 text-[#9A3412]" aria-hidden="true" />
                      {selectedPlace.fee}
                    </p>
                  )}
                  <p className="pt-1">{t.view3dCatedralHighlight}</p>
                </div>
              )}
            </div>
          )}
          {!catedralSheet && photo && (
            <figure className="mb-2">
              <div className="relative aspect-video overflow-hidden rounded-lg bg-stone-200">
                <button
                  type="button"
                  onClick={() => selected.placeId && setViewer({ placeId: selected.placeId, photos, index: photoIndex })}
                  aria-label={t.view3dViewerOpen}
                  className="block h-full w-full cursor-zoom-in"
                >
                  <img
                    key={photo.id}
                    src={photo.url}
                    alt={photo.caption[language]}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.style.visibility = 'hidden';
                    }}
                    className="h-full w-full object-cover"
                  />
                </button>
                {photos.length > 1 && (
                  <>
                    <button
                      onClick={() => stepPhoto(-1)}
                      className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-stone-900/60 text-white hover:bg-stone-900/80 cursor-pointer"
                      aria-label={t.view3dPhotoPrev}
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => stepPhoto(1)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-stone-900/60 text-white hover:bg-stone-900/80 cursor-pointer"
                      aria-label={t.view3dPhotoNext}
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <span className="absolute bottom-2 inset-x-0 flex justify-center gap-1" aria-hidden="true">
                      {photos.map((p, i) => (
                        <i key={p.id} className={`w-1.5 h-1.5 rounded-full ${i === photoIndex ? 'bg-white' : 'bg-white/55'}`} />
                      ))}
                    </span>
                  </>
                )}
              </div>
              <figcaption className="pt-1.5 text-[10px] leading-snug text-stone-500">
                {photo.caption[language]} ·{' '}
                <a href={photo.sourceUrl} target="_blank" rel="noreferrer" className="underline hover:text-stone-800">
                  {t.view3dPhotoBy.replace('{author}', photo.author).replace('{license}', photo.license)}
                </a>
                , Wikimedia Commons
              </figcaption>
            </figure>
          )}
          {!catedralSheet && selected.placeId && collection[selected.placeId] && (
            <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-bold text-green-700">
              <Check className="size-3" aria-hidden="true" />
              {t.view3dFound}
            </span>
          )}
          {catedralSheet ? (
            <details className="mt-2 border-t border-stone-200 px-1">
              <summary className="min-h-11 cursor-pointer py-3 text-xs font-bold text-[#7C2D12] focus-visible:outline-2">
                {t.view3dMoreDetails}
              </summary>
              {placeSheetExtra}
            </details>
          ) : placeSheetExtra}
                </>}
              </div>
              {placeDetailsMounted && placeAskButton}
            </div>
          </div>
        </div>
      )}

      {viewer && (
        <PhotoViewer
          photos={viewer.photos}
          startIndex={viewer.index}
          placeName={placeName(viewer.placeId, language)}
          placeNameOf={(p) => placeName(p.placeId, language)}
          language={language}
          onClose={() => setViewer(null)}
          onPropose={(placeId) => setProposePlaceId(placeId)}
        />
      )}
      {prize && !prize.major && <PrizeToast key={prize.id} prize={prize} language={language} onDone={() => setPrize(null)} />}
      {prize?.major && (
        <PrizeMoment
          key={prize.id}
          prize={prize}
          language={language}
          onWear={() => wearPrize(prize.id)}
          onClose={() => setPrize(null)}
        />
      )}
      {proposePlaceId && (
        <ProposePhotoSheet
          placeId={proposePlaceId}
          placeName={placeName(proposePlaceId, language)}
          language={language}
          onClose={() => setProposePlaceId(null)}
        />
      )}
      {/* Dar de alta un puesto (#173): al marcar la ubicación la hoja se esconde para tocar la ciudad. */}
      {pickingSpot && (
        <div
          className="absolute top-16 inset-x-3 md:inset-x-auto md:left-4 md:w-96 z-20 flex items-center gap-3 bg-[#FBF9F5] border-2 border-[#E4007C] rounded-xl shadow-lg p-3"
          role="status"
          data-testid="vendor-pick"
        >
          <MapPin className="w-5 h-5 shrink-0 text-[#E4007C] motion-safe:animate-bounce" />
          <p className="min-w-0 flex-1 text-xs font-bold text-stone-900">{t.vendorFormPickHint}</p>
          <button
            onClick={() => setPickingSpot(false)}
            className="shrink-0 px-2.5 py-1.5 text-xs font-bold text-stone-700 bg-white border border-stone-300 rounded-lg cursor-pointer hover:border-stone-500"
          >
            {t.vendorFormPickCancel}
          </button>
        </div>
      )}
      <VendorFormSheet
        open={vendorOpen && !pickingSpot}
        onClose={() => setVendorOpen(false)}
        language={language}
        draft={vendorDraft}
        onChange={updateVendorDraft}
        onPickSpot={() => {
          dropFocus();
          setSelected(null);
          setPickingSpot(true);
        }}
        onSent={() => {
          setVendorDraft(EMPTY_DRAFT);
          clearDraft();
        }}
      />

      {/* Asistente dentro del mapa (#43), acotado al lugar elegido */}
      {askPlace && (
        <MapAssistantSheet language={language} place={askPlace} onClose={() => setAskPlace(null)} />
      )}

      {/* Pad táctil del avatar (también WASD / flechas) */}
      {isExploring && status === 'ready' && (
        <div className="absolute right-3 bottom-24 z-10 grid grid-cols-3 gap-1.5 select-none">
          {(
            [
              ['forward', ArrowUp, 'col-start-2'],
              ['left', RotateCcw, 'col-start-1 row-start-2'],
              ['back', ArrowDown, 'col-start-2 row-start-2'],
              ['right', RotateCw, 'col-start-3 row-start-2'],
            ] as Array<[AvatarAction, typeof ArrowUp, string]>
          ).map(([action, Icon, place]) => (
            <PadButton key={action} className={place} onAct={() => act(action)} label={action}>
              <Icon className="w-5 h-5" />
            </PadButton>
          ))}
        </div>
      )}

      {/* Hoja del recorrido: elegir uno (#34) o seguir la parada en curso */}
      {status === 'ready' && !isExploring && !isStargazing && !selected && !askPlace && isTouring && tourStep && (
        <div className={`absolute inset-x-3 bottom-20 md:inset-x-auto md:left-1/2 md:-translate-x-1/2 md:w-[28rem] z-10 glass-sheet p-3 ${rideHide}`}>
          {tourStep ? (
            <>
              <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-[#9A3412]">
                <span>
                  {tourStep.tour.title[language]} · {t.view3dStopOf.replace('{i}', String(tourStep.index + 1)).replace('{n}', String(tourStep.tour.stops.length))}
                </span>
                <span className="truncate">{placeName(tourStep.tour.stops[tourStep.index]?.placeId, language)}</span>
              </div>
              <p className="mt-1.5 text-xs md:text-sm leading-relaxed text-stone-700">
                {tourStep.tour.stops[tourStep.index]?.caption[language]}
              </p>
              <div className="mt-2 h-1.5 rounded-full bg-stone-200 overflow-hidden">
                <div
                  className="h-full bg-[#9A3412] transition-all duration-700"
                  style={{ width: `${((tourStep.index + 1) / tourStep.tour.stops.length) * 100}%` }}
                />
              </div>
            </>
          ) : (
            <div className="flex gap-2 overflow-x-auto" role="radiogroup" aria-label={t.view3dTourPick}>
              {tours.map((x) => (
                <button
                  key={x.id}
                  role="radio"
                  aria-checked={x.id === tour?.id}
                  onClick={() => setTourId(x.id)}
                  className={`flex-1 min-w-[7.5rem] text-left px-2.5 py-1.5 rounded-xl border cursor-pointer ${
                    x.id === tour?.id ? 'border-[#9A3412] bg-[#FFF4EC]' : 'border-stone-200 bg-white hover:border-stone-300'
                  }`}
                >
                  <span className="block text-xs font-bold leading-tight text-stone-900">{x.title[language]}</span>
                  {x.season && (
                    <span className="mt-0.5 inline-block px-1 py-px text-[9px] font-bold uppercase text-white bg-[#D97706] rounded">
                      {t.view3dSeasonalTour}
                    </span>
                  )}
                  <span className="block text-[10px] text-stone-500">
                    {(x.stops.length === 1 ? t.view3dStopsCountOne : t.view3dStopsCount).replace('{n}', String(x.stops.length))}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Mirar el cielo: aviso de qué se ve y salida */}
      {isStargazing && (
        <div className="absolute top-16 inset-x-3 md:inset-x-auto md:left-4 md:w-80 z-10 bg-[#0B1022]/85 border border-[#1B2347] text-stone-100 rounded-xl shadow-lg p-3">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#BACEFF]">
            <Sparkles className="w-3.5 h-3.5" />
            {t.view3dSkyTitle}
          </p>
          <p className="mt-1 text-[11px] leading-snug text-stone-300">
            {zacatecasTimeOfDay(new Date()) === 'night' ? t.view3dSkyNow : t.view3dSkyTonight}
          </p>
          <p className="mt-1 text-[10px] text-stone-500">{t.view3dSource}: d3-celestial · XHIP (Hipparcos)</p>
        </div>
      )}

      {/* Controles del mapa (#292): brújula, volver al centro, vista 3D o de arriba, + y −. */}
      {status === 'ready' && !isStargazing && !isExploring && !isTouring && !pickingSpot && engineRef.current && (
        <MapControls
          engine={engineRef.current}
          onCenter={goHome}
          t={t}
          compact={mobileCity && !plan && !askPlace && !cabinRiding && !vendorOpen}
          hideTilt={mobileCity}
          centerInOptions={mobileCity && showFilters && !selected && !askPlace}
          optionsOpen={mobileFiltersOpen && showFilters && !catedralSheet}
          optionsId={mobileControlOptionsId}
          className={`${rideHide} ${(selected && !placeSheetCompact) || askPlace ? 'max-md:hidden' : ''}`}
        />
      )}

      {/* Menú radial (#310): las acciones sueltas en un solo botón; los controles de #292 se quedan al costado. */}
      {/* Plan en el mapa (#168): sus paradas y la salida; mientras dure, el menú radial se guarda. */}
      {status === 'ready' && plan && !selected && !askPlace && !cabinRiding && (
        <PlanSheet
          language={language}
          title={plan.title}
          stops={stops}
          onFocusStop={(stop) =>
            void engineRef.current?.flyTo(
              { ...ZACATECAS_3D_HOME, lat: stop.place.lat, lng: stop.place.lng, range: 450, tilt: 60 },
              2000,
            )
          }
          onExit={() => onExitPlan?.()}
          onShare={onSharePlan}
        />
      )}

      {status === 'ready' && !plan && !isTouring && !isExploring && !isStargazing && !pickingSpot && !cabinRiding && !askPlace && !vendorOpen && !catedralSheet && (
        <RadialMenu
          items={menuItems}
          labels={{ open: t.menuOpen, close: t.menuClose, menu: t.menuLabel, back: t.menuTrail }}
          onOpenChange={setMenuOpen}
        />
      )}
      {/* Cabina pedida desde la tarjeta del teleférico (#362): cuenta arriba y hoja «Solo mirar» / «Subir». */}
      {engineId === 'three' && status === 'ready' && (
        <CableCallView engine={engineRef.current} language={language}
          hidden={Boolean(askPlace || selected || isTouring || isExploring || isStargazing || pickingSpot || vendorOpen)} />
      )}

      {/* Controles */}
      {status === 'ready' && isStargazing && (
        <div className="absolute inset-x-0 bottom-0 z-10 flex justify-center gap-2 p-4">
          <button
            onClick={() => setStargazing(false)}
            className="flex items-center gap-2 px-3.5 py-3 text-sm font-semibold whitespace-nowrap text-stone-800 glass jelly rounded-full hover:bg-white/70 cursor-pointer"
          >
            <Home className="w-4 h-4 text-[#9A3412]" />
            {t.view3dSkyBack}
          </button>
        </div>
      )}
      {status === 'ready' && !isStargazing && (isTouring || isExploring) && (
        <div className={`absolute inset-x-0 bottom-0 z-10 flex justify-center gap-2 p-4 ${rideHide}`}>
          {isTouring ? (
            <button
              onClick={stopTour}
              className="flex items-center gap-2 px-3.5 py-3 text-sm font-semibold whitespace-nowrap text-white bg-stone-800 rounded-full shadow-lg hover:bg-stone-700 cursor-pointer"
            >
              <Square className="w-4 h-4" />
              {t.view3dStop}
            </button>
          ) : isExploring ? (
            <button
              onClick={toggleExplore}
              className="flex items-center gap-2 px-3.5 py-3 text-sm font-semibold whitespace-nowrap rounded-full shadow-lg cursor-pointer text-white bg-stone-800 hover:bg-stone-700"
            >
              <Footprints className="w-4 h-4" />
              {t.view3dExploreStop}
            </button>
          ) : null}
        </div>
      )}
      {privacy.sheet}
    </div>
  );
};

/** Inclinación por debajo de la cual la vista cuenta como «desde arriba» (grados). */
const TOP_VIEW_MAX_TILT = 20;
/** Inclinación de la vista 3D al salir de la vista de arriba, y de la vista de arriba (casi cenital, conserva el rumbo). */
const TILTED_VIEW_DEG = 55;
const TOP_VIEW_DEG = 2;
const ZOOM_STEP = 0.6;

/**
 * Pila de controles a la derecha (#292). Lleva su propio estado para que el giro de la cámara,
 * que llega en cada cuadro, no vuelva a pintar todo Map3DView.
 */
const MapControls: React.FC<{
  engine: SceneEngine;
  onCenter: () => void;
  t: (typeof TRANSLATIONS)[Language];
  className: string;
  compact?: boolean;
  hideTilt?: boolean;
  centerInOptions?: boolean;
  optionsOpen?: boolean;
  optionsId?: string;
}> = ({ engine, onCenter, t, className, compact, hideTilt, centerInOptions, optionsOpen, optionsId }) => {
  const [heading, setHeading] = useState(0);
  const [tilted, setTilted] = useState(true);
  useEffect(() => {
    if (!engine.onViewChange) return;
    engine.onViewChange((view) => {
      setHeading(Math.round(view.heading));
      setTilted(view.tilt >= TOP_VIEW_MAX_TILT);
    });
    return () => engine.onViewChange?.(() => {});
  }, [engine]);
  const adjust = engine.adjustView?.bind(engine);
  const button =
    'w-10 h-10 flex items-center justify-center rounded-2xl glass text-stone-800 hover:bg-white/70 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#9A3412]' + (hideTilt ? '' : ' jelly');
  const compass = adjust && (
    <button className={button} onClick={() => void adjust({ heading: 0 })} aria-label={t.view3dCompass} title={t.view3dCompass}>
      <Navigation2
        className="w-5 h-5 text-[#9A3412] fill-[#9A3412] transition-transform duration-75"
        style={{ transform: `rotate(${-heading}deg)` }}
        aria-hidden="true"
      />
    </button>
  );
  const zoomAndTilt = adjust && (
    <>
      {!hideTilt && <button
        className={`${button} text-xs font-extrabold ${tilted ? '!bg-[#9A3412] !text-white !border-[#9A3412]' : ''}`}
        onClick={() => void adjust({ tilt: tilted ? TOP_VIEW_DEG : TILTED_VIEW_DEG })}
        aria-pressed={tilted}
        aria-label={t.view3dTilt}
        title={t.view3dTilt}
      >
        3D
      </button>}
      <button className={button} onClick={() => void adjust({ rangeFactor: ZOOM_STEP })} aria-label={t.view3dZoomIn} title={t.view3dZoomIn}>
        <Plus className="w-5 h-5" aria-hidden="true" />
      </button>
      <button className={button} onClick={() => void adjust({ rangeFactor: 1 / ZOOM_STEP })} aria-label={t.view3dZoomOut} title={t.view3dZoomOut}>
        <Minus className="w-5 h-5" aria-hidden="true" />
      </button>
    </>
  );
  const center = (
    <button type="button" className={button} onClick={onCenter} aria-label={t.view3dCenter} title={t.view3dCenter}>
      <LocateFixed className="w-5 h-5" aria-hidden="true" />
    </button>
  );
  const disclosedCenter = compact && centerInOptions;
  return (
    <div
      role="toolbar"
      aria-orientation="vertical"
      aria-label={t.view3dMapControls}
      className={`absolute right-3 md:right-4 top-1/2 -translate-y-1/2 z-10 ${disclosedCenter && !optionsOpen ? 'hidden' : 'flex'} flex-col gap-1.5 select-none ${className}`}
    >
      {!compact && compass}
      {!disclosedCenter && center}
      {compact ? (
        <div id={optionsId} hidden={!optionsOpen} className={optionsOpen ? `flex flex-col gap-1.5 ${disclosedCenter ? '' : 'absolute right-0 top-full mt-1.5'}` : undefined}>
          {disclosedCenter && center}
          {compass}
          {zoomAndTilt}
        </div>
      ) : zoomAndTilt}
    </div>
  );
};

/** Botón del pad: repite mientras se mantiene presionado. */
const PadButton: React.FC<{
  onAct: () => void;
  label: string;
  className: string;
  children: React.ReactNode;
}> = ({ onAct, label, className, children }) => {
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);
  return (
    <button
      aria-label={label}
      className={`${className} w-12 h-12 flex items-center justify-center rounded-2xl glass jelly text-stone-800 touch-none cursor-pointer`}
      onPointerDown={() => {
        onAct();
        stop();
        timer.current = setInterval(onAct, 150);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
    >
      {children}
    </button>
  );
};

/** Si algo revienta dentro de la vista 3D, muestra un aviso con salida en vez de una pantalla en blanco. */
class Map3DErrorBoundary extends React.Component<{ children: React.ReactNode; language: Language }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[Map3DView] error de render', error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const t = TRANSLATIONS[this.props.language];
    const retryStylized = () => {
      const url = new URL(window.location.href);
      url.searchParams.set('engine', 'three');
      window.location.href = url.toString();
    };
    return (
      <div className="flex h-dvh w-full items-center justify-center bg-stone-900 p-6">
        <div className="max-w-sm text-center bg-[#FBF9F5] rounded-xl p-6 shadow-lg">
          <h2 className="font-serif font-bold text-lg mb-2">{t.view3dCrashTitle}</h2>
          <p className="text-xs text-stone-500 font-mono break-words">{error.message}</p>
          {/* Primeras líneas de la pila: para que una captura baste para diagnosticar. */}
          {error.stack && (
            <pre className="mt-2 max-h-24 overflow-auto text-left text-[10px] leading-tight text-stone-400 whitespace-pre-wrap break-all">
              {error.stack.split('\n').slice(0, 4).join('\n')}
            </pre>
          )}
          <div className="mt-4 flex flex-col gap-2">
            <button
              onClick={retryStylized}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#9A3412] rounded-full cursor-pointer hover:bg-[#78350F]"
            >
              {t.view3dCrashRetry}
            </button>
            <a href="#chat" className="text-sm text-stone-600 underline">
              {t.view3dBack}
            </a>
          </div>
        </div>
      </div>
    );
  }
}
