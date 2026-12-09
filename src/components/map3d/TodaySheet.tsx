import React from 'react';
import { CalendarDays, Footprints, Map as MapIcon } from 'lucide-react';
import type { Language } from '../../types';
import { TRANSLATIONS } from '../../data/i18n';
import { eventDateLabel } from '../../data/seasons';
import { agendaCount, townLabel, type Agenda, type AgendaItem } from '../../data/todayAgenda';
import { ZACATECAS_PLACES } from '../../data/places';
import { Sheet } from '../app/Sheet';

/** Fiestas del año en el sitio oficial de turismo del estado: el enlace del estado vacío (propuesta M). */
export const OFFICIAL_FESTIVALS_URL = 'https://www.zacatecastravel.com/fiestas';

const btn =
  'flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-[13px] font-bold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota';

interface ChipProps {
  language: Language;
  agenda: Agenda | null;
  onOpen: () => void;
}

/** Chip «Hoy» al inicio de la fila de la ciudad 3D (propuesta M). Sin eventos o sin API no se dibuja. */
export const TodayChip: React.FC<ChipProps> = ({ language, agenda, onOpen }) => {
  const t = TRANSLATIONS[language];
  const n = agendaCount(agenda);
  if (n === 0) return null;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={n === 1 ? t.todayChipLabelOne : t.todayChipLabel.replace('{n}', String(n))}
      className="jelly flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border-[1.5px] border-[#9A3412] bg-white px-3 py-1.5 text-[13px] font-bold text-[#9A3412] shadow-sm cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9A3412]"
    >
      <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
      {t.todayChip}
      <span className="grid h-4 min-w-4 place-items-center rounded-full bg-[#9A3412] px-1 text-[10px] text-white" aria-hidden="true">
        {n}
      </span>
    </button>
  );
};

interface SheetProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  agenda: Agenda;
  /** Hoy, para el subtítulo. */
  now: Date;
  /** Si el lugar del evento está en la ciudad 3D; sin él no sale «Ver en el mapa». */
  canSeeOnMap: (placeId: string) => boolean;
  onSeeOnMap: (placeId: string) => void;
  /** «Agregar al paseo»: abre «Arma tu paseo» con el evento (#167); el agente suma los eventos de hoy (#164). */
  onAddToWalk?: (item: AgendaItem) => void;
}

/** Hoja «Hoy en Zacatecas» (#163, propuesta M): una tarjeta por evento, siempre con su fuente. */
export const TodaySheet: React.FC<SheetProps> = ({ open, onClose, language, agenda, now, canSeeOnMap, onSeeOnMap, onAddToWalk }) => {
  const t = TRANSLATIONS[language];
  const day = new Intl.DateTimeFormat(language === 'es' ? 'es-MX' : 'en-US', { weekday: 'long', day: 'numeric', month: 'short' }).format(now);
  const sunday = agenda.days.length === 1;
  const reviewed = (iso: string) => t.todayReviewed.replace('{date}', iso);

  const card = (item: AgendaItem) => {
    const e = item.event;
    const place = e.placeId ? ZACATECAS_PLACES.find((p) => p.id === e.placeId) : undefined;
    const placeName = place ? (language === 'es' ? place.nameEs : place.name) : null;
    const onMap = !!e.placeId && canSeeOnMap(e.placeId);
    const canAdd = !!e.placeId && item.today && !!onAddToWalk;
    return (
      <li key={e.id} className="flex flex-col gap-1.5 rounded-2xl border border-linea bg-superficie p-3.5">
        <b className="text-[15px] leading-snug">{e.name[language]}</b>
        <p className="text-xs text-tenue">
          {[eventDateLabel(e.start, e.end)[language], townLabel(e.townId), placeName].filter(Boolean).join(' · ')}
        </p>
        {e.provisional && (
          <span className="self-start rounded-full border border-dashed border-[#B45309] px-2 py-0.5 text-[11px] font-semibold text-[#B45309] dark:border-[#EBB054] dark:text-[#EBB054]">
            {t.todayProvisional}
          </span>
        )}
        <p className="text-xs leading-snug text-tenue">
          <a href={e.sourceUrl ?? undefined} target="_blank" rel="noopener noreferrer" className="font-semibold text-cantera underline underline-offset-2">
            {t.todaySource}
          </a>
          {e.sourceNote ? `: ${e.sourceNote}` : ''}
          {e.reviewedAt ? ` · ${reviewed(e.reviewedAt)}` : ''}
        </p>
        {(onMap || canAdd) && (
          <div className="mt-1 flex gap-2">
            {onMap && (
              <button type="button" onClick={() => onSeeOnMap(e.placeId as string)} className={`${btn} border border-linea bg-papel text-carbon hover:bg-caliza`}>
                <MapIcon className="h-4 w-4" aria-hidden="true" />
                {t.todaySeeOnMap}
              </button>
            )}
            {canAdd && (
              <button type="button" onClick={() => onAddToWalk?.(item)} className={`${btn} bg-cantera text-sobre-cantera hover:bg-cantera-2`}>
                <Footprints className="h-4 w-4" aria-hidden="true" />
                {t.todayAddToWalk}
              </button>
            )}
          </div>
        )}
        {!!e.placeId && !item.today && <p className="text-[11px] text-tenue">{t.todayAddOnlyToday}</p>}
      </li>
    );
  };

  const label = 'text-xs font-bold uppercase tracking-wider text-tenue';
  const empty = 'rounded-2xl border border-dashed border-linea p-3.5 text-center text-[13px] text-tenue';
  const todayAlsoWeekend = agenda.today.some((i) => i.days.length > 1);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t.todayTitle}
      subtitle={(sunday ? t.todaySubtitleSunday : t.todaySubtitle).replace('{date}', day)}
      closeLabel={t.view3dClose}
    >
      <div className="space-y-3 px-5 pb-5">
        <p className={label}>{todayAlsoWeekend ? t.todaySectionTodayWeekend : t.todaySectionToday}</p>
        {agenda.today.length ? (
          <ul className="space-y-2.5">{agenda.today.map(card)}</ul>
        ) : (
          <p className={empty}>
            {t.todayEmpty}
            <br />
            <a href={OFFICIAL_FESTIVALS_URL} target="_blank" rel="noopener noreferrer" className="font-semibold text-cantera underline underline-offset-2">
              {t.todayEmptyLink}
            </a>
          </p>
        )}
        {!sunday && (
          <>
            <p className={label}>{t.todaySectionWeekend}</p>
            {agenda.weekend.length ? <ul className="space-y-2.5">{agenda.weekend.map(card)}</ul> : <p className={empty}>{t.todayWeekendEmpty}</p>}
          </>
        )}
      </div>
    </Sheet>
  );
};
