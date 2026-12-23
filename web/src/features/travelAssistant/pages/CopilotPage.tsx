import {useCallback, useEffect, useRef, useState} from 'react';
import {Link, useParams, useSearchParams} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {IoAdd, IoArrowBack, IoReload, IoSparkles, IoTimeOutline} from 'react-icons/io5';
import {routes} from '@/app/routes';
import Spinner from '@/components/ui/Spinner';
import Toast from '@/components/ui/Toast';
import {toInputDate} from '@/lib/date';
import CopilotComposer, {type PickedReference} from '../components/CopilotComposer';
import CopilotConversations from '../components/CopilotConversations';
import {AssistantMessage, FailedMessage, TypingIndicator, UserMessage} from '../components/CopilotMessage';
import TripContextBanner from '../components/TripContextBanner';
import {copilotError, type CopilotError} from '../errors';
import {
  useCopilotContext,
  useCopilotConversation,
  useCreateCopilotConversation,
  useSendCopilotMessage,
} from '../hooks/useTravelAssistant';
import type {CopilotMessage, CopilotSendInput} from '../types';

const suggestionKeys = [
  'copilot.suggestions.waiting',
  'copilot.suggestions.moreTime',
  'copilot.suggestions.prepare',
  'copilot.suggestions.afternoon',
];

interface Attempt {
  input: CopilotSendInput;
  references: PickedReference[];
}

