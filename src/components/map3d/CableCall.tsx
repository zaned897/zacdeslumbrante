import React, { useEffect, useState } from 'react';
import type { Language } from '../../types';
import type { CabinState, SceneEngine } from '../../types/scene3d';
import { TRANSLATIONS } from '../../data/i18n';
import { useCableLine } from './MenuCards';

const IDLE: CabinState = { status: 'unavailable', riding: false, heightM: null };

/**
 * Cabina pedida del teleférico (#362, propuesta R2): un chip arriba con la cuenta hasta que sale del
 * Grillo y una hoja con «Solo mirar» (las vistas Perfil / Desde arriba de #311, siguiendo a la cabina
 * pedida) o «Subir». La pide la tarjeta del teleférico del menú radial.
 */
export const CableCallView: React.FC<{ engine: SceneEngine | null; language: Language; hidden: boolean }> = ({
  engine,
  language,
  hidden,
}) => {
  const t = TRANSLATIONS[language];
  const line = useCableLine();
  const tripMs = (line?.tripSeconds ?? 130) * 1000;
  const [state, setState] = useState<CabinState>(IDLE);
  const [sheet, setSheet] = useState(false);
  useEffect(() => {
    let wasCalling = false;
    let departedAt = 0;
    const read = () => {
      const next = engine?.getCableCabinState?.() ?? IDLE;
      const calling = next.callIn !== null && next.callIn !== undefined;
      // Una cabina pedida abre la hoja; se cierra a bordo, fuera de horario o cuando la cabina llega a la Bufa.
      if (calling && !wasCalling) setSheet(true);
      if (wasCalling && !calling) departedAt = performance.now();
      if (next.riding || next.status !== 'running' || (departedAt && performance.now() - departedAt > tripMs)) {
        setSheet(false);
        departedAt = 0;
      }
      wasCalling = calling;
      setState(next);
    };
    read();
    const timer = window.setInterval(read, 200);
    return () => window.clearInterval(timer);
  }, [engine, tripMs]);

  if (hidden || state.riding) return null;
  const seconds = state.callIn === null || state.callIn === undefined ? null : Math.ceil(state.callIn);
  const button = 'flex min-h-10 flex-1 items-center justify-center rounded-full px-3 py-2 text-xs font-bold cursor-pointer';
  const ride = () => {
    engine?.rideCableCabin?.(true);
    setSheet(false);
  };
  return (
    <>
      {seconds !== null && (
        <div
          role="timer"
          className="absolute left-1/2 top-16 z-20 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full glass py-1.5 pl-1.5 pr-3 text-xs font-bold text-stone-900"
        >
          <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-full bg-[#9A3412] text-sm font-extrabold text-white shadow-[0_0_0_3px_rgba(154,52,18,.25)]">
            {seconds}
          </span>
          <span>
            {t.cableCallCountdown.replace('{s}', String(seconds))}
            <small className="block text-[10px] font-medium text-stone-600">{t.cableCallNote}</small>
          </span>
        </div>
      )}
      {sheet && (
        <section aria-label={t.menuCableLine} className="absolute inset-x-3 bottom-20 z-10 glass-sheet p-4 text-stone-900 md:inset-x-auto md:right-4 md:w-80">
          <p className="flex justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-[#7C2D12]">
            <span>{t.menuCable}</span>
            <span>{t.cableCallRoute}</span>
          </p>
          <p className="mt-1 text-xs text-stone-700">{t.cableCallText}</p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => {
                // «Solo mirar» se queda con las vistas Perfil / Desde arriba de #311 (propuesta R3).
                engine?.setCableCabinView?.('side');
                ride();
              }}
              className={`${button} border border-[#9A3412]/35 bg-white/70 text-[#7C2D12] hover:bg-white`}
            >
              {t.cableCallWatch}
            </button>
            {/* PROTO #362: hasta #363, «Subir» sube como hoy; #363 lo cambia por el recorrido. */}
            <button type="button" onClick={ride} className={`${button} bg-[#9A3412] text-white hover:bg-[#78350F]`}>
              {t.menuCableRide}
            </button>
          </div>
        </section>
      )}
    </>
  );
};
