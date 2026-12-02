import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Footprints, PawPrint, Play, Route } from 'lucide-react';
import type { Language } from '../../types';
import type { Tour } from '../../types/scene3d';
import { TRANSLATIONS } from '../../data/i18n';
import { ZACATECAS_PLACES } from '../../data/places';
import { progress } from '../../progress/progressStore';
import { isTired, moodOf, type PetState } from '../../pet/petEngine';
import { readPetNow, startWalkNow } from '../../pet/walkNow';
import { rankOf } from '../../pet/resources';
import { AnimalSprite } from '../pet/AnimalSprite';
import { Sheet } from '../app/Sheet';
import type { PrivacyReason } from '../app/PrivacySheet';

/**
 * La mascota como la vería ahora la pestaña Mascota. A propósito no usa `usePet`: su reloj contaría
 * aquí las visitas de Explorar y la pestaña ya no avisaría al abrirla qué encontró en cada parada.
 */
function usePetNow(): PetState | null {
  const [pet, setPet] = useState(() => readPetNow());
  useEffect(() => {
    const update = () => setPet(readPetNow());
    const off = progress.subscribe((key) => {
      if (key === 'pet' || key === 'visits') update();
    });
    const id = setInterval(update, 60_000);
    return () => {
      off();
      clearInterval(id);
    };
  }, []);
  return pet;
}

const stopCount = (tour: Tour) => new Set(tour.stops.map((s) => s.placeId)).size;

// Los dos botones caben en una fila desde 375 px (crecen a partir de su texto); más angosto, van en dos filas.
// Con «Arma tu paseo» (#167) son tres: el principal ocupa su fila y los otros dos van juntos debajo.
const button =
  'flex min-h-11 flex-auto items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl px-1.5 text-sm font-bold cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9A3412]';
const primary = `${button} bg-[#9A3412] text-white shadow-sm hover:bg-[#7C2D12]`;
const secondary = `${button} border border-[#9A3412]/25 bg-white/80 text-[#9A3412] hover:bg-white`;

const Bubble: React.FC<{ size: number; children: React.ReactNode }> = ({ size, children }) => (
  <span
    className="grid shrink-0 place-items-center rounded-full bg-[#FBE7DF] ring-[3px] ring-white/85 shadow-sm"
    style={{ width: size, height: size }}
  >
    {children}
  </span>
);

interface PetCardProps {
  language: Language;
  /** Los mismos recorridos de la rueda (#310). */
  tours: Tour[];
  /** El que se ofrece primero si no hay paseo en curso. */
  firstTourId?: string;
  /** «Recorrido»: el recorrido animado. */
  onTour: () => void;
  /** «Explorar libre», y después de «Salir» para llegar a las paradas. */
  onExplore: () => void;
  /** Hoja de privacidad la primera vez que se usa la ubicación (#97), como en la pestaña Mascota. */
  gate: (why: PrivacyReason, action: () => void) => void;
  /** Alto de la tarjeta en px, para subir los chips de avisos encima (#309). */
  onHeight?: (px: number) => void;
  /** «Arma tu paseo» (#167): la hoja del plan del agente; sin él, no hay botón. */
  onBuildPlan?: () => void;
  className?: string;
}

/**
 * Tarjeta de la mascota en la ciudad 3D (#112, Propuesta F): su ánimo y sus acciones. «Sacar a pasear»
 * abre la lista de recorridos y «Arma tu paseo» (#167), la hoja del plan del agente; sin mascota, la
 * tarjeta invita a adoptar una en la pestaña Mascota.
 */
