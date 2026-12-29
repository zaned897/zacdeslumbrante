import { ZACATECAS_PLACES } from '../data/places.ts';
import type { KnowledgeChunk } from './knowledgeSearch.ts';

// Lo que el servidor deduce de la pregunta antes de llamar a Gemini: en qué idioma contestar
// y de qué lugar se habla. PROTO: reglas con listas cortas de palabras, solo es/en.

function normalize(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '');
}

// También palabras de contenido, para búsquedas cortas («restaurantes baratos», "cable car tickets").
// Sin «de», «la» ni «el»: salen en los nombres de los lugares («What is Cerro de la Bufa?»).
const ES_WORDS = new Set(
  `que cual cuales como donde cuando cuanto cuanta cuantos hay puedo puede pueden podemos este esta estos estas
  para por con un una unos unas es son esta estan quiero quiere queremos tengo tenemos sobre cuentame dime
  hola gracias y en cerca hora horas horario horarios abre abren cierra costo cuesta precio historia leyenda
  leyendas algo mas hacer ver visitar actividades comer se lo mi su aqui ahi quien fue construyo necesito
  hoy manana noche dia tarde donde ir llegar llego cual barato barata baratos baratas gratis boleto boletos entrada
  entradas restaurante restaurantes hoteles museos iglesias plazas comida comidas platillo platillos tipico tipica
  tipicos tipicas mejor mejores lugar lugares callejoneada callejoneadas fiesta fiestas evento eventos ninos
  familia estacionamiento camion ruta rutas paseo paseos recomienda recomiendas recomendaciones`.split(/\s+/)
);
const EN_WORDS = new Set(
  `what which how where when who why is are was were can could should do does did the this that these there
  to for of with about tell any near nearby open opens hours price cost history legend legends my i we want
  need have see visit activities eat food give some and it its here built hi hello thanks
  today tomorrow night day best cheap cheapest free ticket tickets entrance fee fees restaurant restaurants hotels
  museum museums cathedral church churches square mine cable car mines place places event events festival festivals
  kid kids friendly family parking bus route routes walk walks tour tours recommend recommendations dish dishes
  local typical traditional getting`.split(/\s+/)
);

// El nombre de un lugar no dice en qué idioma se pregunta («Plaza de Armas y Palacio de Gobierno»).
const PLACE_NAMES = ZACATECAS_PLACES.flatMap((p) => [p.nameEs, p.name])
  .map(normalize)
  .sort((a, b) => b.length - a.length);

/**
 * Idioma de la respuesta: el de la pregunta, aunque la app esté en el otro. Si no se distingue
 * («Mina El Edén», «hotel»), el de la app.
 */
export function replyLanguage(message: string, appLanguage: 'es' | 'en'): 'es' | 'en' {
  const text = PLACE_NAMES.reduce((t, name) => t.replaceAll(name, ' '), normalize(message));
  const words = text.match(/[a-z]+/g) ?? [];
  let es = /[¿¡]/.test(message) ? 2 : 0;
  let en = 0;
  for (const w of words) {
    if (ES_WORDS.has(w)) es += 1;
    if (EN_WORDS.has(w)) en += 1;
  }
  if (es === en) return appLanguage;
  return es > en ? 'es' : 'en';
}

/** Un lugar y cómo se le nombra en las fuentes y en las preguntas (sin acentos). */
interface KnownPlace {
  id: string;
  name: string;
  match: RegExp;
}

