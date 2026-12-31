import React, { useEffect, useRef, useState } from 'react';
import { Footprints, Map as MapIcon, MapPin, RefreshCw, UtensilsCrossed } from 'lucide-react';
import type { Language } from '../../types';
import { TRANSLATIONS } from '../../data/i18n';
import {
  DEFAULT_MINUTES,
  PLAN_BUDGETS,
  PLAN_MOBILITIES,
  PLAN_SHEET_INTERESTS,
  PLAN_TIMES,
  PLAZA_DE_ARMAS,
  anotherOption,
  fetchPlan,
  planRequest,
  type AgentPlan,
  type AgentPlanStop,
} from '../../data/agentPlan';
import type { PlanParams } from '../../data/planLink';
import { townLabel, type PlanWanted } from '../../data/todayAgenda';
import { Sheet } from './Sheet';

interface PlanBuilderSheetProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  /** Posición del jugador si la hay; sin ella se parte de la Plaza de Armas. Nunca se guarda ni se comparte. */
  start?: { lat: number; lng: number } | null;
  /** «Ver en la ciudad»: el plan en el mapa (#168). */
  onShowOnMap: (plan: AgentPlan, params: PlanParams) => void;
  /** «Empezar»: el paseo de la mascota, como «Salir» (#112). */
  onStart: (plan: AgentPlan) => void;
  /**
   * «Agregar al paseo» desde «Hoy en Zacatecas» (#163): el agente ya suma los eventos de hoy con lugar
   * (#164); si este no entra, la hoja dice por qué.
   */
  wanted?: PlanWanted | null;
}

type Phase = 'form' | 'loading' | 'result' | 'error';

const chip = (on: boolean) =>
  `rounded-full border px-3 py-1.5 text-[13px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota ${
    on ? 'border-cantera bg-cita text-carbon' : 'border-linea bg-superficie text-carbon hover:bg-caliza'
  }`;

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <fieldset className="space-y-2">
    <legend className="mb-2 text-xs font-bold uppercase tracking-wider text-tenue">{title}</legend>
    <div className="flex flex-wrap gap-2">{children}</div>
  </fieldset>
);

/**
 * Hoja «Arma tu paseo» (#167): con pocos toques el agente (`POST /api/py/agent/plan`) arma las
 * paradas; luego «Otra opción» por parada, «Ver en la ciudad» y «Empezar». Sin la API, un aviso y
 * reintentar: nunca un plan inventado.
 */
