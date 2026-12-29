import type { SourceCitation } from '../types';

// Limpieza del texto del modelo antes de pintarlo en el chat. Va aparte de ChatMessageItem
// para poder probarla sin navegador.

const SOURCES_HEADING =
  /^(?:#{1,4}\s*)?[*_]*(?:official\s+|fuentes?\s+)?(?:sources?|oficiales|fuentes?)(?:\s+(?:consulted|consultadas|oficiales|used|utilizadas)){0,2}\s*:?[*_]*\s*:?$/i;

/** Quita metadatos, líneas de fuente (se listan aparte), separadores y lo que quede vacío. */
export function chatDisplayText(raw: string): string {
  const text = raw
    .replace(/\[LUGARES(?:_MENCIONADOS)?:[^\]]+\]/gi, '')
    .replace(/\[GAP_DECLARADO:[^\]]+\]/gi, '')
    .replace(/\[(?:FUENTES?|SOURCES?):[^\]]*\]/gi, '')
    // "[1] (https://…)": la URL ya está en la lista de fuentes
    .replace(/(\[\d{1,2}\])\s*\((https?:\/\/[^\s)]+)\)/g, '$1')
    .replace(/\((https?:\/\/[^\s)]+)\)/g, '$1')
    // «eventos [Fuente: …].» dejaba un espacio antes del punto
    .replace(/(\S) +(?=[.,;:](?:\s|$))/g, '$1')
    // «[1, 2]» → «[1][2]», que es como se pintan los chips
    .replace(/\[(\d{1,2}(?:\s*,\s*\d{1,2})+)\]/g, (_, list: string) => list.split(',').map((n) => `[${n.trim()}]`).join(''));

  const lines = text
    .split('\n')
    // Al quitar «[Fuente: …]» de una lista quedaba la viñeta sola; «---» es Markdown sin pintar.
    .filter((l) => !/^\s*(?:[-•*]|\d+\.)\s*$/.test(l) && !/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(l));

  // El encabezado de fuentes sobra: la lista numerada va debajo de la respuesta.
  while (lines.length > 0) {
    const last = lines[lines.length - 1].trim();
    if (last && !SOURCES_HEADING.test(last)) break;
    lines.pop();
  }
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** Las que la respuesta nombra en «[Fuente: <nombre> · …]». */
export function namedSources<T extends { title: string }>(raw: string, sources: T[]): T[] {
  const named = (raw.match(/\[(?:FUENTES?|SOURCES?):[^\]]*\]/gi) ?? []).join('\n').toLowerCase();
  return named ? sources.filter((s) => s.title && named.includes(s.title.toLowerCase())) : [];
}

/**
 * Fuentes que la respuesta sí usó, con su número original: las citadas como [n], por su URL o
 * por su nombre en «[Fuente: …]». El servidor manda todos los fragmentos que encontró.
 */
export function usedSources(raw: string, sources: SourceCitation[]): { n: number; source: SourceCitation }[] {
  const text = raw.toLowerCase();
  const named = new Set(namedSources(raw, sources));
  const cited = new Set([...raw.matchAll(/\[(\d{1,2}(?:\s*,\s*\d{1,2})*)\]/g)].flatMap((m) => m[1].split(',').map(Number)));
  return sources
    .map((source, i) => ({ n: i + 1, source }))
    .filter(
      ({ n, source }) =>
        cited.has(n) ||
        (source.url && text.includes(source.url.toLowerCase().replace(/\/$/, ''))) ||
        named.has(source),
    );
}