const KNOWN_PLACES: KnownPlace[] = [
  { id: 'catedral-zacatecas', name: 'Catedral de Zacatecas', match: /\b(catedral|cathedral)\b/ },
  { id: 'cerro-de-la-bufa', name: 'Cerro de la Bufa', match: /\bbufa\b/ },
  { id: 'mina-el-eden', name: 'Mina El Edén', match: /\b(el|del) eden\b|\beden mine\b/ },
  { id: 'teleferico-zacatecas', name: 'Teleférico de Zacatecas', match: /\bteleferico\b|\bcable ?car\b/ },
  { id: 'museo-rafael-coronel', name: 'Museo Rafael Coronel', match: /\brafael coronel\b/ },
  { id: 'museo-pedro-coronel', name: 'Museo Pedro Coronel', match: /\bpedro coronel\b/ },
  { id: 'museo-felguerez', name: 'Museo Manuel Felguérez', match: /\bfelguerez\b/ },
  { id: 'museo-francisco-goitia', name: 'Museo Francisco Goitia', match: /\bgoitia\b/ },
  { id: 'plaza-armas', name: 'Plaza de Armas', match: /\bplaza de armas\b|\bpalacio de gobierno\b|\bgovernment palace\b/ },
  { id: 'teatro-calderon', name: 'Teatro Fernando Calderón', match: /\b(teatro|theater|theatre|fernando) (\w+ )?calderon\b|\bcalderon (theater|theatre)\b/ },
  { id: 'acueducto-el-cubo', name: 'Acueducto El Cubo', match: /\bacueducto\b|\baqueduct\b/ },
  { id: 'la-quemada', name: 'La Quemada', match: /\bquemada\b/ },
  { id: 'jerez-pueblo-magico', name: 'Jerez', match: /\bjerez\b/ },
  { id: 'sombrerete-pueblo-magico', name: 'Sombrerete', match: /\bsombrerete\b/ },
  { id: 'guadalupe-pueblo-magico', name: 'Guadalupe', match: /\bguadalupe\b/ },
  { id: 'pinos-pueblo-magico', name: 'Pinos', match: /(?<!de los )\bpinos\b/ },
];

export interface ChatPlace {
  name: string;
  match: RegExp;
}

// «este museo», «ahí», "this place": la pregunta habla de lo último que se nombró.
const DEICTIC =
  /\b(este|esta|ese|esa|dicho)\s+(museo|lugar|sitio|templo|iglesia|plaza|cerro|teatro|mina|pueblo|edificio|zona|monumento)\b|\b(ahi|alli|adentro)\b|\b(this|that)\s+(museum|place|site|church|temple|square|hill|theat(er|re)|mine|town|building|monument)\b|\b(there|inside)\b/;

function escapeRe(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Lugar del que se habla: el que el visitante tiene abierto en el mapa (`placeName`), el que
 * nombra la pregunta o, si dice «este museo», el último de la conversación.
 */
export function chatPlace(
  message: string,
  placeName?: unknown,
  history: { role?: string; content?: string }[] = [],
): ChatPlace | null {
  const shown = typeof placeName === 'string' ? placeName.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
  if (shown) {
    const n = normalize(shown);
    const known = KNOWN_PLACES.find((p) => p.match.test(n));
    // Un punto sin ficha se busca por su nombre completo.
    return { name: shown, match: known?.match ?? new RegExp(`(?<![a-z0-9])${escapeRe(n)}(?![a-z0-9])`) };
  }
  const query = normalize(message);
  const named = KNOWN_PLACES.filter((p) => p.match.test(query));
  // Con dos o más («¿la Catedral o La Bufa?») la búsqueda no se limita a uno.
  if (named.length > 0) return named.length === 1 ? { name: named[0].name, match: named[0].match } : null;
  if (!DEICTIC.test(query)) return null;
  for (const turn of [...history].reverse()) {
    const content = typeof turn?.content === 'string' ? turn.content : '';
    const tagged = content.match(/\[LUGARES(?:_MENCIONADOS)?:\s*([a-z0-9-]+)/i)?.[1];
    const place = KNOWN_PLACES.find((p) => p.id === tagged) ?? KNOWN_PLACES.find((p) => p.match.test(normalize(content)));
    if (place) return { name: place.name, match: place.match };
  }
  return null;
}

/** Páginas que nunca responden a un visitante. */
export function isBoilerplate(chunk: KnowledgeChunk): boolean {
  return /privacidad|privacy|aviso-legal/i.test(chunk.url);
}

/** Con un lugar claro, solo sirve un fragmento que lo nombre: así no se cita otro museo. */
export function mentionsPlace(chunk: KnowledgeChunk, place: ChatPlace): boolean {
  return place.match.test(normalize(`${chunk.pageTitle} ${chunk.text}`));
}
