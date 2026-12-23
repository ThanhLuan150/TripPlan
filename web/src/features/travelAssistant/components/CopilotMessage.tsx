import type {TFunction} from 'i18next';
import {useTranslation} from 'react-i18next';
import {
  IoAlertCircleOutline,
  IoBulbOutline,
  IoCalendarOutline,
  IoCheckmarkCircleOutline,
  IoReload,
  IoSwapHorizontalOutline,
} from 'react-icons/io5';
import {formatDate} from '@/lib/date';
import type {CopilotError} from '../errors';
import type {CopilotMessage as Message, CopilotSource} from '../types';
import ReferenceChip from './ReferenceChip';
import logo from '@/assets/images/Icon.png';

export function CopilotAvatar() {
  return <img src={logo} alt="" className="size-8 shrink-0 rounded-full bg-white object-cover ring-1 ring-slate-200" />;
}

const sourceText = (source: CopilotSource, t: TFunction) => {
  if (source.type === 'itinerary') {
    return t('copilot.sources.itinerary', {name: source.label ?? ''});
  }
  if (source.type === 'preferences') {
    return t('copilot.sources.preferences');
  }
  return t('copilot.sources.weather', {provider: source.provider ?? ''});
};

// What the person asked: the text, the day it was about and the places it pointed at.
export function UserMessage({tripId, message}: {tripId: string; message: Message}) {
  const {date, references = []} = message.metadata;
  return (
    <div className="flex animate-pop-in flex-col items-end gap-1" data-testid="copilot-user-message">
      <p className="max-w-[85%] rounded-2xl rounded-br-md bg-brand-500 px-4 py-2.5 text-sm break-words whitespace-pre-wrap text-white shadow-sm md:max-w-[70%] md:text-base">
        {message.content}
      </p>
      {(date || references.length > 0) && (
        <div className="flex max-w-[85%] flex-wrap justify-end gap-1.5 md:max-w-[70%]">
          {date && (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">
              <IoCalendarOutline size={12} aria-hidden />
              {formatDate(date)}
            </span>
          )}
          {references.map(reference => (
            <ReferenceChip key={`${reference.type}-${reference.id}`} tripId={tripId} reference={reference} />
          ))}
        </div>
      )}
    </div>
  );
}

