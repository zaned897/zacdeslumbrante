type Greeting = 'hello' | 'check-in';

const SALUTATION = /^(?:hola|buenos dias|buenas tardes|buenas noches|hello|hi|hey|good morning|good afternoon|good evening)$/;
const CHECK_IN = /^(?:(?:hola|hello|hi|hey) )?(?:como estas|como esta|como te va|que tal|how are you(?: doing)?|how is it going)$/;

/** Full-message match: a greeting followed by a real question must go through grounding. */
export function chatGreeting(message: string): Greeting | null {
  const text = message.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[¿?¡!.,\s]+/g, ' ').trim();
  if (SALUTATION.test(text)) return 'hello';
  if (CHECK_IN.test(text)) return 'check-in';
  return null;
}
