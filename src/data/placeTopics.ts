import type { ChatMessage, Language, PlaceCategory } from '../types';
import { ZACATECAS_PLACES } from './places.ts';

// Botones «Saber más» del chat (#429, propuesta U): cada uno manda una pregunta corta sobre el
// lugar. Los temas y su orden dependen del tipo de lugar.

export type PlaceTopic =
  | 'activities'
  | 'history'
  | 'fact'
  | 'legend'
  | 'details'
  | 'visit'
  | 'see'
  | 'taste'
  | 'eat'
  | 'festivals'
  | 'nearby'
  | 'hours'
  | 'directions';

interface TopicText {
  label: Record<Language, string>;
  question: Record<Language, string>;
  /** Reconoce el tema en una pregunta escrita (sin acentos), para no ofrecerlo otra vez. */
  match: RegExp;
}

export const TOPIC_TEXT: Record<PlaceTopic, TopicText> = {
  activities: {
    label: { es: 'Qué hacer', en: 'Things to do' },
    question: { es: '¿Qué actividades hay en {place}?', en: 'What activities are there at {place}?' },
    match: /\bactividad(es)?\b|\bque (puedo |podemos |se puede )?hacer\b|\bactivit(y|ies)\b|\bthings to do\b|\bwhat (can|could|should) (i|we) do\b/,
  },
  history: {
    label: { es: 'Historia', en: 'History' },
    question: { es: '¿Cuál es la historia de {place}?', en: 'What is the history of {place}?' },
    match: /\bhistoria\b|\bhistory\b|\bcuando se (fundo|construyo|inauguro)\b|\bquien (lo |la )?(construyo|fundo)\b|\bwho built\b|\bwhen was\b/,
  },
  fact: {
    label: { es: 'Dato curioso', en: 'Fun fact' },
    question: { es: 'Cuéntame un dato curioso de {place}', en: 'Tell me a fun fact about {place}' },
    match: /\bdatos? curiosos?\b|\bcuriosidad(es)?\b|\b(fun|curious) facts?\b/,
  },
  legend: {
    label: { es: 'Leyenda', en: 'Legend' },
    question: { es: '¿Qué leyenda se cuenta de {place}?', en: 'What legend is told about {place}?' },
    match: /\bleyendas?\b|\blegends?\b/,
  },
  details: {
    label: { es: 'En qué fijarte', en: 'What to look for' },
    question: { es: '¿En qué detalles debo fijarme en {place}?', en: 'What details should I look for at {place}?' },
    match: /\bfijar(me|te|se|nos)?\b|\bdetalles\b|\blook for\b|\bdetails\b/,
  },
  visit: {
    label: { es: 'Cómo es la visita', en: 'What the visit is like' },
    question: { es: '¿Cómo es la visita a {place}?', en: 'What is a visit to {place} like?' },
    match: /\bcomo es (la visita|visitar|subir|entrar)\b|\bvisit\b.*\blike\b/,
  },
  see: {
    label: { es: 'Qué ver', en: 'What to see' },
    question: { es: '¿Qué ver en {place}?', en: 'What is there to see at {place}?' },
    match: /\bque (debo |puedo |hay que |hay para )?ver\b|\bto see\b|\b(can|should) (i|we) see\b/,
  },
  taste: {
    label: { es: 'Qué probar', en: 'What to try' },
    question: { es: '¿Qué debo probar en {place}?', en: 'What should I try at {place}?' },
    match: /\bprobar\b|\bplatillos?\b|\bcomer\b|\btry\b|\beat\b|\bdish(es)?\b/,
  },
  eat: {
    label: { es: 'Qué comer', en: 'What to eat' },
    question: { es: '¿Qué comer en {place}?', en: 'What should I eat in {place}?' },
    match: /\bprobar\b|\bplatillos?\b|\bcomer\b|\btry\b|\beat\b|\bdish(es)?\b/,
  },
  festivals: {
    label: { es: 'Fiestas', en: 'Festivals' },
    question: { es: '¿Qué fiestas hay en {place}?', en: 'What festivals does {place} have?' },
    match: /\bfiestas?\b|\bferias?\b|\bfestival(es|s)?\b|\bfairs?\b/,
  },
  nearby: {
    label: { es: 'Qué hay cerca', en: 'What’s nearby' },
    question: { es: '¿Qué hay cerca de {place}?', en: 'What is near {place}?' },
    match: /\bque hay cerca\b|\bwhat('?s| is) (near|nearby|around)\b/,
  },
  hours: {
    label: { es: 'Horario y costo', en: 'Hours and price' },
    question: { es: '¿Horario y costo de {place}?', en: 'Opening hours and price of {place}?' },
    match: /\bhorarios?\b|\ba que hora\b|\bcostos?\b|\bcuanto cuesta\b|\bprecios?\b|\bhours\b|\bwhat time\b|\bprices?\b|\bfees?\b|\bhow much\b/,
  },
  directions: {
    label: { es: 'Cómo llegar', en: 'Getting there' },
    question: { es: '¿Cómo llego a {place}?', en: 'How do I get to {place}?' },
    match: /\bcomo (llego|llegar|llegamos|se llega|voy)\b|\bdonde (esta|queda)\b|\bget to\b|\bgetting there\b|\bwhere is\b/,
  },
};

const MONUMENT: PlaceTopic[] = ['details', 'history', 'legend', 'hours', 'directions'];
const SQUARE: PlaceTopic[] = ['history', 'legend', 'nearby', 'fact', 'directions'];
const EXPERIENCE: PlaceTopic[] = ['visit', 'history', 'hours', 'fact', 'directions'];
const FOOD: PlaceTopic[] = ['taste', 'history', 'hours', 'nearby', 'directions'];

/** Temas por tipo de lugar, en el orden en que se ofrecen (tabla U2 del adelanto). */
export const TOPICS_BY_CATEGORY: Record<PlaceCategory, PlaceTopic[]> = {
  museum: ['activities', 'history', 'fact', 'hours', 'directions'],
  monument: MONUMENT,
  temple: MONUMENT,
  plaza: SQUARE,
  alley: SQUARE,
  viewpoint: EXPERIENCE,
  experience: EXPERIENCE,
  market: FOOD,
  gastronomy: FOOD,
  archaeology: ['see', 'history', 'directions', 'fact', 'hours'],
  pueblo_magico: ['activities', 'festivals', 'eat', 'history', 'directions'],
};

export const MAX_TOPICS = 3;

const normalize = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '');