// AI-008 Live Travel Copilot: a chat about ONE trip. The conversation is chosen by ?c=<id> (none = a new one,
// created when the first question is sent), ?day=<day id> opens it about that day of the trip.
export default function CopilotPage() {
  const {t} = useTranslation();
  const {idTrip} = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const dayParam = searchParams.get('day');
  // The conversation on screen. This state decides what is shown; the address only mirrors it (so it can be
  // bookmarked), because an address change is applied after the state: reading it back would show the old one.
  const [conversationId, setConversationId] = useState<string | null>(() => searchParams.get('c'));

  const context = useCopilotContext(idTrip);
  const createConversation = useCreateCopilotConversation(idTrip);
  const sendMessage = useSendCopilotMessage(idTrip);

  // the conversation whose messages are on screen (a new one starts empty and is not fetched)
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const loading = useCopilotConversation(conversationId && conversationId !== loadedId ? conversationId : null);
  const [messages, setMessages] = useState<CopilotMessage[]>([]);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState<string | null>(null);
  const [references, setReferences] = useState<PickedReference[]>([]);
  const [text, setText] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [failure, setFailure] = useState<{attempt: Attempt; error: CopilotError} | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  const days = context.data?.itinerary.days ?? [];

  // ?day=<day id> (from a day of the trip): the questions are about that day
  useEffect(() => {
    if (!dayParam || conversationId) {
      return;
    }
    const day = context.data?.itinerary.days.find(item => item.id === dayParam);
    if (day?.date) {
      setDate(day.date);
    }
  }, [dayParam, conversationId, context.data]);

  // a conversation opened from the history (or from a link) arrives
  useEffect(() => {
    const data = loading.data;
    if (!data || data.conversation.id !== conversationId) {
      return;
    }
    setMessages(data.messages);
    setTitle(data.conversation.title);
    setDate(data.conversation.selectedDate);
    setReferences([]);
    setFailure(null);
    setLoadedId(data.conversation.id);
  }, [loading.data, conversationId]);

  useEffect(() => {
    listRef.current?.scrollTo?.({top: listRef.current.scrollHeight, behavior: 'smooth'});
  }, [messages, pending, failure]);

  const startNew = useCallback(() => {
    setHistoryOpen(false);
    setSearchParams({}, {replace: true});
    setConversationId(null);
    setLoadedId(null);
    setMessages([]);
    setTitle('');
    setDate(null);
    setReferences([]);
    setText('');
    setFailure(null);
  }, [setSearchParams]);

  const open = (id: string) => {
    setHistoryOpen(false);
    if (id !== conversationId) {
      setConversationId(id);
      setLoadedId(null);
      setMessages([]);
      setFailure(null);
      setSearchParams({c: id}, {replace: true});
    }
  };

  const busy = pending !== null || createConversation.isPending || sendMessage.isPending;

  // Sends one question. A conversation is created with the first one. Nothing is saved when the answer fails, so
  // asking again (retry) sends exactly the same input.
  const send = async (attempt: Attempt) => {
    if (!idTrip || busy) {
      return;
    }
    setFailure(null);
    setPending(attempt.input.message);
    let id = conversationId;
    try {
      if (!id) {
        const created = await createConversation.mutateAsync({tripPlanId: idTrip, ...(attempt.input.date && {date: attempt.input.date})});
        id = created.id;
        setConversationId(id);
        setLoadedId(id);
        setSearchParams({c: id}, {replace: true});
      }
      const exchange = await sendMessage.mutateAsync({id, input: attempt.input});
      setMessages(previous => [...previous, exchange.userMessage, exchange.assistantMessage]);
      setTitle(exchange.conversation.title);
      // a question that was brought back to the box by a failure is used up by its retry
      setText(current => (current.trim() === attempt.input.message ? '' : current));
      setReferences(current => (current === attempt.references ? [] : current));
    } catch (error) {
      setFailure({attempt, error: copilotError(error)});
      // what was written comes back to the box, so it can be changed and sent again
      setText(current => current || attempt.input.message);
      setReferences(current => (current.length > 0 ? current : attempt.references));
    } finally {
      setPending(null);
    }
  };

  const ask = (message: string) => {
    const input: CopilotSendInput = {
      message: message.trim(),
      date,
      today: toInputDate(new Date()),
      ...(references.length > 0 && {references: references.map(({type, id}) => ({type, id}))}),
    };
    // the box is emptied at once (the question is on screen); a failure brings it back
    setText(current => (current.trim() === input.message ? '' : current));
    setReferences([]);
    send({input, references});
  };

  if (!idTrip) {
    return null;
  }

  if (context.isLoading) {
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <Spinner size={32} />
      </div>
    );
  }

  // the trip does not exist or the person cannot open it (the backend answers 404 for both)
  if (context.isError || !context.data) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 px-4 py-16 text-center" role="alert">
        <p className="text-slate-600">{t('copilot.tripUnavailable')}</p>
        <div className="flex gap-2">
          <button type="button" onClick={() => context.refetch()} className="btn btn-outline">
            <IoReload size={16} aria-hidden />
            {t('copilot.retry')}
          </button>
          <Link to={routes.AddNewTrip} className="btn btn-primary">
            {t('copilot.backToPlans')}
          </Link>
        </div>
      </div>
    );
  }

  const trip = context.data.trip;
  const loadError = loading.isError && conversationId ? copilotError(loading.error) : null;
  const opening = !!conversationId && conversationId !== loadedId && !loadError;
  const empty = messages.length === 0 && !pending && !failure;

  return (
    <div className="relative mx-auto flex h-[calc(100dvh-7.5rem-env(safe-area-inset-bottom))] w-full max-w-3xl flex-col overflow-hidden lg:max-w-4xl md:h-[calc(100dvh-7.5rem)]">
      <div className="flex items-center gap-2 border-b border-slate-200/70 px-4 py-2 md:px-6">
        <Link
          to={routes.DetailTripScreen(trip.id)}
          aria-label={t('copilot.backToTrip')}
          title={t('copilot.backToTrip')}
          className="grid size-9 shrink-0 place-items-center rounded-full text-slate-600 hover:bg-slate-100">
          <IoArrowBack size={18} />
        </Link>
        <h1 className="flex min-w-0 flex-1 items-center gap-1.5 truncate text-sm font-semibold text-slate-700" title={title}>
          <IoSparkles size={15} className="shrink-0 text-brand-500" aria-hidden />
          <span className="truncate">{title || t('copilot.title')}</span>
        </h1>
        <button
          type="button"
          onClick={() => setHistoryOpen(true)}
          title={t('copilot.history')}
          aria-label={t('copilot.history')}
          className="btn btn-ghost px-3 py-1.5 text-sm">
          <IoTimeOutline size={17} />
          <span className="hidden sm:inline">{t('copilot.historyShort')}</span>
        </button>
        <button
          type="button"
          onClick={startNew}
          disabled={busy || (empty && !conversationId)}
          title={t('copilot.newConversation')}
          aria-label={t('copilot.newConversation')}
          className="btn btn-outline px-3 py-1.5 text-sm">
          <IoAdd size={17} />
          <span className="hidden sm:inline">{t('copilot.newShort')}</span>
        </button>
      </div>

      <TripContextBanner context={context.data} date={date} />

      <CopilotConversations
        tripId={trip.id}
        open={historyOpen}
        currentId={conversationId}
        onClose={() => setHistoryOpen(false)}
        onSelect={open}
        onNew={startNew}
        onRenamed={(id, next) => id === conversationId && setTitle(next)}
        onDeleted={id => {
          Toast.show({type: 'success', text1: t('copilot.delete.done')});
          if (id === conversationId) {
            startNew();
          }
        }}
      />

      <div ref={listRef} className="flex-1 overflow-y-auto px-4 py-4 md:px-6 lg:px-8">
        {opening ? (
          <div className="flex min-h-full flex-col justify-end gap-3" role="status" aria-label={t('copilot.loading')}>
            {['w-2/3', 'ml-auto w-1/2', 'w-3/4', 'ml-auto w-2/5'].map((w, i) => (
              <div key={i} className={`h-12 animate-pulse rounded-2xl ${i % 2 ? 'bg-brand-100' : 'bg-slate-200'} ${w}`} />
            ))}
          </div>
        ) : loadError ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center" role="alert">
            <p className="max-w-sm text-sm text-slate-600">{t(loadError.key, loadError.params)}</p>
            <div className="flex gap-2">
              {loadError.retryable && (
                <button type="button" onClick={() => loading.refetch()} className="btn btn-outline">
                  <IoReload size={16} aria-hidden />
                  {t('copilot.retry')}
                </button>
              )}
              <button type="button" onClick={startNew} className="btn btn-primary">
                {t('copilot.newConversation')}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex min-h-full flex-col justify-end gap-3 lg:gap-4">
            {empty && (
              <div className="flex flex-col items-start gap-3" data-testid="copilot-empty">
                <div className="rounded-2xl bg-white p-4 text-sm text-slate-700 shadow-soft ring-1 ring-slate-100">
                  <p className="font-semibold text-slate-900">{t('copilot.empty.title', {name: trip.name})}</p>
                  <p className="mt-1">{t('copilot.empty.text')}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {suggestionKeys.map(key => (
                    <button
                      key={key}
                      type="button"
                      disabled={busy}
                      onClick={() => ask(t(key))}
                      className="flex items-center gap-1.5 rounded-full border border-brand-200 bg-white px-3 py-1.5 text-left text-sm text-brand-700 transition hover:border-brand-400 hover:bg-brand-50 disabled:opacity-50">
                      <IoSparkles size={14} aria-hidden />
                      {t(key)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map(message =>
              message.role === 'user' ? (
                <UserMessage key={message.id} tripId={trip.id} message={message} />
              ) : (
                <AssistantMessage key={message.id} tripId={trip.id} message={message} />
              ),
            )}

            {(pending !== null || failure) && (
              <div className="flex animate-pop-in justify-end">
                <p className="max-w-[85%] rounded-2xl rounded-br-md bg-brand-500 px-4 py-2.5 text-sm break-words whitespace-pre-wrap text-white shadow-sm md:max-w-[70%] md:text-base">
                  {pending ?? failure?.attempt.input.message}
                </p>
              </div>
            )}
            {pending !== null && <TypingIndicator />}
            {failure && !pending && (
              <FailedMessage error={failure.error} busy={busy} onRetry={() => send(failure.attempt)} />
            )}
          </div>
        )}
      </div>

      <CopilotComposer
        value={text}
        onChange={setText}
        onSend={() => ask(text)}
        disabled={busy || opening || !!loadError}
        days={days}
        date={date}
        onDateChange={setDate}
        references={references}
        onReferencesChange={setReferences}
      />
    </div>
  );
}
