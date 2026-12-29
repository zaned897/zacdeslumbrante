import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TRANSLATIONS } from '../data/i18n.ts';
import { ZACATECAS_PLACES } from '../data/places.ts';
import { chatPlace, isBoilerplate, mentionsPlace, replyLanguage } from './chatContext.ts';
import type { KnowledgeChunk } from './knowledgeSearch.ts';
import { asksForWalk } from './planHints.ts';

const chunk = (text: string, url = 'https://ejemplo.mx/'): KnowledgeChunk => ({
  chunkId: 'c', sourceId: 's', sourceTitle: 't', sourceUrl: url, url, pageTitle: '', category: 'museums', fetchedAt: '2026-10-22', text,
});

test('contesta en el idioma de la pregunta, no en el de la app', () => {
  // La pregunta del reporte del 28 dic, con la app en inglés.
  assert.equal(replyLanguage('qué actividades de puden realizar en este museo?', 'en'), 'es');
  assert.equal(replyLanguage('What can I see inside?', 'es'), 'en');
  assert.equal(replyLanguage('What is Cerro de la Bufa?', 'es'), 'en');
  assert.equal(replyLanguage('¿Horario y costo?', 'en'), 'es');
  assert.equal(replyLanguage('Any legends?', 'es'), 'en');
});

test('si no se distingue el idioma, manda el de la app', () => {
  const names = ['Mina El Edén', 'Museo Goitia', 'Museo de Arte Abstracto Manuel Felguérez', 'Fuente de los Faroles', 'La Quemada', 'hotel', 'UNESCO'];
  for (const name of [...names, ...ZACATECAS_PLACES.map((p) => p.nameEs)]) {
    assert.equal(replyLanguage(name, 'en'), 'en', name);
    assert.equal(replyLanguage(name, 'es'), 'es', name);
  }
});

test('las búsquedas cortas también tienen idioma', () => {
  for (const q of ['restaurantes baratos', 'boletos teleferico', 'museos gratis', 'horario museo goitia', 'callejoneadas hoy']) {
    assert.equal(replyLanguage(q, 'en'), 'es', q);
  }
  for (const q of ['cheap restaurants', 'cable car tickets', 'museum hours', 'best tacos', 'kid friendly places']) {
    assert.equal(replyLanguage(q, 'es'), 'en', q);
  }
});

test('los botones y temas del chat contestan en el idioma de la app', () => {
  for (const lang of ['es', 'en'] as const) {
    for (const [key, text] of Object.entries(TRANSLATIONS[lang])) {
      if (!/^(followUp|mapAssistantSuggest)|^preset.*Prompt$/.test(key) || typeof text !== 'string') continue;
      const question = text.replace('{place}', ZACATECAS_PLACES[7][lang === 'es' ? 'nameEs' : 'name']);
      assert.equal(replyLanguage(question, lang), lang, question);
    }
  }
});

test('el lugar sale del mapa, de la pregunta o de la conversación', () => {
  assert.equal(chatPlace('¿Qué debo ver adentro?', 'Museo Francisco Goitia')?.name, 'Museo Francisco Goitia');
  assert.equal(chatPlace('¿A qué hora abre el museo Goitia?')?.name, 'Museo Francisco Goitia');
  const history = [
    { role: 'user', content: 'háblame del Goitia' },
    { role: 'assistant', content: 'Es un museo de arte.\n[LUGARES: museo-francisco-goitia, acueducto-el-cubo]' },
  ];
  assert.equal(chatPlace('¿qué actividades hay en este museo?', undefined, history)?.name, 'Museo Francisco Goitia');
  assert.equal(chatPlace('¿dónde como gorditas?', undefined, history), null);
  assert.equal(chatPlace('¿Pedro Coronel o Rafael Coronel?'), null);
  assert.equal(chatPlace('hola', 42, undefined), null);
});

test('un punto del mapa sin ficha se busca por su nombre, aunque traiga signos', () => {
  const place = chatPlace('¿Qué es?', 'Callejón de Veyna (centro)');
  assert.ok(place && place.name === 'Callejón de Veyna (centro)');
  assert.equal(mentionsPlace(chunk('Otra cosa'), place), false);
  assert.equal(mentionsPlace(chunk('En el Callejón de Veyna (centro) hay…'), place), true);
});

test('preguntar por el Goitia ya no cita al Felguérez ni avisos de privacidad', () => {
  const place = chatPlace('actividades', 'Museo Francisco Goitia');
  assert.ok(place);
  assert.equal(mentionsPlace(chunk('Museo de Arte Abstracto Manuel Felguérez, antiguo Seminario'), place), false);
  assert.equal(mentionsPlace(chunk('el acueducto, la antigua plaza de toros, el museo Fco. Goitia'), place), true);
  assert.equal(isBoilerplate(chunk('x', 'https://www.inah.gob.mx/transparencia-inah/avisos-de-privacidad-integrales')), true);
});

test('«qué hacer» en un lugar no es pedir un paseo, salvo que lo diga o traiga tiempo', () => {
  assert.equal(asksForWalk('¿Qué puedo hacer en este museo?'), false);
  assert.equal(asksForWalk('Arma un paseo por La Bufa'), true);
  assert.equal(asksForWalk('Tengo dos horas, ¿qué hago en Guadalupe?'), true);
});