export const PetCard: React.FC<PetCardProps> = ({ language, tours, firstTourId, onTour, onExplore, gate, onHeight, onBuildPlan, className = '' }) => {
  const t = TRANSLATIONS[language];
  const main = onBuildPlan ? `${primary} basis-full` : primary;
  // Junto a «Sacar a pasear» (o a «Adoptar»): no hace falta mascota para armar el paseo.
  const buildPlan = onBuildPlan && (
    <button type="button" onClick={onBuildPlan} aria-haspopup="dialog" className={secondary}>
      <Route className="h-4 w-4" aria-hidden="true" />
      {t.planBuildOpen}
    </button>
  );
  const pet = usePetNow();
  const [walkOpen, setWalkOpen] = useState(false);
  const [choice, setChoice] = useState<string | null>(null);
  const cardRef = useRef<HTMLElement>(null);
  // Con y sin mascota la tarjeta es otro elemento: se vuelve a medir el nuevo.
  const hasPet = pet !== null;

  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el || !onHeight) return;
    const report = () => onHeight(el.offsetHeight);
    report();
    const observer = new ResizeObserver(report);
    observer.observe(el);
    return () => observer.disconnect();
  }, [onHeight, hasPet]);

  const placeName = (id: string) => {
    const place = ZACATECAS_PLACES.find((p) => p.id === id);
    return place ? (language === 'es' ? place.nameEs : place.name) : id;
  };

  if (!pet) {
    return (
      <section ref={cardRef} aria-label={t.petAdoptTitle} className={`glass-sheet p-3.5 text-stone-900 ${className}`}>
        <div className="flex items-center gap-3">
          <Bubble size={60}>
            <AnimalSprite species="gatito" design={0} size={52} />
          </Bubble>
          <div className="min-w-0 flex-1">
            <p className="text-base font-extrabold leading-tight">{t.petAdoptTitle}</p>
            <p className="mt-0.5 text-[13px] leading-snug text-stone-700">{t.petCardAdoptText}</p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {/* La pestaña Mascota tiene la adopción (#mascota). */}
          <a href="#mascota" className={main}>
            <PawPrint className="h-4 w-4" aria-hidden="true" />
            {t.petAdopt}
          </a>
          {buildPlan}
          <button type="button" onClick={onTour} className={secondary}>
            <Play className="h-4 w-4" aria-hidden="true" />
            {t.petCardTour}
          </button>
        </div>
      </section>
    );
  }

  const mood = moodOf(pet);
  const tired = isTired(pet);
  const walk = pet.walk;
  const nextStop = walk ? walk.stopPlaceIds.find((id) => !walk.visited.includes(id)) : undefined;
  const speech = walk && nextStop ? t.petSay_walk.replace('{place}', placeName(nextStop)) : tired ? t.petSay_tired : t[`petSay_${mood}`];
  const sprite = (size: number) => (
    <AnimalSprite species={pet.species} design={pet.design} mood={mood} tired={tired} walking={!!walk} upgrades={rankOf(pet.inventory).unlocked} size={size} />
  );
  // Si ya va de paseo, se ofrece ese; si no, el de la vista o el primero.
  const chosen = tours.find((x) => x.id === (choice ?? walk?.tourId ?? firstTourId)) ?? tours[0];
  const continuing = !!walk && walk.tourId === chosen?.id;
  // Cansada no empieza otro paseo (como en la pestaña Mascota), pero sí puede seguir el que lleva.
  const canGo = !!chosen && (continuing || !tired);

  const go = () => {
    if (!chosen || !canGo) return;
    setWalkOpen(false);
    gate('ubicacion', () => {
      if (!continuing) startWalkNow(chosen.id, chosen.stops.map((s) => s.placeId));
      onExplore();
    });
  };

  return (
    <>
      <section ref={cardRef} aria-label={pet.name} className={`glass-sheet p-3.5 text-stone-900 ${className}`}>
        <div className="flex items-center gap-3">
          <Bubble size={60}>{sprite(54)}</Bubble>
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-extrabold leading-tight">{pet.name}</p>
            <p className="mt-0.5 text-[13px] leading-snug text-stone-700">{speech}</p>
            <div className="mt-1.5 flex items-center gap-2">
              <span className="text-[11px] font-semibold text-stone-600">{t.petMoodLabel}</span>
              <span
                role="meter"
                aria-label={t.petMoodLabel}
                aria-valuenow={Math.round(pet.mood)}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-1.5 flex-1 overflow-hidden rounded-full bg-stone-900/10"
              >
                <span className="block h-full rounded-full bg-[#D97706] transition-[width] duration-500" style={{ width: `${pet.mood}%` }} />
              </span>
            </div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => setWalkOpen(true)} aria-haspopup="dialog" className={main}>
            <Footprints className="h-4 w-4" aria-hidden="true" />
            {t.petWalkTitle}
          </button>
          {buildPlan}
          <button type="button" onClick={onTour} className={secondary}>
            <Play className="h-4 w-4" aria-hidden="true" />
            {t.petCardTour}
          </button>
        </div>
      </section>

      <Sheet
        open={walkOpen}
        onClose={() => setWalkOpen(false)}
        closeLabel={t.view3dClose}
        leading={<Bubble size={44}>{sprite(38)}</Bubble>}
        title={t.petWalkTitle}
        subtitle={tired && !walk ? t.petWalkTooTired : t.petWalkWith.replace('{name}', pet.name)}
        footer={
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={go}
              disabled={!canGo}
              className="min-h-12 rounded-2xl bg-cantera px-3 text-[15px] font-bold text-sobre-cantera hover:bg-cantera-2 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota"
            >
              {t.petWalkStart}
            </button>
            <button
              type="button"
              onClick={() => {
                setWalkOpen(false);
                onExplore();
              }}
              className="min-h-12 rounded-2xl bg-[#2563EB] px-3 text-[15px] font-bold text-white hover:bg-[#1D4ED8] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/50"
            >
              {t.petWalkFree}
            </button>
          </div>
        }
      >
        <div role="radiogroup" aria-label={t.view3dTourPick} className="space-y-2">
          {tours.map((x) => {
            const on = x.id === chosen?.id;
            const doing = walk?.tourId === x.id;
            return (
              <button
                key={x.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setChoice(x.id)}
                className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota ${
                  on ? 'border-cantera bg-cita' : 'border-linea bg-superficie hover:bg-caliza'
                }`}
              >
                <b className="min-w-0 text-[15px] font-bold leading-snug">{x.title[language]}</b>
                <small className="shrink-0 text-xs text-tenue">
                  {doing && walk
                    ? t.petWalkProgress.replace('{done}', String(walk.visited.length)).replace('{total}', String(walk.stopPlaceIds.length))
                    : t.petWalkStops.replace('{count}', String(stopCount(x)))}
                </small>
              </button>
            );
          })}
        </div>
      </Sheet>
    </>
  );
};
