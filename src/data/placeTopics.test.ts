import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ChatMessage, PlaceCategory } from '../types';
import { replyLanguage } from '../server/chatContext.ts';
import { asksForWalk } from '../server/planHints.ts';
import { centroMapPoints } from './centroPoints.ts';
import { ZACATECAS_PLACES } from './places.ts';
import { askedAbout, nextTopics, TOPIC_TEXT, topicQuestion, TOPICS_BY_CATEGORY, topicsIn, type PlaceTopic } from './placeTopics.ts';

const TOPICS = Object.keys(TOPIC_TEXT) as PlaceTopic[];

test('cada tipo de lugar ofrece tres temas sin repetir', () => {
  for (const [category, topics] of Object.entries(TOPICS_BY_CATEGORY)) {
    assert.equal(new Set(topics).size, topics.length, category);
    assert.equal(nextTopics(category as PlaceCategory, []).length, 3, category);
  }
  assert.deepEqual(nextTopics('museum', []), ['activities', 'history', 'fact']);
  assert.deepEqual(nextTopics('pueblo_magico', []), ['activities', 'festivals', 'eat']);
});

test('todos los lugares del mapa tienen botones', () => {
  for (const p of [...ZACATECAS_PLACES, ...centroMapPoints()]) assert.ok(TOPICS_BY_CATEGORY[p.category], p.id);
});

test('el tema que ya se preguntó no se ofrece y entra el siguiente (pantallas U1)', () => {
  const typed = '¿Qué actividades se pueden realizar en este museo?';
  assert.deepEqual(nextTopics('museum', [typed]), ['history', 'fact', 'hours']);
  assert.deepEqual(nextTopics('museum', [typed, topicQuestion('fact', 'Museo Francisco Goitia', 'es')]), ['history', 'hours', 'directions']);
});

test('con todo preguntado no quedan botones', () => {
  const asked = TOPICS_BY_CATEGORY.museum.map((t) => topicQuestion(t, 'Museo Goitia', 'es'));
  assert.deepEqual(nextTopics('museum', asked), []);
});

test('la pregunta de cada botón se reconoce, va en el idioma de la app y no pide un paseo', () => {
  for (const lang of ['es', 'en'] as const) {
    for (const topic of TOPICS) {
      const question = topicQuestion(topic, 'Jerez', lang);
      assert.ok(topicsIn(question).includes(topic), question);
      assert.equal(replyLanguage(question, lang === 'es' ? 'en' : 'es'), lang, question);
      assert.equal(asksForWalk(question), false, question);
      assert.ok(!question.includes('{place}'));
    }
  }
});

test('los temas ya vistos se cuentan por lugar y sin las respuestas con error', () => {
  const answer = (question: string, content: string, isError = false): ChatMessage => ({ id: question, role: 'assistant', content, timestamp: 0, question, isError });
  const messages = [
    answer('¿Qué hacer en este museo?', 'Tiene cinco salas.\n[LUGARES: museo-francisco-goitia]'),
    answer('¿Cuál es la historia de Museo Francisco Goitia?', '⚠️ error', true),
    answer('¿Cuál es la historia de Teatro Fernando Calderón?', 'Se inauguró en 1897.\n[LUGARES: catedral-zacatecas]'),
  ];
  assert.deepEqual(askedAbout(messages, 'museo-francisco-goitia'), ['¿Qué hacer en este museo?']);
});
