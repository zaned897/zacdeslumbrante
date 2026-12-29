import React from 'react';
import type { Language } from '../../types';
import { TRANSLATIONS } from '../../data/i18n';
import { PLATABUS_SOURCES, type PlatabusFact } from '../../data/platabus';
import { farePhase } from '../../data/platabusPhase';
import { badgeFor, conflictParts, dayLabel, fill, platabusFact, sourcesSpan, type BadgeKind } from '../../data/platabusGuide';
import { Sheet } from './Sheet';

interface PlatabusGuideSheetProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  /** Hoy en Zacatecas (AAAA-MM-DD): decide la primera línea. */
  today: string;
}

const BADGE_CLS: Record<BadgeKind, string> = {
  verificado: 'text-emerald-800 bg-emerald-50 border-emerald-300 dark:text-emerald-300 dark:bg-emerald-950/40 dark:border-emerald-800',
  una: 'text-amber-800 border-amber-500 border-dashed dark:text-amber-300 dark:border-amber-600',
  choca: 'text-red-800 bg-red-50 border-red-300 dark:text-red-300 dark:bg-red-950/40 dark:border-red-800',
  nada: 'text-tenue border-linea border-dashed',
};

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="space-y-1.5">
    <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-cantera">{title}</h3>
    {children}
  </section>
);

/**
 * Guía de PlataBús (#467, propuesta V): cuánto cuesta, cómo pagar, transbordo, horario y colores.
 * Cada línea dice cuántas notas la respaldan; sin rutas ni paradas (#424, #425). Se carga solo al
 * tocar la tarjeta de Planes.
 */
