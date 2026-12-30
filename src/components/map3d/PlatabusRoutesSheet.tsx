import React, { useMemo, useState } from 'react';
import type { Language } from '../../types';
import { TRANSLATIONS } from '../../data/i18n';
import {
  PLATABUS_ROUTES,
  PLATABUS_ROUTES_SOURCE,
  PLATABUS_TRAZOS_META,
  levelCounts,
  maquetaMeters,
  routeFacts,
  routePlaces,
  routeTrazo,
  searchRoutes,
  visibleRoutes,
  type PlatabusRoute,
  type PlatabusTrazo,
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

const km = (m: number, language: Language) =>
  (m / 1000).toLocaleString(language === 'es' ? 'es-MX' : 'en-US', { maximumFractionDigits: 1, minimumFractionDigits: 1 });

/**
 * Submenú de rutas de PlataBús (#474, propuesta W). Se carga solo al tocar el botón. Es un prototipo:
 * enseña solo las rutas cuya línea pasa por la maqueta (las demás quedan ocultas, no borradas: ver
 * `SHOW_ROUTES_OUTSIDE_MAQUETA`). Cada ruta dice qué tan cerca está su línea del recorrido real, y al
 * encenderla abre su ficha: tramo en la maqueta, lugares por donde pasa y los datos generales del
 * servicio con sus fuentes, sin inventar horas por parada.
 */
const PlatabusRoutesSheet: React.FC<PlatabusRoutesSheetProps> = ({ open, onClose, language, selected, onToggle }) => {
  const t = TRANSLATIONS[language];
  const [query, setQuery] = useState('');
  const visible = useMemo(() => visibleRoutes(), []);
  const routes = useMemo(() => searchRoutes(query, visible), [query, visible]);
  const hidden = PLATABUS_ROUTES.length - visible.length;
  const groups: [string, PlatabusRoute[]][] = [
    [t.busRoutesTrunk, routes.filter((r) => r.kind === 'troncal')],
    [t.busRoutesFeeder, routes.filter((r) => r.kind === 'alimentadora')],
  ];
  const dateFmt = new Intl.DateTimeFormat(language === 'es' ? 'es-MX' : 'en-US', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const fmt = (iso: string) => dateFmt.format(new Date(`${iso}T12:00:00Z`));
  const date = fmt(PLATABUS_ROUTES_SOURCE.published);
  const conf = { alta: t.busRoutesConfAlta, media: t.busRoutesConfMedia, baja: t.busRoutesConfBaja };
  const counts = levelCounts(visible);
  const facts = useMemo(() => routeFacts(), []);

  const levelLabel = (trazo: PlatabusTrazo) =>
    trazo.level === 'grabado'
      ? fill(t.busRoutesRecorded, { date: trazo.recordedOn ? fmt(trazo.recordedOn) : '' })
      : trazo.level === 'aproximado'
        ? fill(t.busRoutesApprox, { confidence: conf[trazo.confidence ?? 'baja'] })
        : t.busRoutesSchematic;
  const levelColor = (trazo: PlatabusTrazo) =>
    trazo.level === 'grabado'
      ? 'text-emerald-700 dark:text-emerald-300'
      : trazo.level === 'aproximado'
        ? 'text-amber-800 dark:text-amber-300'
        : 'text-violet-700 dark:text-violet-300';
  const statusLabel = { verificado: t.busRoutesVerified, 'en-conflicto': t.busRoutesConflict, 'sin-verificar': t.busRoutesUnverified };

  const card = (r: PlatabusRoute, trazo: PlatabusTrazo) => {
    const places = routePlaces(r.code);
    const inside = maquetaMeters(r.code);
    return (
      <div className="mt-2 space-y-2 rounded-xl border border-linea bg-superficie p-2.5 text-[12px] leading-snug text-carbon">
        {trazo.notes && <p className="text-tenue">{trazo.notes[language]}</p>}
        {trazo.senses && <p className="text-tenue">{fill(t.busRoutesRecordedSenses, { senses: trazo.senses.join(', ') })}</p>}
        <p>
          <strong className="font-semibold">{t.busRoutesInMaqueta}</strong>{' '}
          {fill(t.busRoutesInMaquetaValue, { inside: km(inside, language), total: km(trazo.lengthM, language) })}
        </p>
        {places.length > 0 && (
          <div>
            <strong className="font-semibold">{t.busRoutesPlacesTitle}</strong>
            <ul className="mt-0.5 list-disc pl-4">
              {places.map((p) => (
                <li key={p.name}>
                  {p.name}
                  {p.inMaqueta && <span className="ml-1 text-[11px] font-semibold text-cantera">· {t.busRoutesOnMap}</span>}
                </li>
              ))}
            </ul>
            <p className="mt-0.5 text-[11px] text-tenue">{t.busRoutesNoStops}</p>
          </div>
        )}
        <div>
          <strong className="font-semibold">{t.busRoutesServiceTitle}</strong>
          <ul className="mt-0.5 space-y-1">
            {facts.map((f) => (
              <li key={f.id}>
                <span className="font-medium">{f.label[language]}:</span>{' '}
                {f.claims.map((c, i) => (
                  <React.Fragment key={i}>
                    {i > 0 && <span className="text-tenue"> · {t.busRoutesOtherSays} </span>}
                    {c.value[language]} <span className="text-[11px] text-tenue">({c.sources.join(', ')})</span>
                  </React.Fragment>
                ))}
                {f.status !== 'verificado' && (
                  <span
                    className={`ml-1 rounded px-1 text-[10.5px] font-semibold ${
                      f.status === 'en-conflicto'
                        ? 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200'
                        : 'bg-stone-200 text-stone-700 dark:bg-stone-700 dark:text-stone-200'
                    }`}
                  >
                    {statusLabel[f.status]}
                  </span>
                )}
              </li>
            ))}
            <li className="font-medium">{t.busRoutesStopTimes}</li>
          </ul>
        </div>
        {trazo.sources.length > 0 && (
          <p className="text-[11px] text-tenue">
            {t.busRoutesTrazoSources}{' '}
            {trazo.sources.map((src, i) => (
              <React.Fragment key={src.url}>
                {i > 0 && ' · '}
                <a href={src.url} target="_blank" rel="noopener noreferrer" className="text-cantera underline-offset-2 hover:underline">
                  {src.title.split(',')[0]}, {fmt(src.published)}
                </a>
              </React.Fragment>
            ))}
            {trazo.level === 'esquematico' && <> · {fill(t.busRoutesPlaces, { source: PLATABUS_TRAZOS_META.placesSource })}</>}
          </p>
        )}
      </div>
    );
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={fill(t.busRoutesTitle, { n: visible.length })}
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
        <span className="mt-1 block font-semibold">{fill(t.busRoutesLevelsShown, counts)}</span>
        {hidden > 0 && <span className="mt-1 block">{fill(t.busRoutesHidden, { n: hidden })}</span>}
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
                const trazo = routeTrazo(r.code);
                const on = !!trazo && selected.includes(r.code);
                return (
                  <li key={r.code} className="py-1.5">
                    <div className="flex min-h-11 items-center gap-2.5">
                      <code
                        className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-bold text-white ${r.kind === 'troncal' ? 'bg-stone-800' : 'bg-pink-600'}`}
                      >
                        {r.code}
                      </code>
                      <span className="min-w-0 flex-1 text-[13.5px] leading-snug">
                        {r.name}
                        {trazo ? (
                          <small className={`block text-[11px] font-semibold ${levelColor(trazo)}`}>{levelLabel(trazo)}</small>
                        ) : (
                          <small className="block text-[11px] text-tenue">{t.busRoutesNoPath}</small>
                        )}
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={on}
                        aria-label={fill(t.busRoutesToggle, { code: r.code })}
                        disabled={!trazo}
                        onClick={() => onToggle(r.code)}
                        className={`relative h-6 w-10 shrink-0 rounded-full transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cantera ${on ? 'bg-cantera' : 'bg-stone-300 dark:bg-stone-600'}`}
                      >
                        <span
                          aria-hidden="true"
                          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-[left] motion-reduce:transition-none ${on ? 'left-[1.125rem]' : 'left-0.5'}`}
                        />
                      </button>
                    </div>
                    {on && trazo && card(r, trazo)}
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
