import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { planDisplayText } from '../components/app/planDisplayText';
import { streamChat } from '../components/app/chatStream';

const recovery = 'Completa el paseo desde Planes.';
const prose = 'Vamos a dar un paseo.';

describe('Metadatos PLAN en el chat (#430)', () => {
  test('oculta un marcador válido y no inventa un paseo a partir de criterios', () => {
    const raw = prose + '\n[PLAN: {"minutes":60,"interests":["museos","cafe"]}]';
    assert.equal(planDisplayText(raw), prose + '\n');
    assert.equal(planDisplayText(raw, recovery), prose + '\n\n' + recovery);
  });

  test('no deja ver ni un fragmento de control mientras llegan los eventos', () => {
    let raw = prose + '\n';
    for (const chunk of '[PLAN: {"minutes":60,"interests":["museos"]}]') {
      raw += chunk;
      assert.equal(planDisplayText(raw), prose + '\n');
    }
  });

  test('oculta marcadores parciales o inválidos y ofrece recuperación al terminar', () => {
    for (const marker of ['[P', '[PL', '[PLA', '[PLAN', '[PLAN: {"minu', '[PLAN: inválido]', '[plan: {"minutes":"no"}]']) {
      assert.equal(planDisplayText(marker), '');
      assert.equal(planDisplayText(marker, recovery), recovery);
    }
  });

  test('conserva texto normal a ambos lados de un marcador y no corta con corchetes en cadenas', () => {
    const raw = prose + ' [PLAN: {"value":"[x]","nested":[[1]]}] Trae agua.';
    assert.equal(planDisplayText(raw), prose + '  Trae agua.');
    assert.equal(planDisplayText(raw, recovery), prose + '  Trae agua.\n\n' + recovery);
  });

  test('no modifica texto sin plan, Markdown ni marcadores que no sean PLAN', () => {
    for (const raw of ['Hola, ¿cómo estás?', 'Busca [Museos] y [1].', 'Texto [LUGARES: lugar]', 'Un texto que acaba en [']) {
      assert.equal(planDisplayText(raw, recovery), raw);
    }
  });
});

test('el cliente SSE del asistente en la ficha no pinta control entre eventos', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response([
    'Te ayudo con el paseo.\n', '[P', 'LAN: {"minutes":', '60}]',
  ].map((chunk) => `data: ${JSON.stringify({ chunk })}\n\n`).join('') + 'data: [DONE]\n\n'));

  const frames: string[] = [];
  const result = await streamChat({
    message: 'Arma un paseo de una hora por el Centro',
    history: [],
    language: 'es',
    activeKnowledgeUrls: [],
    onText: (frame) => frames.push(frame),
    onSources: () => {},
  });
  assert.ok(frames.length > 1);
  assert.ok(frames.every((frame) => !/\[P|minutes/.test(frame)));
  assert.match(result, /Te ayudo con el paseo\.[\s\S]+Arma tu paseo/);
  assert.equal(frames.at(-1), result);
});