// What the assistant answered. Three kinds of content are told apart:
//  - VERIFIED: what the answer relies on in the trip (the reference chips) and the data the AI was given (sources);
//  - the AI's own words (the answer, the reasons);
//  - ASSUMPTIONS: what the AI says it supposed. Not verified, and shown as such.
export function AssistantMessage({tripId, message}: {tripId: string; message: Message}) {
  const {t} = useTranslation();
  const meta = message.metadata;
  const references = meta.references ?? [];
  const recommendations = meta.recommendations ?? [];
  const assumptions = meta.assumptions ?? [];
  const sources = meta.sources ?? [];

  return (
    <div className="flex animate-pop-in items-start gap-2" data-testid="copilot-assistant-message">
      <CopilotAvatar />
      <div className="flex min-w-0 max-w-[88%] flex-col items-start gap-2 md:max-w-[78%]">
        <p className="rounded-2xl rounded-tl-md bg-white px-4 py-2.5 text-sm leading-relaxed break-words whitespace-pre-wrap text-slate-800 shadow-soft ring-1 ring-slate-100 md:text-base">
          {message.content}
        </p>

        {recommendations.length > 0 && (
          <ul className="w-full space-y-2" aria-label={t('copilot.recommendations')}>
            {recommendations.map((item, index) => (
              <li
                key={`${item.title}-${index}`}
                data-testid="copilot-recommendation"
                className={`rounded-2xl border p-3 text-sm ${
                  item.alternative ? 'border-dashed border-slate-300 bg-slate-50' : 'border-brand-200 bg-white'
                }`}>
                <p className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
                  <IoBulbOutline size={15} className="text-brand-600" aria-hidden />
                  {item.title}
                  {item.alternative && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                      <IoSwapHorizontalOutline size={11} aria-hidden />
                      {t('copilot.alternative')}
                    </span>
                  )}
                </p>
                <p className="mt-1 text-slate-600">
                  <span className="font-medium text-slate-700">{t('copilot.why')}</span> {item.why}
                </p>
                {item.ref && (
                  <div className="mt-2">
                    <ReferenceChip tripId={tripId} reference={item.ref} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}

        {/* verified: what the answer is tied to in the trip */}
        {references.length > 0 ? (
          <div className="w-full rounded-2xl bg-emerald-50 px-3 py-2 ring-1 ring-emerald-100" data-testid="copilot-verified">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
              <IoCheckmarkCircleOutline size={14} aria-hidden />
              {t('copilot.verified')}
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {references.map(reference => (
                <ReferenceChip key={`${reference.type}-${reference.id}`} tripId={tripId} reference={reference} />
              ))}
            </div>
            {sources.length > 0 && (
              <p className="mt-1.5 text-[11px] text-emerald-900/70">{sources.map(source => sourceText(source, t)).join(' · ')}</p>
            )}
          </div>
        ) : (
          <p className="flex items-center gap-1.5 text-xs text-slate-500" data-testid="copilot-ungrounded">
            <IoAlertCircleOutline size={14} aria-hidden />
            {t(meta.structured === false ? 'copilot.unstructured' : 'copilot.ungrounded')}
          </p>
        )}

        {/* the AI's own suppositions: never shown as facts */}
        {assumptions.length > 0 && (
          <div className="w-full rounded-2xl bg-amber-50 px-3 py-2 ring-1 ring-amber-200" data-testid="copilot-assumptions">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
              <IoAlertCircleOutline size={14} aria-hidden />
              {t('copilot.assumptions')}
            </p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-amber-900/90">
              {assumptions.map((item, index) => (
                <li key={index}>{item}</li>
              ))}
            </ul>
            <p className="mt-1 text-[11px] text-amber-800/80">{t('copilot.assumptionsHint')}</p>
          </div>
        )}

        {meta.context?.truncated && <p className="text-[11px] text-slate-400">{t('copilot.truncated')}</p>}
      </div>
    </div>
  );
}

// The question that could not be answered, with what went wrong and a way to ask again.
export function FailedMessage({
  error,
  onRetry,
  busy,
}: {
  error: CopilotError;
  onRetry: () => void;
  busy: boolean;
}) {
  const {t} = useTranslation();
  return (
    <div className="flex animate-pop-in items-start gap-2" role="alert" data-testid="copilot-failed">
      <CopilotAvatar />
      <div className="flex max-w-[88%] flex-col items-start gap-1 md:max-w-[78%]">
        <p className="rounded-2xl rounded-tl-md bg-white px-4 py-2.5 text-sm text-rose-700 shadow-soft ring-1 ring-rose-200 md:text-base">
          {t(error.key, error.params)}
        </p>
        {error.retryable && (
          <button
            type="button"
            onClick={onRetry}
            disabled={busy}
            className="flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold text-brand-600 transition hover:bg-brand-50 disabled:opacity-50">
            <IoReload size={14} aria-hidden />
            {t('copilot.retry')}
          </button>
        )}
      </div>
    </div>
  );
}

export function TypingIndicator() {
  const {t} = useTranslation();
  return (
    <div className="flex items-end gap-2" role="status" aria-label={t('copilot.typing')} data-testid="copilot-typing">
      <CopilotAvatar />
      <div className="flex gap-1 rounded-2xl rounded-bl-md bg-white px-4 py-3.5 shadow-soft ring-1 ring-slate-100">
        <span className="size-2 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.3s]" />
        <span className="size-2 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.15s]" />
        <span className="size-2 animate-bounce rounded-full bg-slate-400" />
      </div>
    </div>
  );
}
