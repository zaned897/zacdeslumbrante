import React, { useEffect, useState } from 'react';
import type { Language } from '../../types';
import { TRANSLATIONS } from '../../data/i18n';

const STORAGE_KEY = 'zacatecas_gestos_vistos_v1';
/** Lo que dura a la vista si nadie la toca (#293). */
export const GESTURE_HELP_MS = 3000;

/** Si no se puede leer `localStorage` (modo privado, bloqueado), al menos no sale dos veces en la misma visita. */
let shownThisVisit = false;

function alreadySeen(): boolean {
  if (shownThisVisit) return true;
  try {
    return localStorage.getItem(STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

function markSeen(): void {
  shownThisVisit = true;
  try {
    localStorage.setItem(STORAGE_KEY, '1');
  } catch {
    // Sin almacenamiento basta con la marca de esta visita.
  }
}

/**
 * Ayuda de gestos de la primera visita a la ciudad 3D (#293, propuesta N): mover, girar e inclinar, y
 * acercar. Sale una sola vez, cuando la ciudad está lista y libre (`active`), y se cierra sola a los
 * 3 s o con el primer toque, tecla o rueda. No recibe toques: el primer gesto llega al mapa y la cierra.
 * Con mouse dice clic izquierdo, clic derecho y rueda, como la tabla de la propuesta N.
 */
export const GestureHelp: React.FC<{ active: boolean; language: Language }> = ({ active, language }) => {
  const [open, setOpen] = useState(false);
  const [mouse] = useState(() => typeof window !== 'undefined' && window.matchMedia?.('(hover: hover) and (pointer: fine)').matches === true);

  useEffect(() => {
    if (!active || alreadySeen()) return;
    markSeen();
    setOpen(true);
  }, [active]);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const timer = window.setTimeout(close, GESTURE_HELP_MS);
    // En captura: OrbitControls captura el puntero y no deja burbujear lo demás.
    window.addEventListener('pointerdown', close, true);
    window.addEventListener('keydown', close, true);
    window.addEventListener('wheel', close, { capture: true, passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', close, true);
      window.removeEventListener('keydown', close, true);
      window.removeEventListener('wheel', close, { capture: true });
    };
  }, [open]);

  if (!open) return null;
  const t = TRANSLATIONS[language];
  const gestures = mouse
    ? [
        { glyph: '☝︎', title: t.view3dGestureMoveMouse, hint: t.view3dGestureMoveHint },
        { glyph: '✌︎', title: t.view3dGestureTurnMouse, hint: t.view3dGestureTurnHint },
        { glyph: '⤢', title: t.view3dGestureZoomMouse, hint: t.view3dGestureZoomHint },
      ]
    : [
        { glyph: '☝︎', title: t.view3dGestureMove, hint: t.view3dGestureMoveHint },
        { glyph: '✌︎', title: t.view3dGestureTurn, hint: t.view3dGestureTurnHint },
        { glyph: '⤢', title: t.view3dGestureZoom, hint: t.view3dGestureZoomHint },
      ];

  return (
    <div
      role="status"
      aria-live="polite"
      className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 p-6 bg-stone-900/55 text-white pointer-events-none"
    >
      <b className="text-sm">{t.view3dGesturesTitle}</b>
      <ul className="w-full max-w-xs flex flex-col gap-2.5">
        {gestures.map((g) => (
          // Desenfoque leve: las etiquetas de la ciudad no se cruzan con el texto (solo 3 s, en tres renglones).
          <li key={g.title} className="flex items-center gap-2.5 rounded-xl bg-white/12 backdrop-blur-sm px-2.5 py-2 text-xs">
            <span aria-hidden="true" className="flex-none w-[34px] h-[34px] rounded-full bg-white text-[#9A3412] grid place-items-center text-base">
              {g.glyph}
            </span>
            <span>
              <b className="block text-[13px]">{g.title}</b>
              {g.hint}
            </span>
          </li>
        ))}
      </ul>
      <small className="text-[10.5px] opacity-80">{mouse ? t.view3dGesturesFootMouse : t.view3dGesturesFoot}</small>
    </div>
  );
};
