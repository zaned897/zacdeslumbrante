// Etapa de cobro de PlataBús por fecha (#459, #467). Va aparte y sin fuentes para que la tarjeta de
// Planes la use sin cargar los datos completos: la guía se carga solo al tocar.

/** Primer día de operación y último de viajes gratis para todos, según cada versión de las notas. */
export const PLATABUS_START = '2026-12-11';
export const PLATABUS_FREE_UNTIL = { mayoria: '2026-12-31', minoria: '2027-01-31' } as const;

/** Fecha de hoy en Zacatecas (AAAA-MM-DD). Zacatecas no cambia de horario desde 2022. */
export function zacatecasToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(now);
}

/** «en-duda»: enero de 2027, cuando las notas no coinciden sobre si ya se cobra. */
export type FarePhase = 'antes' | 'gratis' | 'en-duda' | 'con-tarifa';

export function farePhase(today: string): FarePhase {
  if (today < PLATABUS_START) return 'antes';
  if (today <= PLATABUS_FREE_UNTIL.mayoria) return 'gratis';
  if (today <= PLATABUS_FREE_UNTIL.minoria) return 'en-duda';
  return 'con-tarifa';
}