export const PlanBuilderSheet: React.FC<PlanBuilderSheetProps> = ({ open, onClose, language, start = null, onShowOnMap, onStart, wanted = null }) => {
  const t = TRANSLATIONS[language];
  const [params, setParams] = useState<PlanParams>({ minutes: DEFAULT_MINUTES });
  const [phase, setPhase] = useState<Phase>('form');
  const [plan, setPlan] = useState<AgentPlan | null>(null);
  /** Paradas que el visitante cambió con «Otra opción»: siguen evitadas en este plan. */
  const [rejected, setRejected] = useState<string[]>([]);
  const [busyStop, setBusyStop] = useState<string | null>(null);
  const [dropped, setDropped] = useState<AgentPlanStop[]>([]);
  /** La parada de «Otra opción» cuando el agente no encontró con qué cambiarla: sale del plan y se dice. */
  const [removed, setRemoved] = useState<AgentPlanStop | null>(null);
  const [anotherFailed, setAnotherFailed] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const from = start ?? PLAZA_DE_ARMAS;

  // Al cerrar se cancela lo que esté en camino y la próxima vez empieza de nuevo, con lo elegido.
  useEffect(() => {
    if (open) return;
    controller.current?.abort();
    setPhase('form');
    setPlan(null);
    setRejected([]);
    setBusyStop(null);
    setDropped([]);
    setRemoved(null);
    setAnotherFailed(false);
  }, [open]);

  const newController = () => {
    controller.current?.abort();
    controller.current = new AbortController();
    return controller.current.signal;
  };

  const build = async () => {
    const signal = newController();
    setPhase('loading');
    setRejected([]);
    setDropped([]);
    setRemoved(null);
    setAnotherFailed(false);
    const next = await fetchPlan(planRequest(params, from, new Date()), signal);
    if (signal.aborted) return;
    setPlan(next);
    setPhase(next ? 'result' : 'error');
  };

  const another = async (index: number) => {
    if (!plan) return;
    const target = plan.stops[index];
    const signal = newController();
    setBusyStop(target.placeId);
    setAnotherFailed(false);
    // La hora del plan que se ve: así las demás paradas conservan las suyas.
    const result = await anotherOption(plan, index, (avoid) => fetchPlan(planRequest(params, from, plan.at, avoid), signal), rejected);
    if (signal.aborted) return;
    setBusyStop(null);
    if (!result) {
      setAnotherFailed(true);
      return;
    }
    setPlan(result.plan);
    setRejected((r) => [...new Set([...r, target.placeId])]);
    setDropped(result.dropped);
    // Sin ninguna parada nueva, no hubo cambio: la parada solo salió.
    setRemoved(result.plan.stops.some((s) => !plan.stops.some((o) => o.placeId === s.placeId)) ? null : target);
  };

  const toggle = <K extends keyof PlanParams>(key: K, value: PlanParams[K]) =>
    setParams((p) => ({ ...p, [key]: p[key] === value ? undefined : value }));
  const toggleInterest = (id: string) =>
    setParams((p) => {
      const now = p.interests ?? [];
      return { ...p, interests: now.includes(id) ? now.filter((x) => x !== id) : [...now, id] };
    });

  const time = (iso: string) =>
    new Intl.DateTimeFormat(language === 'es' ? 'es-MX' : 'en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Mexico_City' }).format(new Date(iso));
  const startNote = (
    <p className="flex items-center gap-1.5 text-xs text-tenue">
      <MapPin className="h-3.5 w-3.5 shrink-0 text-cantera" aria-hidden="true" />
      {start ? t.planBuildFromHere : t.planBuildFromPlaza}
    </p>
  );
  const showResult = phase === 'result' && plan;
  // El evento pedido que no quedó en el plan: en otro pueblo (el paseo solo suma los del pueblo donde
  // empieza) o no cupo.
  const wantedMissing = plan && wanted && !plan.stops.some((s) => s.placeId === wanted.placeId) ? wanted : null;
  const wantedNote = wantedMissing
    ? (wantedMissing.townId ? t.planWantedOtherTown.replace('{town}', townLabel(wantedMissing.townId)) : t.planWantedMissing).replace(
        '{name}',
        wantedMissing.name[language],
      )
    : null;

  const footer =
    phase === 'result' && plan && plan.stops.length === 0 ? (
      // Sin paradas no hay éxito vacío (#428): una sola acción, volver a cambiar el paseo.
      <button
        type="button"
        onClick={() => setPhase('form')}
        className="min-h-12 w-full rounded-2xl bg-cantera px-3 text-[15px] font-bold text-sobre-cantera hover:bg-cantera-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota"
      >
        {t.planBuildChange}
      </button>
    ) : phase === 'result' && plan ? (
      // En una fila a 375 px; en pantallas más angostas «Empezar» baja a otra fila en vez de partir el texto.
      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          disabled={!plan.stops.length || !!busyStop}
          onClick={() => onShowOnMap(plan, params)}
          className="flex min-h-12 flex-auto items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-linea bg-superficie px-3 text-[15px] font-bold text-carbon hover:bg-caliza disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota"
        >
          <MapIcon className="h-4 w-4" aria-hidden="true" />
          {t.planShowOnMap}
        </button>
        <button
          type="button"
          disabled={!plan.stops.length || !!busyStop}
          onClick={() => onStart(plan)}
          className="flex min-h-12 flex-auto items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl bg-cantera px-3 text-[15px] font-bold text-sobre-cantera hover:bg-cantera-2 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota"
        >
          <Footprints className="h-4 w-4" aria-hidden="true" />
          {t.planStart}
        </button>
      </div>
    ) : phase === 'error' ? (
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => setPhase('form')}
          className="min-h-12 rounded-2xl border border-linea bg-superficie px-3 text-[15px] font-bold text-carbon hover:bg-caliza cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota"
        >
          {t.planBuildChange}
        </button>
        <button
          type="button"
          onClick={() => void build()}
          className="min-h-12 rounded-2xl bg-cantera px-3 text-[15px] font-bold text-sobre-cantera hover:bg-cantera-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota"
        >
          {t.planBuildRetry}
        </button>
      </div>
    ) : (
      <button
        type="button"
        disabled={phase === 'loading'}
        onClick={() => void build()}
        className="min-h-12 w-full rounded-2xl bg-cantera px-3 text-[15px] font-bold text-sobre-cantera hover:bg-cantera-2 disabled:cursor-wait disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota"
      >
        {phase === 'loading' ? t.planBuildLoading : t.planBuildGo}
      </button>
    );

  return (
    <Sheet
      open={open}
      onClose={onClose}
      closeLabel={t.view3dClose}
      title={showResult ? t.planResultTitle : t.planBuildOpen}
      subtitle={
        showResult && plan.stops.length === 0
          ? t.planResultEmptyTitle
          : showResult
          ? (plan.stops.length === 1 ? t.planResultSummaryOne : t.planResultSummary).replace('{n}', String(plan.stops.length)).replace('{min}', String(plan.totalMin))
          : t.planBuildSubtitle
      }
      footer={footer}
    >
      {phase === 'form' || phase === 'loading' ? (
        <div className="space-y-5" aria-busy={phase === 'loading'}>
          <Section title={t.planBuildTime}>
            <div role="radiogroup" aria-label={t.planBuildTime} className="flex flex-wrap gap-2">
              {PLAN_TIMES.map((m) => (
                <button key={m} type="button" role="radio" aria-checked={params.minutes === m} onClick={() => setParams((p) => ({ ...p, minutes: m }))} className={chip(params.minutes === m)}>
                  {t[`planBuildTime_${m}`]}
                </button>
              ))}
            </div>
            <button type="button" aria-pressed={!!params.hungry} onClick={() => setParams((p) => ({ ...p, hungry: !p.hungry }))} className={`${chip(!!params.hungry)} flex items-center gap-1.5`}>
              <UtensilsCrossed className="h-3.5 w-3.5 text-terracota" aria-hidden="true" />
              {t.planBuildHungry}
            </button>
          </Section>
          <Section title={t.planBuildInterests}>
            {PLAN_SHEET_INTERESTS.map((id) => {
              const on = !!params.interests?.includes(id);
              return (
                <button key={id} type="button" aria-pressed={on} onClick={() => toggleInterest(id)} className={chip(on)}>
                  {t[`planInterest_${id}`]}
                </button>
              );
            })}
          </Section>
          <Section title={t.planBuildBudget}>
            {PLAN_BUDGETS.map((b) => (
              <button key={b} type="button" aria-pressed={params.budget === b} onClick={() => toggle('budget', b)} className={`${chip(params.budget === b)} min-w-12 font-mono`}>
                {b}
              </button>
            ))}
          </Section>
          <Section title={t.planBuildMobility}>
            {PLAN_MOBILITIES.map((m) => {
              const on = (params.mobility ?? 'a-pie') === m;
              return (
                <button key={m} type="button" aria-pressed={on} onClick={() => setParams((p) => ({ ...p, mobility: m === 'a-pie' ? undefined : m }))} className={chip(on)}>
                  {t[`planMobility_${m}`]}
                </button>
              );
            })}
          </Section>
          {startNote}
          {wanted && <p className="text-xs font-semibold text-carbon">{t.planWantedForm.replace('{name}', wanted.name[language])}</p>}
        </div>
      ) : phase === 'error' ? (
        <div role="alert" className="space-y-1 rounded-2xl border border-linea bg-caliza p-4">
          <p className="font-bold">{t.planBuildError}</p>
          <p className="text-sm text-tenue">{t.planBuildErrorHint}</p>
        </div>
      ) : plan ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            {startNote}
            <button type="button" onClick={() => setPhase('form')} className="shrink-0 text-xs font-bold text-cantera underline underline-offset-2 cursor-pointer">
              {t.planBuildChange}
            </button>
          </div>
          {(plan.notes.length > 0 || dropped.length > 0 || removed || anotherFailed || wantedNote) && (
            <ul className="space-y-1 rounded-2xl bg-caliza px-3.5 py-2.5 text-xs leading-snug text-carbon" aria-live="polite">
              {wantedNote && <li className="font-semibold">{wantedNote}</li>}
              {anotherFailed && <li className="font-semibold">{t.planAnotherError}</li>}
              {removed && <li className="font-semibold">{t.planNoAlternative.replace('{name}', removed.name[language])}</li>}
              {dropped.length > 0 && <li className="font-semibold">{t.planDropped.replace('{names}', dropped.map((s) => s.name[language]).join(', '))}</li>}
              {plan.notes.map((n, i) => (
                <li key={i}>{n[language]}</li>
              ))}
            </ul>
          )}
          {plan.stops.length === 0 ? (
            <p role="status" className="text-sm text-tenue">
              {plan.emptyReason === 'sin-verificados' ? t.planResultNoVerified : t.planResultEmpty}
            </p>
          ) : (
            <ol className="space-y-2" aria-label={t.planResultTitle}>
              {plan.stops.map((s, i) => {
                const busy = busyStop === s.placeId;
                return (
                  <li key={s.placeId} className="flex gap-3 rounded-2xl border border-linea bg-superficie p-3">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-cantera text-sm font-extrabold text-sobre-cantera">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <b className="block text-[15px] leading-snug">{s.name[language]}</b>
                      <p className="mt-0.5 text-xs font-semibold text-carbon">
                        {[
                          t.planStopArrive.replace('{time}', time(s.arriveAt)),
                          t.planStopWalk.replace('{min}', String(s.walkMin)),
                          ...(s.waitMin ? [t.planStopWait.replace('{min}', String(s.waitMin))] : []),
                        ].join(' · ')}
                      </p>
                      <p className="mt-1 text-xs leading-snug text-tenue">{s.reason[language]}</p>
                      <button
                        type="button"
                        disabled={!!busyStop}
                        onClick={() => void another(i)}
                        className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-linea px-2.5 py-1 text-xs font-bold text-cantera hover:bg-caliza disabled:cursor-wait disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'motion-safe:animate-spin' : ''}`} aria-hidden="true" />
                        {busy ? t.planStopSearching : t.planStopAnother}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      ) : null}
    </Sheet>
  );
};
