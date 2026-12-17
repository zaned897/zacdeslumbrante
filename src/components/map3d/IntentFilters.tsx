import React from 'react';
import type { Language } from '../../types';
import { TRANSLATIONS } from '../../data/i18n';
import type { IntentFilterId } from '../../scene3d/intentFilters';

interface ChipsProps {
  language: Language;
  filters: IntentFilterId[];
  active: IntentFilterId | null;
  /** null quita el filtro: se toca el chip encendido otra vez. */
  onChange: (filter: IntentFilterId | null) => void;
  /** Va antes de los filtros: el chip «Hoy» de la hoja «Hoy en Zacatecas» (#163). */
  leading?: React.ReactNode;
  className?: string;
  steady?: boolean;
}

/** Fila de filtros por intención (#296, Propuesta N): Comer, Museos, Miradores, Templos y Hoy. */
export const IntentFilterChips: React.FC<ChipsProps> = ({ language, filters, active, onChange, leading, className = '', steady = false }) => {
  const t = TRANSLATIONS[language];
  return (
    <div
      role="group"
      aria-label={t.filterRow}
      // Mide lo que sus chips, así no tapa el mapa a su lado; en celular se desliza de lado.
      className={`flex w-max max-w-[calc(100%_-_1.5rem)] gap-2 overflow-x-auto p-0.5 [scrollbar-width:none] ${className}`}
    >
      {leading}
      {filters.map((id) => {
        const on = active === id;
        const surface = steady
          ? (on ? 'border border-[#B4462C] bg-[#FBE7DF] text-[#7C2D12]' : 'border border-[#E9E4DC] bg-white text-[#1A1715]')
          : (on ? 'bg-[#9A3412] text-white shadow-md' : 'glass text-stone-900 hover:bg-white/70');
        return (
          <button
            key={id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? null : id)}
            className={`${steady ? 'transition-none ' : 'jelly '}shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] font-bold cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9A3412] ${surface}`}
          >
            {t[`filter_${id}`]}
          </button>
        );
      })}
    </div>
  );
};

interface CardProps {
  language: Language;
  filter: IntentFilterId;
  /** Lugares que quedan en la ciudad. */
  total: number;
  /** Cuántos quedaron a la vista al encuadrar (en celular a veces no caben todos); null = todos. */
  inView?: number | null;
  /** Nombres de los eventos de hoy (solo «Hoy»). */
  todayEvents?: string[];
  className?: string;
}

/** Tarjeta del filtro encendido: cuántos lugares quedan y cómo volver a ver todo. */
export const IntentFilterCard: React.FC<CardProps> = ({ language, filter, total, inView = null, todayEvents = [], className = '' }) => {
  const t = TRANSLATIONS[language];
  const count = Math.min(inView ?? total, total);
  const name = t[`filter_${filter}`];
  const hint = t.filterHint.replace('{what}', t[`filterOnly_${filter}`]).replace('{filter}', name);
  const body = filter !== 'hoy' || total > 0 ? hint : todayEvents.length ? t.filterTodayNoPlace : t.filterTodayNone;
  return (
    <section aria-label={name} aria-live="polite" className={`glass-sheet p-4 text-stone-900 ${className}`}>
      <p className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-[#9A3412]">
        <span>{name}</span>
        <span>
          {(count < total ? t.filterInViewOf : t.filterInView).replace('{n}', String(count)).replace('{total}', String(total))}
        </span>
      </p>
      <p className="mt-1 text-base font-extrabold leading-tight">{t[`filterTitle_${filter}`]}</p>
      {filter === 'hoy' && todayEvents.length > 0 && (
        <p className="mt-1 text-[13px] font-semibold leading-snug text-stone-800">{todayEvents.join(' · ')}</p>
      )}
      <p className="mt-1 text-[13px] leading-snug text-stone-600">{body}</p>
    </section>
  );
};
