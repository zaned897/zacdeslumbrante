import React, { useEffect, useId, useState } from 'react';
import { CableCar, RotateCcw, Trophy, Zap } from 'lucide-react';
import type { Language } from '../../types';
import type { CabinState, SceneEngine } from '../../types/scene3d';
import { TRANSLATIONS } from '../../data/i18n';
import { DEFAULT_TELEFERICO_SCHEDULE, nextOpening } from '../../data/teleferico';

interface LineData {
  lengthM: number;
  tripSeconds: number;
}

let lineCache: LineData | null = null;

/** Largo y duración de la línea desde `public/data/teleferico.json` (con fuente), una sola vez. */
export function useCableLine(): LineData | null {
  const [line, setLine] = useState<LineData | null>(lineCache);
  useEffect(() => {
    if (lineCache) return;
    const controller = new AbortController();
    fetch('/data/teleferico.json', { signal: controller.signal })
      .then((r) => (r.ok ? (r.json() as Promise<{ line?: Partial<LineData> }>) : null))
      .then((data) => {
        const l = data?.line;
        if (typeof l?.lengthM === 'number' && typeof l.tripSeconds === 'number') {
          lineCache = { lengthM: l.lengthM, tripSeconds: l.tripSeconds };
          setLine(lineCache);
        }
      })
      .catch(() => {
        // Sin datos la tarjeta solo muestra el nombre de la línea.
      });
    return () => controller.abort();
  }, []);
  return line;
}

const IDLE: CabinState = { status: 'unavailable', riding: false, heightM: null };

/** Estado de la línea (propuesta R2): abierto o cerrado. */
const TONES = { ok: 'bg-green-100/85 text-green-800', off: 'bg-stone-200/85 text-stone-600' } as const;
const BUTTON =
  'flex min-h-10 items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold cursor-pointer disabled:cursor-not-allowed disabled:border disabled:border-dashed disabled:border-stone-400 disabled:bg-[#F5EFE6]/70 disabled:text-stone-600';

/**
 * Tarjeta del teleférico en el menú radial (#310, #362 propuesta R2): datos de la línea, si abre hoy
 * (horario de `src/data/teleferico.ts`, hora de Zacatecas), «Que pase una cabina» y «Subir y recorrer».
 * Fuera de horario o con movimiento reducido los dos se apagan y dicen por qué.
 */
export const CableRideCard: React.FC<{ engine: SceneEngine | null; language: Language; onDone: () => void }> = ({
  engine,
  language,
  onDone,
}) => {
  const t = TRANSLATIONS[language];
  const line = useCableLine();
  const chipId = useId();
  const read = () => ({ state: engine?.getCableCabinState?.() ?? IDLE, now: new Date() });
  const [info, setInfo] = useState(read);
  useEffect(() => {
    setInfo(read());
    const timer = window.setInterval(() => setInfo(read()), 500);
    return () => window.clearInterval(timer);
  }, [engine]);
  const { state, now } = info;
  const running = state.status === 'running';
  const calling = state.callIn !== null && state.callIn !== undefined;
  const when = nextOpening(now).label[language];
  const chip =
    state.status === 'closed'
      ? { text: t.cableClosedChip.replace('{when}', when.charAt(0).toLowerCase() + when.slice(1)), tone: 'off' as const }
      : state.status === 'unavailable'
        ? { text: t.menuCableUnavailable, tone: 'off' as const }
        : { text: t.cableOpenToday.replace('{open}', DEFAULT_TELEFERICO_SCHEDULE.open).replace('{close}', DEFAULT_TELEFERICO_SCHEDULE.close), tone: 'ok' as const };
  return (
    <div className="flex flex-col gap-1.5 text-stone-900">
      <p className="text-[10px] font-bold uppercase tracking-wider text-[#7C2D12]">{t.menuCableLine}</p>
      {line && (
        <h3 className="font-serif text-sm font-bold">
          {t.menuCableFacts.replace('{m}', String(line.lengthM)).replace('{min}', String(Math.round(line.tripSeconds / 60)))}
        </h3>
      )}
      <span id={chipId} className={`inline-flex items-center gap-1 self-start whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold ${TONES[chip.tone]}`}>
        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
        {chip.text}
      </span>
      {state.status === 'reduced' && <p className="text-[11px] text-stone-600">{t.cabinReduced}</p>}
      <button
        type="button"
        disabled={!running || calling}
        aria-describedby={chipId}
        onClick={() => {
          if (engine?.callCableCabin?.()) onDone();
        }}
        className={`mt-1 ${BUTTON} border border-[#9A3412]/35 bg-white/70 text-[#7C2D12] hover:bg-white`}
      >
        {running && !calling && <Zap className="h-4 w-4" aria-hidden="true" />}
        {calling ? t.cableCallLeaving : t.cableCall}
      </button>
      <button
        type="button"
        disabled={!running}
        aria-describedby={chipId}
        onClick={() => {
          // PROTO #362: hasta #363 «Subir y recorrer» sube como hoy, con las vistas Perfil / Desde arriba.
          engine?.rideCableCabin?.(true);
          onDone();
        }}
        className={`${BUTTON} bg-[#9A3412] text-white hover:bg-[#78350F]`}
      >
        {running && <CableCar className="h-4 w-4" aria-hidden="true" />}
        {t.cableRideTour}
      </button>
    </div>
  );
};

/** Tarjeta de la colección en el menú radial: avance y reiniciar. */
export const CollectionCard: React.FC<{ found: number; total: number; onReset: () => void; language: Language }> = ({
  found,
  total,
  onReset,
  language,
}) => {
  const t = TRANSLATIONS[language];
  return (
    <div className="flex flex-col gap-2 text-xs">
      <p className="flex items-center gap-1.5 font-semibold">
        <Trophy className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
        {t.view3dCollection}: {found}/{total}
      </p>
      <div className="h-1.5 overflow-hidden rounded-full bg-stone-200">
        <div className="h-full bg-[#9A3412]" style={{ width: `${total ? (found / total) * 100 : 0}%` }} />
      </div>
      <p className="text-[11px] text-stone-600">{t.menuCollectionHint}</p>
      <button
        type="button"
        onClick={onReset}
        className="flex items-center gap-1.5 self-start rounded-full px-2 py-1 font-semibold text-stone-600 hover:bg-stone-200/60 hover:text-stone-900 cursor-pointer"
      >
        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        {t.view3dResetCollection}
      </button>
    </div>
  );
};
