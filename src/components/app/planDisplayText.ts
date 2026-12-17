const PLAN_PREFIX = '[PLAN:';

/** Devuelve el cierre del marcador, sin confundirlo con arrays o cadenas del JSON. */
function endOfControl(text: string, start: number): number {
  let strings = false;
  let escaped = false;
  let arrays = 0;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (strings) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') strings = false;
    } else if (ch === '"') strings = true;
    else if (ch === '[') arrays++;
    else if (ch === ']' && arrays === 0) return i;
    else if (ch === ']') arrays--;
  }
  return -1;
}

/**
 * Texto visible del stream de chat (#430). El protocolo legado solo da criterios,
 * no un paseo que la UI pueda abrir. Nunca mostramos ni ejecutamos el marcador.
 * `recovery` se suministra al terminar; mientras tanto se reserva el prefijo parcial.
 */
export function planDisplayText(raw: string, recovery?: string): string {
  const markers = /\[PLAN:|\[PLAN$/gi;
  let found = false;
  let offset = 0;
  let visible = '';
  for (let marker = markers.exec(raw); marker; marker = markers.exec(raw)) {
    found = true;
    visible += raw.slice(offset, marker.index);
    const end = endOfControl(raw, markers.lastIndex);
    offset = end < 0 ? raw.length : end + 1;
    if (end < 0) break;
    markers.lastIndex = offset;
  }

  let tail = raw.slice(offset);
  if (recovery === undefined) {
    // Un marcador cortado entre eventos SSE no debe asomarse ni un cuadro.
    for (let size = PLAN_PREFIX.length - 1; size > 0; size--) {
      if (tail.toUpperCase().endsWith(PLAN_PREFIX.slice(0, size))) {
        tail = tail.slice(0, -size);
        break;
      }
    }
  }
  if (recovery !== undefined) {
    // Un corte al inicio de la línea de control también necesita recuperación.
    const partialLine = /(?:^|\r?\n)[ \t]*\[P(?:L(?:A)?)?$/i.exec(tail);
    if (partialLine) {
      found = true;
      tail = tail.slice(0, partialLine.index);
    }
  }
  visible += tail;

  if (!found || recovery === undefined) return visible;
  return [visible.trimEnd(), recovery].filter(Boolean).join('\n\n');
}
