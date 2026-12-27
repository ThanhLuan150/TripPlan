import {useTranslation} from 'react-i18next';
import {IoInformationCircleOutline} from 'react-icons/io5';
import Spinner from '@/components/ui/Spinner';
import {languageError} from '../errors';
import type {Feedback, VocabularyItem} from '../types';

// Always on screen: the AI can be wrong, and this is not a certificate.
export function Disclaimer({emergency = false}: {emergency?: boolean}) {
  const {t} = useTranslation();
  return (
    <p role="note" className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
      <IoInformationCircleOutline size={18} className="mt-0.5 shrink-0" aria-hidden />
      <span>
        {t('languageCoach.disclaimer')}
        {emergency && ` ${t('languageCoach.emergencyNote')}`}
      </span>
    </p>
  );
}

export function Failure({error}: {error: unknown}) {
  const {t} = useTranslation();
  const {key, params} = languageError(error);
  return (
    <p role="alert" className="card p-4 text-center text-sm text-rose-700">
      {t(key, params)}
    </p>
  );
}

export function Loading() {
  return (
    <div className="grid place-items-center p-8">
      <Spinner />
    </div>
  );
}

function Lines({title, lines}: {title: string; lines: string[]}) {
  if (!lines.length) {
    return null;
  }
  return (
    <div>
      <h4 className="text-xs font-semibold text-slate-500 uppercase">{title}</h4>
      <ul className="list-disc pl-5">
        {lines.map(line => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}

export function Words({words}: {words: VocabularyItem[]}) {
  return (
    <ul className="space-y-1 text-sm">
      {words.map(word => (
        <li key={word.term}>
          <span className="font-semibold text-slate-900">{word.term}</span>
          <span className="text-slate-700">{` — ${word.meaning}`}</span>
          {word.example && <p className="text-xs text-slate-500">{word.example}</p>}
        </li>
      ))}
    </ul>
  );
}

// The AI's notes on one answer of the learner.
export function FeedbackPanel({feedback, open}: {feedback: Feedback; open: boolean}) {
  const {t} = useTranslation();
  return (
    <details open={open} className="rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-800">
      <summary className="cursor-pointer font-semibold text-brand-700">{t('languageCoach.feedback.title')}</summary>
      <div className="mt-2 space-y-3">
        {feedback.comment && <p>{feedback.comment}</p>}
        <div>
          <h4 className="text-xs font-semibold text-slate-500 uppercase">{t('languageCoach.feedback.grammar')}</h4>
          {feedback.grammar.length === 0 ? (
            <p className="text-slate-500">{t('languageCoach.feedback.noMistakes')}</p>
          ) : (
            <ul className="space-y-1">
              {feedback.grammar.map(item => (
                <li key={`${item.original}-${item.correction}`}>
                  {item.original && <del className="mr-1 text-rose-700">{item.original}</del>}
                  <ins className="font-medium text-emerald-700 no-underline">{item.correction}</ins>
                  {item.explanation && <p className="text-xs text-slate-600">{item.explanation}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
        <Lines title={t('languageCoach.feedback.natural')} lines={feedback.natural} />
        <Lines title={t('languageCoach.feedback.alternatives')} lines={feedback.alternatives} />
        {feedback.vocabulary.length > 0 && (
          <div>
            <h4 className="text-xs font-semibold text-slate-500 uppercase">{t('languageCoach.feedback.vocabulary')}</h4>
            <Words words={feedback.vocabulary} />
          </div>
        )}
        <Lines
          title={t('languageCoach.feedback.pronunciation')}
          lines={feedback.pronunciation.map(item => `${item.term}: ${item.guide}`)}
        />
      </div>
    </details>
  );
}
