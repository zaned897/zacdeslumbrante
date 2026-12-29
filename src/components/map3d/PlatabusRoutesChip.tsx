import React from 'react';
import { Bus } from 'lucide-react';
import type { Language } from '../../types';
import { TRANSLATIONS } from '../../data/i18n';

interface Props {
  language: Language;
  /** Rutas encendidas; con alguna, el chip queda marcado. */
  active: boolean;
  onOpen: () => void;
}

/** Botón «PlataBús» al inicio de la fila de Filtros (#474, propuesta W). No carga rutas: solo abre el submenú. */
export const PlatabusRoutesChip: React.FC<Props> = ({ language, active, onOpen }) => {
  const t = TRANSLATIONS[language];
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-haspopup="dialog"
      aria-pressed={active}
      className={`jelly flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-bold shadow-sm cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9A3412] ${
        active ? 'bg-[#9A3412] text-white' : 'glass text-stone-900 hover:bg-white/70'
      }`}
    >
      <Bus className="h-3.5 w-3.5" aria-hidden="true" />
      {t.busRoutesChip}
    </button>
  );
};
