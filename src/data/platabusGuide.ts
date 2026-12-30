import { PLATABUS_FACTS, PLATABUS_SOURCES, type PlatabusFact } from './platabus.ts';

// Lo que la guía de PlataBús (#467) calcula de los datos, aparte del componente para probarlo
// sin navegador. Los textos van en i18n.ts.

type Lang = 'es' | 'en';

export type BadgeKind = 'verificado' | 'una' | 'choca' | 'nada';

export interface Badge {
  kind: BadgeKind;
  /** Notas que respaldan el dato (la versión con más notas si hay conflicto). */
  n: number;
}

export function platabusFact(id: string): PlatabusFact {
  const f = PLATABUS_FACTS.find((x) => x.id === id);
  if (!f) throw new Error(`Dato de PlataBús desconocido: ${id}`);
  return f;
}

/** Cómo se marca un dato en la guía: verde con 2+ notas, punteado con una, rojo si no coinciden. */
export function badgeFor(f: PlatabusFact): Badge {
  const n = f.claims[0].sources.length;
  if (f.status === 'en-conflicto') return { kind: 'choca', n };
  if (f.status === 'sin-verificar') return { kind: 'una', n };
  return { kind: 'verificado', n };
}

/** Las dos versiones de un dato en conflicto: la de más notas primero. */
export function conflictParts(f: PlatabusFact, lang: Lang): { n: number; a: string; b: string } {
  if (f.claims.length < 2) throw new Error(`${f.id} no está en conflicto`);
  const [main, other] = f.claims;
  return { n: main.sources.length, a: main.value[lang], b: other.value[lang] };
}

/** Rellena «{clave}» de un texto de i18n. */
export function fill(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m));
}

/** «29 de diciembre» o «December 29» para una fecha AAAA-MM-DD, sin depender de la zona del aparato. */
export function dayLabel(date: string, lang: Lang): string {
  return new Intl.DateTimeFormat(lang === 'es' ? 'es-MX' : 'en-US', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(
    new Date(`${date}T12:00:00Z`),
  );
}

/** Rango de publicación y última revisión de las fuentes, para la línea de fuentes. */
export function sourcesSpan(lang: Lang): { n: number; from: string; to: string; checked: string } {
  const published = PLATABUS_SOURCES.map((s) => s.published).sort();
  const read = PLATABUS_SOURCES.map((s) => s.readOn).sort();
  return {
    n: PLATABUS_SOURCES.length,
    from: dayLabel(published[0], lang),
    to: dayLabel(published[published.length - 1], lang),
    checked: dayLabel(read[read.length - 1], lang),
  };
}
