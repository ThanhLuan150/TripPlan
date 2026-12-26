import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {Link, useNavigate} from 'react-router-dom';
import {IoTrashOutline} from 'react-icons/io5';
import {routes} from '@/app/routes';
import BackHeader from '@/components/layout/BackHeader';
import ConfirmModal from '@/components/ui/ConfirmModal';
import {Disclaimer, Failure, Loading, Words} from '../components/Parts';
import {useProgress, useRemoveSession, useSessions} from '../hooks';
import type {Progress, SessionHead} from '../types';

// AI-013: what was practised: totals, the last 30 days, scenarios, words and every session.
export default function ProgressPage() {
  const {t} = useTranslation();
  const navigate = useNavigate();
  const progress = useProgress();

  return (
    <>
      <BackHeader title={t('languageCoach.progress.title')} onBack={() => navigate(routes.LanguageCoach)} />
      <main className="mx-auto max-w-3xl space-y-4 p-4">
        <Disclaimer />
        {progress.isError ? <Failure error={progress.error} /> : !progress.data ? <Loading /> : <Summary progress={progress.data} />}
        <History />
      </main>
    </>
  );
}

function Summary({progress}: {progress: Progress}) {
  const {t} = useTranslation();
  const most = Math.max(1, ...progress.calendar.map(day => day.answers));
  return (
    <>
      <dl className="grid grid-cols-3 gap-2 text-center">
        {(['completedSessions', 'practiceDays', 'streak'] as const).map(key => (
          <div key={key} className="card p-3">
            <dt className="text-xs text-slate-500">{t(`languageCoach.progress.${key}`)}</dt>
            <dd className="text-2xl font-bold text-slate-900">{progress[key]}</dd>
          </div>
        ))}
      </dl>

      <section aria-label={t('languageCoach.progress.frequency')} className="card space-y-2 p-4">
        <h2 className="text-sm font-semibold text-slate-900">{t('languageCoach.progress.frequency')}</h2>
        <ul className="flex h-16 items-end gap-0.5">
          {progress.calendar.map(day => {
            const label = t('languageCoach.progress.day', {date: day.date, count: day.answers});
            return (
              <li
                key={day.date}
                title={label}
                aria-label={label}
                className={`flex-1 rounded-sm ${day.answers ? 'bg-brand-600' : 'bg-slate-200'}`}
                style={{height: `${Math.max(8, (day.answers / most) * 100)}%`}}
              />
            );
          })}
        </ul>
      </section>

      <section aria-label={t('languageCoach.progress.scenarios')} className="card space-y-2 p-4">
        <h2 className="text-sm font-semibold text-slate-900">{t('languageCoach.progress.scenarios')}</h2>
        {progress.scenarios.length === 0 && <p className="text-sm text-slate-500">{t('languageCoach.progress.noScenarios')}</p>}
        <ul className="space-y-1 text-sm">
          {progress.scenarios.map(item => (
            <li key={item.scenarioId} className="flex items-center justify-between gap-2">
              <span>
                {item.name}
                <span className="text-xs text-slate-500">{` · ${t('languageCoach.progress.times', {count: item.count})}`}</span>
              </span>
              <Link to={`${routes.LanguageCoach}?scenario=${item.scenarioId}`} className="text-xs font-semibold text-brand-700">
                {t('languageCoach.progress.repeat')}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label={t('languageCoach.progress.vocabulary')} className="card space-y-2 p-4">
        <h2 className="text-sm font-semibold text-slate-900">{t('languageCoach.progress.vocabulary')}</h2>
        {progress.vocabulary.length === 0 ? (
          <p className="text-sm text-slate-500">{t('languageCoach.progress.noVocabulary')}</p>
        ) : (
          [...new Set(progress.vocabulary.map(word => word.language))].map(language => (
            <div key={language}>
              <h3 className="text-xs font-semibold text-slate-500 uppercase">{language}</h3>
              <Words words={progress.vocabulary.filter(word => word.language === language)} />
            </div>
          ))
        )}
      </section>
    </>
  );
}

function History() {
  const {t, i18n} = useTranslation();
  const [page, setPage] = useState(1);
  const history = useSessions(page);
  const remove = useRemoveSession();
  const [removing, setRemoving] = useState<SessionHead>();

  return (
    <section aria-label={t('languageCoach.history.title')} className="space-y-2">
      <h2 className="text-sm font-semibold text-slate-900">{t('languageCoach.history.title')}</h2>
      {history.isError ? (
        <Failure error={history.error} />
      ) : !history.data ? (
        <Loading />
      ) : history.data.sessions.length === 0 ? (
        <p className="card p-4 text-center text-sm text-slate-500">{t('languageCoach.history.empty')}</p>
      ) : (
        <ul className="space-y-2">
          {history.data.sessions.map(session => (
            <li key={session.id} className="card flex flex-wrap items-center gap-3 p-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-slate-900">{session.scenarioName}</p>
                <p className="text-xs text-slate-500">
                  {[
                    new Date(session.startedAt).toLocaleDateString(i18n.language),
                    session.targetLanguage.toUpperCase(),
                    t(`languageCoach.levels.${session.proficiencyLevel}`),
                    t(`languageCoach.history.${session.status}`),
                  ].join(' · ')}
                </p>
              </div>
              <Link to={routes.LanguageCoachSession(session.id)} className="btn btn-outline">
                {t(session.status === 'active' ? 'languageCoach.history.continue' : 'languageCoach.history.review')}
              </Link>
              <Link
                to={`${routes.LanguageCoach}?scenario=${session.scenarioId}&target=${session.targetLanguage}&level=${session.proficiencyLevel}`}
                className="btn btn-outline">
                {t('languageCoach.progress.repeat')}
              </Link>
              <button
                type="button"
                aria-label={t('languageCoach.history.delete', {name: session.scenarioName})}
                className="grid size-9 place-items-center rounded-full text-slate-500 hover:bg-slate-100"
                onClick={() => setRemoving(session)}>
                <IoTrashOutline size={16} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      {remove.isError && <Failure error={remove.error} />}
      {history.data && (page > 1 || history.data.hasMore) && (
        <div className="flex justify-between">
          <button type="button" className="btn btn-outline" disabled={page === 1} onClick={() => setPage(page - 1)}>
            {t('languageCoach.history.newer')}
          </button>
          <button type="button" className="btn btn-outline" disabled={!history.data.hasMore} onClick={() => setPage(page + 1)}>
            {t('languageCoach.history.older')}
          </button>
        </div>
      )}
      <ConfirmModal
        visible={!!removing}
        danger
        title={t('languageCoach.history.deleteTitle')}
        confirmText={t('languageCoach.history.confirmDelete')}
        onCancel={() => setRemoving(undefined)}
        onConfirm={() => {
          remove.mutate(removing!.id);
          setRemoving(undefined);
        }}
      />
    </section>
  );
}
