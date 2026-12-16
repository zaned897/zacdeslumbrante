import React, { useEffect, useId, useState } from 'react';
import { Zap } from 'lucide-react';
import type { Language } from '../../types';
import type { FreightState, FreightSummon, SceneEngine } from '../../types/scene3d';
import { TRANSLATIONS } from '../../data/i18n';
import { isTrenecitoRunning, trenecitoNextOpening } from '../../data/trains';
import { FreightNotice } from './FreightNotice';

const NO_SUMMON: FreightSummon = { arrivesIn: null, restFor: 0, active: false };

/** Estado de la fila (propuesta R1): maqueta, abierto o cerrado. */
const TONES = {
  sim: 'bg-amber-100/90 text-amber-800',
  ok: 'bg-green-100/85 text-green-800',
  off: 'bg-stone-200/85 text-stone-600',
} as const;

/** 105 s → «1:45». */
function clock(seconds: number): string {
  const s = Math.ceil(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const TrainRow: React.FC<{
  name: string;
  chip: string;
  tone: keyof typeof TONES;
  action: string;
  disabled: boolean;
  first?: boolean;
  onClick: () => void;
}> = ({ name, chip, tone, action, disabled, first = false, onClick }) => {
  const chipId = useId();
  return (
    <div className={`flex flex-col gap-1.5 py-2 ${first ? '' : 'border-t border-stone-900/10'}`}>
      <b className="font-serif text-sm leading-tight">{name}</b>
      <span id={chipId} className={`inline-flex items-center gap-1 self-start whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold ${TONES[tone]}`}>
        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
        {chip}
      </span>
      <button
        type="button"
        disabled={disabled}
        aria-describedby={chipId}
        onClick={onClick}
        className="flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-[#9A3412] px-3 py-2 text-xs font-bold text-white hover:bg-[#78350F] cursor-pointer disabled:cursor-not-allowed disabled:border disabled:border-dashed disabled:border-stone-400 disabled:bg-[#F5EFE6]/70 disabled:text-stone-600"
      >
        {!disabled && <Zap className="h-3.5 w-3.5" aria-hidden="true" />}
        {action}
      </button>
    </div>
  );
};

/**
 * Tarjeta «Trenes en la ciudad» del menú radial (#361, propuesta R1): pedir que pase el tren de carga
 * (maqueta sin horario, con 2 min de descanso tras cada pasada pedida) o que salga el trenecito de La
 * Encantada (solo en su horario, hora de Zacatecas). Cada botón apagado dice por qué. Abajo, plegados,
 * los ajustes del tren de maqueta.
 */
export const TrainsCard: React.FC<{ engine: SceneEngine | null; language: Language; onDone: () => void }> = ({
  engine,
  language,
  onDone,
}) => {
  const t = TRANSLATIONS[language];
  const read = () => ({
    state: (engine?.getFreightState?.() ?? 'unavailable') as FreightState,
    summon: engine?.getFreightSummon?.() ?? NO_SUMMON,
    now: new Date(),
  });
  const [info, setInfo] = useState(read);
  useEffect(() => {
    setInfo(read());
    const timer = window.setInterval(() => setInfo(read()), 250);
    return () => window.clearInterval(timer);
  }, [engine]);
  const [reducedMotion] = useState(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true);

  const { state, summon, now } = info;
  if (state === 'unavailable') return <p className="text-xs text-stone-600">{t.menuTrainNone}</p>;
  const reduced = reducedMotion || state === 'parked';

  const freightAction =
    state === 'disabled' ? t.trainsFreightOff
    : state === 'warning' ? t.trainsFreightComing
    : state === 'running' || state === 'following' ? t.trainsFreightPassing
    : summon.restFor > 0 ? t.trainsFreightRest.replace('{time}', clock(summon.restFor))
    : t.trainsFreightSummon;
  const freightReady = !reduced && state === 'waiting' && summon.restFor <= 0;

  const parkOpen = isTrenecitoRunning(now);
  const next = parkOpen ? null : trenecitoNextOpening(now);
  const weekdays = t.trainsWeekdays.split(',');
  const parkChip = parkOpen
    ? t.trainsParkOpen
    : next
      ? t.trainsParkClosed.replace('{day}', weekdays[next.weekday]).replace('{hour}', `${next.hour}:00`)
      : t.trainsParkOutside;

  return (
    <div className="flex flex-col text-stone-900">
      <p className="text-[10px] font-bold uppercase tracking-wider text-[#7C2D12]">{t.trainsTitle}</p>
      <TrainRow
        first
        name={t.trainsFreightName}
        chip={t.trainsFreightChip}
        tone="sim"
        action={freightAction}
        disabled={!freightReady}
        onClick={() => {
          if (engine?.summonFreight?.()) onDone();
        }}
      />
      <TrainRow
        name={t.trainsParkName}
        chip={parkChip}
        tone={parkOpen ? 'ok' : 'off'}
        action={parkOpen ? t.trainsParkSummon : t.trainsParkOutside}
        disabled={reduced || !parkOpen}
        onClick={() => {
          if (engine?.summonTrenecito?.()) onDone();
        }}
      />
      {reduced && <p className="pb-1 text-[11px] text-stone-600">{t.trainsReduced}</p>}
      <FreightNotice inline notices={false} settingsOpen={false} engine={engine} language={language} hidden={false} />
    </div>
  );
};