/** Temas que ya toca una pregunta, escrita a mano o de un botón. */
export function topicsIn(question: string): PlaceTopic[] {
  const text = normalize(question);
  return (Object.keys(TOPIC_TEXT) as PlaceTopic[]).filter((topic) => TOPIC_TEXT[topic].match.test(text));
}

/** Hasta tres temas para seguir, sin los que ya se preguntaron. */
export function nextTopics(category: PlaceCategory, asked: string[]): PlaceTopic[] {
  const done = new Set(asked.flatMap(topicsIn));
  return TOPICS_BY_CATEGORY[category].filter((topic) => !done.has(topic)).slice(0, MAX_TOPICS);
}

export function topicQuestion(topic: PlaceTopic, placeName: string, language: Language): string {
  return TOPIC_TEXT[topic].question[language].replace('{place}', placeName);
}

/** Lugar del catálogo del que habla una respuesta: el que nombra la pregunta o el primero que marcó el modelo. */
export function answeredPlace(message: ChatMessage) {
  const named = (text: string) => {
    const lower = text.toLowerCase();
    return ZACATECAS_PLACES.find((p) => lower.includes(p.nameEs.toLowerCase()) || lower.includes(p.name.toLowerCase()));
  };
  const tagged = message.content.match(/\[LUGARES(?:_MENCIONADOS)?:\s*([^\],]+)/i)?.[1]?.trim();
  return named(message.question ?? '') ?? ZACATECAS_PLACES.find((p) => p.id === tagged) ?? named(message.content);
}

/** Preguntas ya contestadas sobre ese lugar en la conversación. */
export function askedAbout(messages: ChatMessage[], placeId: string): string[] {
  return messages
    .filter((m) => m.role === 'assistant' && !m.isError && m.question && answeredPlace(m)?.id === placeId)
    .map((m) => m.question as string);
}
