import {
  PLATABUS_FACTS,
  PLATABUS_FREE_UNTIL,
  PLATABUS_SOURCES,
  PLATABUS_START,
  type PlatabusFact,
} from '../data/platabus.ts';

// PlataBús en el chat (#459): reconocer la pregunta, darle a Gemini los datos con fuente y
// un respaldo escrito por reglas si Gemini no contesta. PROTO: reglas con listas de palabras, es/en.

type Lang = 'es' | 'en';

function normalize(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '');
}

// «Plata Bus», «platabús», «el camión», «public transport». «tour bus» y «turibús» no son PlataBús.
const PLATABUS_RE =
  /\bplata ?bus\b|\btransporte (?:publico|urbano)\b|\bpublic (?:transport|transit)(?:ation)?\b|\bcamion(?:es)?\b|\bautobus(?:es)?\b|\b(?<!tour )bus(?:es)?\b/;

/** ¿La pregunta es sobre PlataBús o el transporte público de la ciudad? */
export function asksAboutPlatabus(message: string): boolean {
  return PLATABUS_RE.test(normalize(message));
}

/** Fecha de hoy en Zacatecas (AAAA-MM-DD). Zacatecas no cambia de horario desde 2022. */
export function zacatecasToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(now);
}

/** Etapa de cobro según la fecha. «en-duda»: enero de 2027, cuando las fuentes no coinciden. */
export type FarePhase = 'antes' | 'gratis' | 'en-duda' | 'con-tarifa';

export function farePhase(today: string): FarePhase {
  if (today < PLATABUS_START) return 'antes';
  if (today <= PLATABUS_FREE_UNTIL.mayoria) return 'gratis';
  if (today <= PLATABUS_FREE_UNTIL.minoria) return 'en-duda';
  return 'con-tarifa';
}

/** Número de cada fuente en la lista que se manda al chat, empezando en 1. */
export function sourceNumber(id: string): number {
  const i = PLATABUS_SOURCES.findIndex((s) => s.id === id);
  if (i < 0) throw new Error(`Fuente de PlataBús desconocida: ${id}`);
  return i + 1;
}

// Hasta tres citas por dato, en orden: más chips saturan la respuesta. La lista completa va aparte.
function cite(ids: readonly string[]): string {
  return ids
    .map(sourceNumber)
    .sort((a, b) => a - b)
    .slice(0, 3)
    .map((n) => `[${n}]`)
    .join('');
}

/** La lista de fuentes con el formato del evento `sources` del chat. */
export function platabusSources(): { n: number; title: string; url: string; fetchedAt: string }[] {
  return PLATABUS_SOURCES.map((s, i) => ({ n: i + 1, title: s.title, url: s.url, fetchedAt: s.readOn }));
}

const STATUS_LABEL: Record<PlatabusFact['status'], string> = {
  verificado: 'VERIFICADO',
  'en-conflicto': 'EN CONFLICTO',
  'sin-verificar': 'SIN VERIFICAR (una sola fuente)',
};

function factLine(f: PlatabusFact): string {
  const claims = f.claims.map((c) => `${c.value.es} ${cite(c.sources)}`).join(' / contra / ');
  return `- ${f.label.es} [${STATUS_LABEL[f.status]}]: ${claims}`;
}

function phaseLine(phase: FarePhase): string {
  switch (phase) {
    case 'antes':
      return 'Hoy el sistema aún no opera.';
    case 'gratis':
      return 'Hoy todas las fuentes coinciden en que los viajes son gratis; la tarifa empieza al terminar la gratuidad.';
    case 'en-duda':
      return 'Hoy es enero de 2027: la mayoría de las fuentes dice que ya se cobra la tarifa, pero una dice que sigue gratis hasta el 31 de enero. Dilo así y pide confirmarlo antes de subir.';
    case 'con-tarifa':
      return 'Hoy ya se cobra la tarifa según todas las fuentes.';
  }
}

