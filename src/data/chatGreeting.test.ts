import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chatGreeting } from './chatGreeting.ts';

test('recognizes introductory and check-in messages in both languages', () => {
  for (const message of ['Hola', '¡BUENOS DÍAS!', 'Hello!', 'Good evening.']) {
    assert.equal(chatGreeting(message), 'hello', message);
  }
  for (const message of ['¿Cómo estás?', 'Hola, ¿cómo estás?', '  hola\n¿QUE TAL? ', 'Hi, how are you doing?']) {
    assert.equal(chatGreeting(message), 'check-in', message);
  }
});

test('does not swallow tourist questions, even when they start with a greeting', () => {
  for (const message of [
    'Hola, ¿a qué hora abre el Calderón?',
    'Hola, ¿cómo estás? ¿Cuánto cuesta la entrada?',
    'Hi! Can you plan a walk?',
    'How are you getting to the Cathedral?',
    '¿Qué tal la comida cerca de la Catedral?',
    '',
  ]) {
    assert.equal(chatGreeting(message), null, message);
  }
});
