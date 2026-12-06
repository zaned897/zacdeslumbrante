import React from 'react';
import { MapPin, Share2, X } from 'lucide-react';
import type { Language } from '../../types';
import type { Localized } from '../../types/scene3d';
import { TRANSLATIONS } from '../../data/i18n';
import type { PlanStop } from '../../scene3d/mapPlan';

interface PlanSheetProps {
  language: Language;
  title: Localized;
  stops: PlanStop[];
  /** Tocar una parada dentro de la ciudad: la cámara va hacia ella. */
  onFocusStop: (stop: PlanStop) => void;
  onExit: () => void;
  /** «Compartir» (#169): sin él no se muestra el botón. */
  onShare?: () => void;
  className?: string;
}

/** Hoja del plan en el mapa (#168): las paradas numeradas en orden y la salida del plan. */
export const PlanSheet: React.FC<PlanSheetProps> = ({ language, title, stops, onFocusStop, onExit, onShare, className = '' }) => {
  const t = TRANSLATIONS[language];
  const noneInCity = stops.length > 0 && stops.every((s) => !s.inCity);
  return (
    <div
      className={`absolute inset-x-3 bottom-4 md:inset-x-auto md:left-1/2 md:-translate-x-1/2 md:w-[30rem] z-10 glass-sheet p-3 ${className}`}
      role="region"
      aria-label={t.view3dPlanStops}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#9A3412]">
            <MapPin className="w-3 h-3" />
            {t.view3dPlanTag} · {(stops.length === 1 ? t.view3dStopsCountOne : t.view3dStopsCount).replace('{n}', String(stops.length))}
          </p>
          <p className="mt-0.5 text-sm font-bold leading-tight text-stone-900 truncate">{title[language]}</p>
        </div>
        <div className="shrink-0 flex items-center gap-1.5">
          {onShare && (
            <button
              type="button"
              onClick={onShare}
              aria-label={t.planShare}
              title={t.planShare}
              className="flex items-center gap-1 h-8 px-2.5 sm:px-3 text-xs font-semibold text-[#9A3412] bg-white border border-[#9A3412]/40 rounded-full hover:border-[#9A3412] cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              {/* En celular solo el ícono, para que el título del plan quepa. */}
              <span className="hidden sm:inline">{t.planShare}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onExit}
            className="flex items-center gap-1 h-8 px-3 text-xs font-semibold text-white bg-stone-800 rounded-full hover:bg-stone-700 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            {t.view3dPlanExit}
          </button>
        </div>
      </div>
      {noneInCity && <p className="mt-2 text-xs text-stone-600">{t.view3dPlanNoneInCity}</p>}
      <ol className="mt-2 flex flex-wrap gap-1.5">
        {stops.map((stop) => {
          const name = language === 'es' ? stop.place.nameEs : stop.place.name;
          return (
            <li key={`${stop.number}-${stop.place.id}`} className="min-w-0 max-w-full">
              <button
                type="button"
                disabled={!stop.inCity}
                onClick={() => onFocusStop(stop)}
                title={stop.inCity ? name : `${name} · ${t.view3dPlanOutside}`}
                className={`flex items-center gap-1.5 max-w-full h-8 pl-1 pr-2.5 rounded-full border text-xs font-semibold ${
                  stop.inCity
                    ? 'bg-white border-stone-200 text-stone-900 hover:border-[#9A3412] cursor-pointer'
                    : 'bg-stone-100 border-transparent text-stone-500 cursor-default'
                }`}
              >
                <span
                  className={`grid place-items-center w-6 h-6 shrink-0 rounded-full text-[11px] font-extrabold text-white ${
                    stop.inCity ? 'bg-[#9A3412]' : 'bg-stone-400'
                  }`}
                  aria-hidden="true"
                >
                  {stop.number}
                </span>
                <span className="truncate">{name}</span>
                {!stop.inCity && <span className="sr-only">· {t.view3dPlanOutside}</span>}
              </button>
            </li>
          );
        })}
      </ol>
      {!noneInCity && stops.some((s) => !s.inCity) && (
        <p className="mt-1.5 text-[11px] text-stone-500">
          <span className="inline-block w-2 h-2 mr-1 rounded-full bg-stone-400 align-middle" aria-hidden="true" />
          {t.view3dPlanOutside}
        </p>
      )}
    </div>
  );
};
