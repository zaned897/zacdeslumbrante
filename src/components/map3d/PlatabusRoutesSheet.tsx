import React, { useMemo, useState } from 'react';
import type { Language } from '../../types';
import { TRANSLATIONS } from '../../data/i18n';
import {
  PLATABUS_ROUTES_SOURCE,
  PLATABUS_TRAZOS_META,
  clipToMaqueta,
  levelCounts,
  routeHasPath,
  routeTrazo,
  searchRoutes,
  type PlatabusRoute,
} from '../../data/platabusRoutes';
import { Sheet } from '../app/Sheet';

interface PlatabusRoutesSheetProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  /** Rutas encendidas, por clave. */
  selected: string[];
  onToggle: (code: string) => void;
}

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m));

/**
 * Submenú de rutas de PlataBús (#474, propuesta W): la lista del planeador oficial de Seduvot, por
 * tipo y con buscador. Se carga solo al tocar el botón. Es un prototipo: cada ruta dice qué tan cerca está
 * su línea del recorrido real (grabada en campo, aproximada o esquemática) y de dónde sale; sin línea,
 * el interruptor queda apagado con «Trazo pendiente».
 */
const PlatabusRoutesSheet: React.FC<PlatabusRoutesSheetProps> = ({ open, onClose, language, selected, onToggle }) => {
  const t = TRANSLATIONS[language];
  const [query, setQuery] = useState('');
  const routes = useMemo(() => searchRoutes(query), [query]);
  const groups: [string, PlatabusRoute[]][] = [
    [t.busRoutesTrunk, routes.filter((r) => r.kind === 'troncal')],
    [t.busRoutesFeeder, routes.filter((r) => r.kind === 'alimentadora')],
  ];
  const dateFmt = new Intl.DateTimeFormat(language === 'es' ? 'es-MX' : 'en-US', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const fmt = (iso: string) => dateFmt.format(new Date(`${iso}T12:00:00Z`));
  const date = fmt(PLATABUS_ROUTES_SOURCE.published);
  const conf = { alta: t.busRoutesConfAlta, media: t.busRoutesConfMedia, baja: t.busRoutesConfBaja };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={fill(t.busRoutesTitle, { n: searchRoutes('').length })}
      closeLabel={t.view3dClose}
      footer={
        <div className="space-y-1 text-[11px] leading-snug text-tenue">
          <p>
            {fill(t.busRoutesSource, { date })}{' '}
            <a href={PLATABUS_ROUTES_SOURCE.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-cantera underline-offset-2 hover:underline">
              {t.busRoutesSourceLink}
            </a>
          </p>
          <p>
            {fill(t.busRoutesRoads, {
              source: PLATABUS_TRAZOS_META.roadsSource,
              license: PLATABUS_TRAZOS_META.roadsLicense,
              date: fmt(PLATABUS_TRAZOS_META.generated),
            })}
          </p>
        </div>
      }
    >
      <label className="block">
        <span className="sr-only">{t.busRoutesSearch}</span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.busRoutesSearch}
          className="w-full rounded-full border border-linea bg-superficie px-4 py-2 text-base text-carbon placeholder:text-tenue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cantera"
        />
      </label>
      <p className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-[12.5px] text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
        {t.busRoutesPending}
        <span className="mt-1 block font-semibold">{fill(t.busRoutesLevels, levelCounts())}</span>
      </p>
      {routes.length === 0 && <p className="mt-4 text-sm text-tenue">{t.busRoutesNone}</p>}
      {groups.map(([title, list]) =>
        list.length === 0 ? null : (
          <section key={title} className="mt-4">
            <h3 className="mb-1 text-[11px] font-extrabold uppercase tracking-wider text-cantera">
              {title} · {list.length}
            </h3>
            <ul className="divide-y divide-linea">
              {list.map((r) => {
                const drawable = routeHasPath(r.code);
                const trazo = routeTrazo(r.code);
                const on = drawable && selected.includes(r.code);
                return (
                  <li key={r.code} className="flex min-h-11 items-center gap-2.5 py-1.5">
                    <code
                      className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-bold text-white ${r.kind === 'troncal' ? 'bg-stone-800' : 'bg-pink-600'}`}
                    >
                      {r.code}
                    </code>
                    <span className="min-w-0 flex-1 text-[13.5px] leading-snug">
                      {r.name}
                      {!drawable && <small className="block text-[11px] text-tenue">{t.busRoutesNoPath}</small>}
                      {trazo && (
                        <small
                          className={`block text-[11px] font-semibold ${
                            trazo.level === 'grabado'
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : trazo.level === 'aproximado'
                                ? 'text-amber-800 dark:text-amber-300'
                                : 'text-violet-700 dark:text-violet-300'
                          }`}
                        >
                          {trazo.level === 'grabado'
                            ? fill(t.busRoutesRecorded, { date: trazo.recordedOn ? fmt(trazo.recordedOn) : '' })
                            : trazo.level === 'aproximado'
                              ? fill(t.busRoutesApprox, { confidence: conf[trazo.confidence ?? 'baja'] })
                              : t.busRoutesSchematic}
                        </small>
                      )}
                      {trazo && on && (
                        <small className="mt-1 block space-y-1 text-[11px] font-normal leading-snug text-tenue">
                          {trazo.notes && <span className="block">{trazo.notes[language]}</span>}
                          {trazo.senses && <span className="block">{fill(t.busRoutesRecordedSenses, { senses: trazo.senses.join(', ') })}</span>}
                          <span className="block">
                            {clipToMaqueta(trazo.points).length < 2
                              ? t.busRoutesOutside
                              : fill(t.busRoutesShownPart, { km: (trazo.lengthM / 1000).toFixed(1) })}
                          </span>
                          {trazo.sources.length > 0 && (
                            <span className="block">
                              {t.busRoutesTrazoSources}{' '}
                              {trazo.sources.map((src, i) => (
                                <React.Fragment key={src.url}>
                                  {i > 0 && ' · '}
                                  <a href={src.url} target="_blank" rel="noopener noreferrer" className="text-cantera underline-offset-2 hover:underline">
                                    {src.title.split(',')[0]}, {fmt(src.published)}
                                  </a>
                                </React.Fragment>
                              ))}
                            </span>
                          )}
                          {trazo.level === 'esquematico' && <span className="block">{fill(t.busRoutesPlaces, { source: PLATABUS_TRAZOS_META.placesSource })}</span>}
                        </small>
                      )}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={on}
                      aria-label={fill(t.busRoutesToggle, { code: r.code })}
                      disabled={!drawable}
                      onClick={() => onToggle(r.code)}
                      className={`relative h-6 w-10 shrink-0 rounded-full transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cantera ${on ? 'bg-cantera' : 'bg-stone-300 dark:bg-stone-600'}`}
                    >
                      <span
                        aria-hidden="true"
                        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-[left] motion-reduce:transition-none ${on ? 'left-[1.125rem]' : 'left-0.5'}`}
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ),
      )}
    </Sheet>
  );
};

export default PlatabusRoutesSheet;
