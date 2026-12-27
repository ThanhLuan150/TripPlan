import {FormEvent, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {useNavigate, useParams} from 'react-router-dom';
import {routes} from '@/app/routes';
import BackHeader from '@/components/layout/BackHeader';
import ConfirmModal from '@/components/ui/ConfirmModal';
import {Disclaimer, Failure, FeedbackPanel, Loading, Words} from '../components/Parts';
import {useCompleteSession, useRemoveSession, useSendMessage, useSession, useStartSession} from '../hooks';
import type {Message, Session} from '../types';

const MAX_MESSAGE = 500;

// AI-013: the roleplay itself: the AI's lines, the learner's answers and the feedback on each.
export default function SessionPage() {
  const {t} = useTranslation();
  const navigate = useNavigate();
  const {sessionId} = useParams();
  const session = useSession(sessionId);

  return (
    <>
      <BackHeader title={session.data?.scenarioName ?? t('languageCoach.title')} onBack={() => navigate(routes.LanguageCoach)} />
      <main className="mx-auto max-w-3xl space-y-4 p-4">
        <Disclaimer emergency={session.data?.category === 'emergency'} />
        {session.isError ? (
          <Failure error={session.error} />
        ) : !session.data ? (
          <Loading />
        ) : (
          <Conversation key={session.data.id} session={session.data} />
        )}
      </main>
    </>
  );
}

function Conversation({session}: {session: Session}) {
  const {t} = useTranslation();
  const navigate = useNavigate();
  const send = useSendMessage(session.id);
  const complete = useCompleteSession();
  const start = useStartSession();
  const remove = useRemoveSession();
  const [text, setText] = useState('');
  const [hintOpen, setHintOpen] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const active = session.status === 'active';
  const full = session.turnCount >= session.maxTurns;
  const lastFeedback = [...session.messages].reverse().find(message => message.feedback)?.id;
  const hint = [...session.messages].reverse().find(message => message.role === 'assistant')?.hint;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const content = text.trim();
    if (content && !send.isPending) {
      send.mutate(content, {
        onSuccess: () => {
          setText('');
          setHintOpen(false);
        },
      });
    }
  };

  // the new conversation is opened first, so a failure leaves the old one in place
  const restart = () => {
    setRestarting(false);
    start.mutate(
      {
        scenarioId: session.scenarioId,
        sourceLanguage: session.sourceLanguage,
        targetLanguage: session.targetLanguage,
        proficiencyLevel: session.proficiencyLevel,
      },
      {
        onSuccess: next => {
          if (active) {
            remove.mutate(session.id);
          }
          navigate(routes.LanguageCoachSession(next.id), {replace: true});
        },
      },
    );
  };

  return (
    <>
      <p className="text-xs text-slate-500">
        {t('languageCoach.session.turns', {count: session.turnCount, max: session.maxTurns})}
        {` · ${t(`languageCoach.levels.${session.proficiencyLevel}`)}`}
      </p>
      <ol aria-label={t('languageCoach.session.conversation')} className="space-y-3">
        {session.messages.map(message => (
          <li key={message.id} className="space-y-2">
            <Bubble message={message} />
            {message.feedback && <FeedbackPanel feedback={message.feedback} open={message.id === lastFeedback} />}
          </li>
        ))}
      </ol>

      {send.isError && <Failure error={send.error} />}
      {complete.isError && <Failure error={complete.error} />}
      {start.isError && <Failure error={start.error} />}

      {active ? (
        <form onSubmit={submit} aria-label={t('languageCoach.session.reply')} className="card space-y-2 p-3">
          {full && <p className="text-sm text-amber-700">{t('languageCoach.errors.full')}</p>}
          {hintOpen && hint && (
            <p role="status" className="rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-900">
              {hint}
            </p>
          )}
          <textarea
            className="field w-full"
            rows={2}
            maxLength={MAX_MESSAGE}
            disabled={full}
            aria-label={t('languageCoach.session.answer')}
            placeholder={t('languageCoach.session.answer')}
            value={text}
            onChange={e => setText(e.target.value)}
          />
          <div className="flex gap-2">
            <button type="button" className="btn btn-outline" disabled={!hint} onClick={() => setHintOpen(!hintOpen)}>
              {t('languageCoach.session.hint')}
            </button>
            <button type="submit" className="btn btn-primary flex-1" disabled={full || !text.trim() || send.isPending}>
              {t(send.isPending ? 'languageCoach.session.checking' : 'languageCoach.session.send')}
            </button>
          </div>
        </form>
      ) : (
        <p role="status" className="card p-4 text-center text-sm font-semibold text-emerald-700">
          {t('languageCoach.session.completed')}
        </p>
      )}

      <div className="flex gap-2">
        <button type="button" className="btn btn-outline flex-1" disabled={start.isPending} onClick={() => setRestarting(true)}>
          {t(start.isPending ? 'languageCoach.setup.starting' : 'languageCoach.session.restart')}
        </button>
        {active && (
          <button
            type="button"
            className="btn btn-outline flex-1"
            disabled={!session.turnCount || complete.isPending || send.isPending}
            onClick={() => complete.mutate(session.id)}>
            {t('languageCoach.session.finish')}
          </button>
        )}
      </div>

      {session.vocabulary.length > 0 && (
        <section aria-label={t('languageCoach.session.vocabulary')} className="card space-y-2 p-4">
          <h2 className="text-sm font-semibold text-slate-900">{t('languageCoach.session.vocabulary')}</h2>
          <Words words={session.vocabulary} />
        </section>
      )}

      <ConfirmModal
        visible={restarting}
        title={t('languageCoach.session.restartTitle')}
        confirmText={t('languageCoach.session.restart')}
        onCancel={() => setRestarting(false)}
        onConfirm={restart}>
        <p className="text-center text-sm text-slate-500">
          {t(active ? 'languageCoach.session.restartActive' : 'languageCoach.session.restartDone')}
        </p>
      </ConfirmModal>
    </>
  );
}

function Bubble({message}: {message: Message}) {
  const {t} = useTranslation();
  const [translated, setTranslated] = useState(false);
  const mine = message.role === 'user';
  return (
    <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[85%] rounded-2xl px-4 py-2 text-sm ${mine ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-900'}`}>
        <p className="whitespace-pre-wrap">{message.content}</p>
        {translated && <p className="mt-1 text-xs text-slate-600">{message.translation}</p>}
        {message.translation && (
          <button type="button" className="mt-1 text-xs font-semibold text-brand-700" onClick={() => setTranslated(!translated)}>
            {t(translated ? 'languageCoach.session.hideTranslation' : 'languageCoach.session.showTranslation')}
          </button>
        )}
      </div>
    </div>
  );
}
