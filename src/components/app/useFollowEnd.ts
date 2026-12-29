import { useEffect, useRef } from 'react';
import { ChatMessage } from '../../types';

/**
 * Baja al final al llegar un mensaje, mientras se escribe el último y cuando aparecen los botones bajo
 * él (#429). Al «Ampliar» una respuesta anterior (#158) solo crece ese globo: la vista no se mueve.
 */
export function useFollowEnd(messages: ChatMessage[], buttonsShown: boolean) {
  const endRef = useRef<HTMLDivElement>(null);
  const count = useRef(messages.length);
  const buttonsSeenFor = useRef('');
  const last = messages[messages.length - 1];
  const lastKey = last ? `${last.id}:${last.content.length}` : '';

  useEffect(() => {
    const grew = messages.length !== count.current;
    count.current = messages.length;
    const newButtons = buttonsShown && buttonsSeenFor.current !== lastKey;
    if (newButtons) buttonsSeenFor.current = lastKey;
    if (grew || last?.isStreaming || newButtons) endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, buttonsShown]);

  return endRef;
}