const PlatabusGuideSheet: React.FC<PlatabusGuideSheetProps> = ({ open, onClose, language, today }) => {
  const t = TRANSLATIONS[language];
  const phase = farePhase(today);

  const badgeText = (kind: BadgeKind, n: number) =>
    kind === 'verificado'
      ? fill(t.platabusBadgeVerified, { n })
      : kind === 'una'
      ? t.platabusBadgeSingle
      : kind === 'choca'
      ? t.platabusBadgeConflict
      : t.platabusBadgeNoData;

  const BadgeChip: React.FC<{ kind: BadgeKind; n?: number }> = ({ kind, n = 0 }) => (
    <span className={`shrink-0 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${BADGE_CLS[kind]}`}>
      {badgeText(kind, n)}
    </span>
  );

  /** Una línea: texto, cifra opcional y su marca. */
  const Row: React.FC<{ text: React.ReactNode; value?: string; fact?: PlatabusFact; kind?: BadgeKind }> = ({ text, value, fact, kind }) => {
    const badge = fact ? badgeFor(fact) : { kind: kind ?? 'nada', n: 0 };
    return (
      <div className="flex items-baseline gap-2 text-[13.5px] leading-snug">
        <span className="min-w-0 flex-1">{text}</span>
        {value && <b className="shrink-0 tabular-nums">{value}</b>}
        <BadgeChip kind={badge.kind} n={badge.n} />
      </div>
    );
  };

  const v = (id: string) => platabusFact(id).claims[0].value[language];
  const free = platabusFact('gratuidad');
  const freeParts = conflictParts(free, language);
  const hoursLv = platabusFact('horario-lv');
  const span = sourcesSpan(language);

  return (
    <Sheet open={open} onClose={onClose} title={t.platabusGuideTitle} subtitle={t.platabusGuideSubtitle} closeLabel={t.view3dClose}>
      <div className="space-y-5 pt-1">
        <Section title={fill(t.platabusToday, { date: dayLabel(today, language) })}>
          {phase === 'gratis' && (
            <>
              <div className="flex items-baseline gap-2">
                <span className="flex-1 text-xl font-extrabold">{t.platabusFree}</span>
                <BadgeChip kind="choca" />
              </div>
              <p className="text-xs text-tenue">{fill(t.platabusConflictNote, freeParts)}</p>
            </>
          )}
          {phase === 'en-duda' && (
            <p role="note" className="rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-[13px] text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              {fill(t.platabusDoubt, freeParts)}
            </p>
          )}
          {phase === 'con-tarifa' && <p className="text-xl font-extrabold">{t.platabusPaid}</p>}
          {phase === 'antes' && <p className="text-xl font-extrabold">{t.platabusNotYet}</p>}
        </Section>

        <Section title={phase === 'gratis' || phase === 'antes' ? t.platabusAfterFree : t.platabusFare}>
          <Row text={platabusFact('tarifa-general').label[language]} value={v('tarifa-general')} fact={platabusFact('tarifa-general')} />
          <Row text={platabusFact('tarifa-preferente').label[language]} value={v('tarifa-preferente')} fact={platabusFact('tarifa-preferente')} />
          {phase !== 'con-tarifa' && (
            <Row text={fill(t.platabusStudents, { v: v('gratuidad-estudiantes') })} fact={platabusFact('gratuidad-estudiantes')} />
          )}
        </Section>

        <Section title={t.platabusPay}>
          <Row text={capitalize(v('pago-tarjeta'))} fact={platabusFact('pago-tarjeta')} />
          <Row text={platabusFact('tarjeta-costo').label[language]} value={v('tarjeta-costo')} fact={platabusFact('tarjeta-costo')} />
          <Row text={platabusFact('pago-qr').label[language]} fact={platabusFact('pago-qr')} />
          <Row text={t.platabusCash} kind="nada" />
        </Section>

        <Section title={t.platabusTransfer}>
          <Row text={capitalize(v('transbordo'))} fact={platabusFact('transbordo')} />
          <div className="flex items-center gap-1.5 text-[11px] text-tenue" aria-hidden="true">
            <span className="grid h-5 w-9 place-items-center rounded-md bg-pink-200 font-bold text-carbon dark:bg-pink-900">1</span>
            <span>→ {t.platabusTransferWait} →</span>
            <span className="grid h-5 w-9 place-items-center rounded-md bg-stone-600 font-bold text-white">2</span>
            <span>{t.platabusTransferSame}</span>
          </div>
        </Section>

        <Section title={t.platabusHours}>
          <Row text={`${hoursLv.label[language]}: ${hoursLv.claims[0].value[language]}`} fact={hoursLv} />
          <p className="text-xs text-tenue">{fill(t.platabusConflictNote, conflictParts(hoursLv, language))}</p>
          <Row text={`${platabusFact('horario-sabado').label[language]}: ${v('horario-sabado')}`} fact={platabusFact('horario-sabado')} />
          <Row text={`${platabusFact('horario-domingo').label[language]}: ${v('horario-domingo')}`} fact={platabusFact('horario-domingo')} />
          <p className="text-xs text-tenue">{t.platabusHoursNote}</p>
        </Section>

        <Section title={t.platabusBuses}>
          {(
            [
              ['color-alimentadoras', 'bg-pink-300'],
              ['color-centro', 'bg-stone-900 shadow-[inset_0_-4px_0_#F2B04C] dark:bg-stone-100'],
              ['color-aeropuerto', 'bg-stone-900 dark:bg-stone-100'],
            ] as const
          ).map(([id, dot]) => (
            <Row
              key={id}
              text={
                <>
                  <span className={`mr-1.5 inline-block h-2.5 w-2.5 rounded-full align-[-1px] ${dot}`} aria-hidden="true" />
                  {platabusFact(id).label[language]}: {v(id)}
                </>
              }
              fact={platabusFact(id)}
            />
          ))}
          <Row text={t.platabusTrunkNoData} kind="nada" />
        </Section>

        <Section title={t.platabusUnknownTitle}>
          <p className="text-[13px] text-tenue">{t.platabusUnknownBody}</p>
        </Section>

        <details className="border-t border-linea pt-3 text-xs text-tenue">
          <summary className="cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cantera">
            {fill(t.platabusSources, span)}
          </summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            {PLATABUS_SOURCES.map((s) => (
              <li key={s.id}>
                <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-cantera underline-offset-2 hover:underline">
                  {s.title}
                </a>{' '}
                · {dayLabel(s.published, language)}
              </li>
            ))}
          </ol>
        </details>
      </div>
    </Sheet>
  );
};

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export default PlatabusGuideSheet;
