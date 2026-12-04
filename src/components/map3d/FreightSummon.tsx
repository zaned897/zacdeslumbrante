import React, { useEffect, useState } from 'react';
import type { Language } from '../../types';
import type { FreightState, FreightSummon, SceneEngine } from '../../types/scene3d';
import { TRANSLATIONS } from '../../data/i18n';

const NO_SUMMON: FreightSummon = { arrivesIn: null, restFor: 0, active: false };

/**
 * Pasada pedida del tren de carga (#361, propuesta R1): un chip arriba con la cuenta hasta que la
 * locomotora pasa frente a la cámara, y una hoja con «Ver desde aquí» (la cámara se queda) o «Seguir al
 * tren» (el modo de siempre, que toma la cámara cuando sale). La pide la tarjeta «Trenes en la ciudad».
 */
export const FreightSummonView: React.FC<{ engine: SceneEngine | null; language: Language; hidden: boolean }> = ({
  engine,
  language,
  hidden,
}) => {
  const t = TRANSLATIONS[language];
  const [summon, setSummon] = useState<FreightSummon>(NO_SUMMON);
  const [state, setState] = useState<FreightState>('unavailable');
  const [sheet, setSheet] = useState(false);
  useEffect(() => {
    let wasActive = false;
    const read = () => {
      const next = engine?.getFreightSummon?.() ?? NO_SUMMON;
      // Una pasada nueva abre la hoja; cuando el tren termina de pasar, se cierra sola.
      if (next.active !== wasActive) setSheet(next.active);
      wasActive = next.active;
      setSummon(next);
      setState(engine?.getFreightState?.() ?? 'unavailable');
    };
    read();
    const timer = window.setInterval(read, 200);
    return () => window.clearInterval(timer);
  }, [engine]);

  if (hidden || !summon.active) return null;
  const seconds = summon.arrivesIn === null ? null : Math.ceil(summon.arrivesIn);
  const button = 'flex min-h-10 flex-1 items-center justify-center rounded-full px-3 py-2 text-xs font-bold cursor-pointer';
  return (
    <>
      {seconds !== null && state !== 'following' && (
        <div
          role="timer"
          className="absolute left-1/2 top-16 z-20 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full glass py-1.5 pl-1.5 pr-3 text-xs font-bold text-stone-900"
        >
          <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-full bg-[#9A3412] text-sm font-extrabold text-white shadow-[0_0_0_3px_rgba(154,52,18,.25)]">
            {seconds}
          </span>
          <span>
            {t.freightSummonArrives.replace('{s}', String(seconds))}
            <small className="block text-[10px] font-medium text-stone-600">{t.freightSummonNote}</small>
          </span>
        </div>
      )}
      {sheet && state !== 'following' && (
        <section
          aria-label={t.trainsFreightName}
          className="absolute inset-x-3 bottom-20 z-10 glass-sheet p-4 text-stone-900 md:inset-x-auto md:right-4 md:w-80"
        >
          <p className="flex justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-[#7C2D12]">
            <span>{t.trainsFreightName}</span>
            <span>{t.freightSummonModel}</span>
          </p>
          <p className="mt-1 text-xs text-stone-700">{t.freightSummonText}</p>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => setSheet(false)} className={`${button} border border-[#9A3412]/35 bg-white/70 text-[#7C2D12] hover:bg-white`}>
              {t.freightSummonHere}
            </button>
            <button
              type="button"
              onClick={() => {
                engine?.watchFreight?.(true);
                setSheet(false);
              }}
              className={`${button} bg-[#9A3412] text-white hover:bg-[#78350F]`}
            >
              {t.freightFollow}
            </button>
          </div>
        </section>
      )}
    </>
  );
};
