import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chatDisplayText, usedSources } from './chatDisplayText.ts';

const SOURCES = [
  { title: 'Museo de Arte Abstracto Manuel Felguérez', url: 'https://maamf.com.mx/', verificationDate: '2026-10-22' },
  { title: 'Sistema de Información Cultural — Museos de Zacatecas', url: 'https://sic.cultura.gob.mx/lista.php', verificationDate: '2026-10-22' },
];

test('quitar las citas no deja viñetas vacías ni el encabezado de fuentes (reporte del 28 dic)', () => {
  const raw = [
    'Combine your visit with the *Acueducto El Cubo*.',
    '',
    '---',
    '',
    '### Official Sources Consulted:',
    '* [Fuente: Museos de Zacatecas — Red Turística · Revisado 2026-10-15]',
    '* [Fuente: Sistema de Información Cultural · Revisado 2026-10-15]',
    '* [Source: INAH · Reviewed 2026-10-15]',
    '',
    '[LUGARES: museo-francisco-goitia, acueducto-el-cubo]',
  ].join('\n');
  assert.equal(chatDisplayText(raw), 'Combine your visit with the *Acueducto El Cubo*.');
});

test('conserva párrafos, listas y citas numeradas', () => {
  const raw = 'Puedes ver:\n\n- Pintura [1] (https://a.mx/x)\n- Jardines [1, 2]';
  assert.equal(chatDisplayText(raw), 'Puedes ver:\n\n- Pintura [1]\n- Jardines [1][2]');
});

test('no borra una frase que habla de fuentes', () => {
  for (const raw of ['La Fuente de los Faroles es de 1958.', 'Fuente de los Faroles', 'Las fuentes de la plaza']) {
    assert.equal(chatDisplayText(raw), raw);
  }
});

test('solo lista las fuentes que la respuesta citó, con su número', () => {
  assert.deepEqual(usedSources('Abre de martes a domingo [2].', SOURCES).map((s) => s.n), [2]);
  assert.deepEqual(usedSources('Hay pintura [1, 2].', SOURCES).map((s) => s.n), [1, 2]);
  assert.deepEqual(
    usedSources('Hay pintura. [Fuente: Sistema de Información Cultural — Museos de Zacatecas · Revisado 2026-10-15]', SOURCES).map((s) => s.n),
    [2],
  );
  assert.deepEqual(usedSources('Mira https://maamf.com.mx/ antes de ir.', SOURCES).map((s) => s.n), [1]);
  assert.deepEqual(usedSources('El Felguérez queda cerca.', SOURCES), []);
});

test('al quitar una cita no queda un espacio antes del punto', () => {
  assert.equal(chatDisplayText('Hay recitales [Fuente: SIC · Revisado 2026-10-11].'), 'Hay recitales.');
  assert.equal(chatDisplayText('Hay arte [1] . Abre a las 10:00.'), 'Hay arte [1]. Abre a las 10:00.');
});
