import React, { useCallback, useRef, useState } from 'react';
import { Language } from '../../types';
import { TRANSLATIONS } from '../../data/i18n';
import { Sheet } from './Sheet';

/** Por qué se muestra la hoja: crear cuenta o activar la ubicación (GPS o paseo de la mascota). */
export type PrivacyReason = 'cuenta' | 'ubicacion';

const SEEN_KEY = (reason: PrivacyReason) => `zacatecas_privacy_seen_${reason}_v1`;

function wasShown(reason: PrivacyReason): boolean {
  try {
    return localStorage.getItem(SEEN_KEY(reason)) === '1';
  } catch {
    return false;
  }
}

function markShown(reason: PrivacyReason) {
  try {
    localStorage.setItem(SEEN_KEY(reason), '1');
  } catch {
    // Sin almacenamiento (modo privado): la hoja puede volver a salir; no bloquea nada.
  }
}

interface PrivacySheetProps {
  reason: PrivacyReason | null;
  language: Language;
  onAccept: () => void;
  onDismiss: () => void;
}

/**
 * Hoja de privacidad (#97): qué se guarda y quién lo guarda, la primera vez que se crea una
 * cuenta o se activa la ubicación. PROTO: el aviso de privacidad es texto provisional hasta
 * decidir quién opera la app (responsable por definir).
 */
export const PrivacySheet: React.FC<PrivacySheetProps> = ({ reason, language, onAccept, onDismiss }) => {
  const t = TRANSLATIONS[language];
  const [noticeOpen, setNoticeOpen] = useState(false);
  if (!reason) return null;

  const location = reason === 'ubicacion';
  return (
    <Sheet
      open
      onClose={onDismiss}
      closeLabel={t.privacyClose}
      title={location ? t.privacyTitleLocation : t.privacyTitleAccount}
      footer={
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onDismiss}
            className="flex-1 py-2.5 rounded-full border border-linea bg-superficie text-sm font-semibold text-carbon hover:bg-caliza cursor-pointer"
          >
            {t.privacyNotNow}
          </button>
          <button
            type="button"
            onClick={onAccept}
            className="flex-1 py-2.5 rounded-full bg-cantera text-sobre-cantera text-sm font-bold hover:opacity-90 cursor-pointer"
          >
            {location ? t.privacyContinueLocation : t.privacyContinueAccount}
          </button>
        </div>
      }
    >
      <div className="space-y-3 text-sm">
        <div>
          <b className="block text-carbon">{t.privacyWhatTitle}</b>
          <p className="text-tenue">{t.privacyWhatBody}</p>
        </div>
        <div>
          <b className="block text-carbon">{t.privacyWhoTitle}</b>
          <p className="text-tenue">{t.privacyWhoBody}</p>
        </div>
        <button
          type="button"
          onClick={() => setNoticeOpen((v) => !v)}
          aria-expanded={noticeOpen}
          className="flex items-center gap-2 text-cantera font-semibold underline underline-offset-2 cursor-pointer"
        >
          {t.privacyNoticeLink}
          <span className="no-underline text-[9px] font-bold tracking-wider uppercase bg-terracota text-white rounded px-1.5 py-0.5">
            Demo
          </span>
        </button>
        {noticeOpen && <p className="text-xs text-tenue bg-caliza rounded-xl px-3 py-2.5">{t.privacyNoticeDraft}</p>}
      </div>
    </Sheet>
  );
};

/**
 * Pide pasar por la hoja de privacidad antes de una acción, una sola vez por dispositivo y por motivo.
 * `gate(reason, action)` corre la acción de inmediato si la hoja ya se mostró; si no, la muestra y
 * corre la acción solo si la persona acepta. `sheet` va en el árbol de quien la usa.
 */
export function usePrivacyGate(language: Language) {
  const [reason, setReason] = useState<PrivacyReason | null>(null);
  const pending = useRef<(() => void) | null>(null);

  const gate = useCallback((why: PrivacyReason, action: () => void) => {
    if (wasShown(why)) {
      action();
      return;
    }
    markShown(why);
    pending.current = action;
    setReason(why);
  }, []);

  const close = (accept: boolean) => {
    const action = pending.current;
    pending.current = null;
    setReason(null);
    if (accept) action?.();
  };

  const sheet = (
    <PrivacySheet reason={reason} language={language} onAccept={() => close(true)} onDismiss={() => close(false)} />
  );
  return { gate, sheet };
}
