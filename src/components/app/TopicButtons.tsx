import React from 'react';
import { Language } from '../../types';
import { TRANSLATIONS } from '../../data/i18n';
import { TOPIC_TEXT, topicQuestion, type PlaceTopic } from '../../data/placeTopics';

interface TopicButtonsProps {
  language: Language;
  placeName: string;
  topics: PlaceTopic[];
  /** Recibe la pregunta completa y el texto corto que se muestra en el globo. */
  onAsk: (question: string, label: string) => void;
}

/** «Saber más» (#429, propuesta U2): hasta tres temas según el tipo de lugar. */
export const TopicButtons: React.FC<TopicButtonsProps> = ({ language, placeName, topics, onAsk }) => {
  if (topics.length === 0) return null;
  const title = TRANSLATIONS[language].chatLearnMore;
  return (
    <div role="group" aria-label={`${title}: ${placeName}`} className="pb-3 space-y-1.5 animate-sube">
      <p className="text-[11px] font-semibold text-tenue" aria-hidden="true">{title}</p>
      <div className="flex flex-wrap gap-2">
        {topics.map((topic) => {
          const label = TOPIC_TEXT[topic].label[language];
          return (
            <button
              key={topic}
              type="button"
              onClick={() => onAsk(topicQuestion(topic, placeName, language), label)}
              className="min-h-11 px-4 text-xs font-bold text-cantera bg-superficie border border-linea rounded-full hover:border-cantera active:scale-95 motion-reduce:active:scale-100 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cantera"
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
};
