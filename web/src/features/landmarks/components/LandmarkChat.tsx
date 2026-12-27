import {FormEvent, useState} from 'react';
import {useTranslation} from 'react-i18next';
import Spinner from '@/components/ui/Spinner';
import {landmarkApi} from '../api/landmarkApi';
import {landmarkError} from '../errors';
import {useLandmarkChange} from '../hooks';
import type {Turn} from '../types';

const SUGGESTIONS = ['built', 'famous', 'events', 'nearby', 'visit'] as const;
const MAX_QUESTION = 300;

// Follow-up questions about one candidate.
export default function LandmarkChat({recognitionId, candidateId, turns}: {recognitionId: string; candidateId: string; turns: Turn[]}) {
  const {t} = useTranslation();
  const [question, setQuestion] = useState('');
  const ask = useLandmarkChange((text: string) => landmarkApi.ask(recognitionId, candidateId, text));
  const failure = ask.error ? landmarkError(ask.error) : undefined;

  const send = (text: string) => {
    if (text.trim() && !ask.isPending) {
      ask.mutate(text.trim(), {onSuccess: () => setQuestion('')});
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    send(question);
  };

  return (
    <section className="card space-y-3 p-4" aria-label={t('landmarks.chat.title')}>
      <h2 className="font-semibold text-slate-900">{t('landmarks.chat.title')}</h2>
      <ul className="space-y-3" aria-live="polite">
        {turns.map(turn => (
          <li key={turn.id} className="space-y-1 text-sm">
            <p className="ml-8 rounded-2xl bg-brand-700 px-3 py-2 text-white">{turn.question}</p>
            <p className={`mr-8 rounded-2xl bg-slate-100 px-3 py-2 ${turn.grounded ? 'text-slate-800' : 'text-slate-500 italic'}`}>
              {turn.grounded ? turn.answer : t('landmarks.chat.notFound')}
            </p>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        {SUGGESTIONS.map(key => (
          <button key={key} type="button" className="btn btn-outline text-xs" disabled={ask.isPending} onClick={() => send(t(`landmarks.chat.suggestions.${key}`))}>
            {t(`landmarks.chat.suggestions.${key}`)}
          </button>
        ))}
      </div>
      {ask.isPending && (
        <p role="status" className="flex items-center gap-2 text-sm text-slate-600">
          <Spinner />
          {t('landmarks.chat.thinking')}
        </p>
      )}
      {failure && (
        <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {t(failure.key, failure.params)}
        </p>
      )}
      <form onSubmit={submit} className="flex gap-2">
        <input
          className="field min-w-0 flex-1"
          maxLength={MAX_QUESTION}
          aria-label={t('landmarks.chat.label')}
          placeholder={t('landmarks.chat.label')}
          value={question}
          onChange={e => setQuestion(e.target.value)}
        />
        <button type="submit" className="btn btn-primary" disabled={!question.trim() || ask.isPending}>
          {t('landmarks.chat.send')}
        </button>
      </form>
    </section>
  );
}