/** Bloque del prompt cuando la pregunta trata de PlataBús. */
export function platabusInstruction(lang: Lang, today: string): string {
  const sources = PLATABUS_SOURCES.map((s, i) => `[${i + 1}] ${s.title}, ${s.published} (${s.url})`).join('\n');
  return `
PLATABÚS (TRANSPORTE PÚBLICO DE ZACATECAS Y GUADALUPE):
La pregunta trata del transporte público. Usa solo estos datos; ninguno viene de una página oficial del sistema, sino de prensa que cita a Seduvot o al Gobierno del Estado. Hoy es ${today} en Zacatecas.
${phaseLine(farePhase(today))}
${PLATABUS_FACTS.map(factLine).join('\n')}

Fuentes (cítalas con su número, p. ej. [1], junto al dato):
${sources}

Reglas:
- Un dato EN CONFLICTO no se da como seguro: di que las fuentes no coinciden y da las dos versiones con su cita.
- Un dato SIN VERIFICAR va con «${lang === 'en' ? 'according to a single report' : 'según una sola nota'}».
- No des rutas, paradas, recorridos, horas de paso, tiempos de llegada ni qué camión tomar: no están confirmados. Dilo y sugiere confirmarlo con Seduvot (seduvot.zacatecas.gob.mx) o en la parada.
- El horario de operación no es la hora a la que pasa un camión. Si preguntan a qué hora pasa, di que no hay horas de paso confirmadas y da el horario de operación con su cita.
- En la línea [LUGARES: …] pon solo los lugares que la pregunta nombra; Zacatecas y Guadalupe como cobertura del sistema no cuentan.
- Si preguntan por autobuses foráneos o de otro municipio, aclara que PlataBús cubre solo Zacatecas y Guadalupe.
- No cites las fuentes de la lista general de turismo para estos datos.`;
}

function claimText(f: PlatabusFact, lang: Lang): string {
  const [first, ...rest] = f.claims;
  const main = `${first.value[lang]} ${cite(first.sources)}`;
  if (rest.length === 0) return main;
  const other = rest.map((c) => `${c.value[lang]} ${cite(c.sources)}`).join('; ');
  return lang === 'en' ? `${main} (another report says ${other})` : `${main} (otra nota dice ${other})`;
}

function fact(id: string): PlatabusFact {
  const f = PLATABUS_FACTS.find((x) => x.id === id);
  if (!f) throw new Error(`Dato de PlataBús desconocido: ${id}`);
  return f;
}

/** Respaldo sin Gemini: lo básico con sus citas y lo que falta por confirmar. */
export function platabusFallbackText(lang: Lang, today: string): string {
  const phase = farePhase(today);
  const free = fact('gratuidad');
  const fare = fact('tarifa');
  const transfer = fact('transbordo');
  const es = lang === 'es';

  const now: Record<FarePhase, string> = {
    antes: es ? 'PlataBús aún no opera.' : 'PlataBús is not running yet.',
    gratis: es
      ? `Hoy PlataBús es gratis, ${claimText(free, 'es')}.`
      : `PlataBús is free today, ${claimText(free, 'en')}.`,
    'en-duda': es
      ? `Las fuentes no coinciden sobre si hoy ya se cobra: la mayoría dice que la gratuidad terminó el 31 de diciembre ${cite(free.claims[0].sources)} y una dice que sigue hasta el 31 de enero ${cite(free.claims[1].sources)}. Confírmalo antes de subir.`
      : `Reports disagree on whether fares apply today: most say free rides ended on December 31 ${cite(free.claims[0].sources)}, one says they last until January 31 ${cite(free.claims[1].sources)}. Check before you board.`,
    'con-tarifa': es ? 'Ya se cobra la tarifa.' : 'Fares now apply.',
  };

  const lines = [
    now[phase],
    `- ${fact('horario-lv').label[lang]}: ${claimText(fact('horario-lv'), lang)}.`,
    `- ${fact('horario-sabado').label[lang]}: ${claimText(fact('horario-sabado'), lang)}; ${fact('horario-domingo').label[lang].toLowerCase()}: ${claimText(fact('horario-domingo'), lang)}.`,
    `- ${fare.label[lang]}: ${claimText(fare, lang)}.`,
    `- ${transfer.label[lang]}: ${claimText(transfer, lang)}.`,
    es
      ? 'Rutas, paradas y horas de paso aún no están confirmadas: verifícalas con Seduvot o en la parada.'
      : 'Routes, stops and arrival times are not confirmed yet: check with Seduvot or at the stop.',
  ];
  return lines.join('\n');
}
