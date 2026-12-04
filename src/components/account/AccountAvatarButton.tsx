import React from 'react';
import { UserRound } from 'lucide-react';
import { Language } from '../../types';
import { TRANSLATIONS } from '../../data/i18n';
import { useAccount } from './useAccount';

interface AccountAvatarButtonProps {
  language: Language;
  onClick: () => void;
  /** Fondo, borde y color del botón; por defecto los del encabezado de la app (la ciudad 3D usa vidrio, #112). */
  surface?: string;
}

const APP_SURFACE = 'border border-linea bg-superficie text-cantera hover:bg-caliza';

/** Botón redondo para el encabezado: foto de Google, inicial del correo o ícono si no hay sesión. */
export const AccountAvatarButton: React.FC<AccountAvatarButtonProps> = ({ language, onClick, surface = APP_SURFACE }) => {
  const t = TRANSLATIONS[language];
  const { user } = useAccount();
  const initial = (user?.name || user?.email || '').trim().charAt(0).toUpperCase();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t.accountOpen}
      title={user?.email ?? t.accountOpen}
      className={`w-9 h-9 grid place-items-center rounded-full overflow-hidden text-sm font-semibold cursor-pointer shrink-0 ${surface}`}
    >
      {user?.avatarUrl ? (
        <img src={user.avatarUrl} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
      ) : initial ? (
        initial
      ) : (
        <UserRound className="w-4 h-4" />
      )}
    </button>
  );
};
