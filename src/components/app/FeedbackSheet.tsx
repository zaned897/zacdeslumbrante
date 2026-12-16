import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Language, SourceCitation } from '../../types';
import { TRANSLATIONS } from '../../data/i18n';
import { getAccessToken } from '../account/useAccount';
import { Sheet } from './Sheet';

export type FeedbackReason = 'wrong-data' | 'source-down' | 'other';

interface FeedbackSheetProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  question: string;
  answer: string;
  sources: SourceCitation[];
}

/**
 * Manda una respuesta del chat a revisión humana (`POST /api/py/feedback`, #98).
 * Con sesión va el token y la API guarda solo un id anónimo; sin sesión, nada de la cuenta.
 */
export async function sendFeedback(body: {
  question: string;
  answer: string;
  sources: string[];
  reason: FeedbackReason;
  comment?: string;
}): Promise<boolean> {
  try {
    const token = await getAccessToken();
    const res = await fetch('/api/py/feedback', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    });
    return res.status === 201;
  } catch {
    return false;
  }
}

/**
 * Hoja «¿Algo está mal?»: tres motivos, comentario opcional y «Enviar a revisión».
 * El estado vive aquí y la hoja solo se oculta al cerrar: si falla el envío (sin Python), lo escrito
 * no se pierde aunque se cierre y se vuelva a abrir.
 */
export const FeedbackSheet: React.FC<FeedbackSheetProps> = ({ open, onClose, language, question, answer, sources }) => {
  const t = TRANSLATIONS[language];
  const [reason, setReason] = useState<FeedbackReason | null>(null);
  const [comment, setComment] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');

  const reasons: { id: FeedbackReason; label: string }[] = [
    { id: 'wrong-data', label: t.feedbackReasonWrong },
    { id: 'source-down', label: t.feedbackReasonSource },
    { id: 'other', label: t.feedbackReasonOther },
  ];

  const submit = async () => {
    if (!reason || status === 'sending') return;
    setStatus('sending');
    const ok = await sendFeedback({
      question: question.slice(0, 2000),
      answer: answer.slice(0, 8000),
      sources: sources.slice(0, 20).map((s) => s.url),
      reason,
      ...(comment.trim() ? { comment: comment.trim().slice(0, 1000) } : {}),
    });
    setStatus(ok ? 'sent' : 'failed');
  };

  const sent = status === 'sent';

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={sent ? t.feedbackThanks : t.feedbackTitle}
      subtitle={sent ? undefined : t.feedbackSubtitle}
      closeLabel={t.feedbackClose}
      footer={
        sent ? (
          <button
            type="button"
            onClick={onClose}
            className="w-full py-3 rounded-2xl bg-caliza text-carbon font-bold text-sm cursor-pointer"
          >
            {t.feedbackClose}
          </button>
        ) : (
          <button
            type="button"
            onClick={submit}
            disabled={!reason || status === 'sending'}
            className="w-full py-3 rounded-2xl bg-cantera text-sobre-cantera font-bold text-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {status === 'sending' ? t.feedbackSending : t.feedbackSend}
          </button>
        )
      }
    >
      {sent ? (
        <div className="flex flex-col items-center text-center gap-2 py-6" role="status">
          <CheckCircle2 className="w-10 h-10 text-emerald-600" aria-hidden="true" />
          <p className="text-sm text-tenue">{t.feedbackThanksNote}</p>
        </div>
      ) : (
        <div className="space-y-4">
          <fieldset className="space-y-2">
            {reasons.map((r) => (
              <label
                key={r.id}
                className={`flex items-center gap-3 px-3.5 py-3 rounded-2xl border cursor-pointer text-sm font-semibold ${
                  reason === r.id ? 'border-cantera bg-cita text-cantera' : 'border-linea bg-superficie'
                }`}
              >
                <input
                  type="radio"
                  name="feedback-reason"
                  value={r.id}
                  checked={reason === r.id}
                  onChange={() => setReason(r.id)}
                  className="accent-[var(--color-cantera)]"
                />
                {r.label}
              </label>
            ))}
          </fieldset>
          <label className="block text-xs font-semibold text-tenue">
            {t.feedbackCommentLabel}
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              maxLength={1000}
              rows={3}
              placeholder={t.feedbackCommentPlaceholder}
              className="mt-1.5 block w-full rounded-2xl border border-linea bg-superficie px-3.5 py-2.5 text-sm text-carbon font-normal resize-none focus:outline-none focus:border-cantera"
            />
          </label>
          {status === 'failed' && (
            <p role="alert" className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 dark:text-amber-200 dark:bg-amber-950/40 dark:border-amber-900">
              {t.feedbackFailed}
            </p>
          )}
        </div>
      )}
    </Sheet>
  );
};
