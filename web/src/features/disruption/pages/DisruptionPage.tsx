import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {useNavigate, useParams} from 'react-router-dom';
import {routes} from '@/app/routes';
import BackHeader from '@/components/layout/BackHeader';
import ConfirmModal from '@/components/ui/ConfirmModal';
import Spinner from '@/components/ui/Spinner';
import Toast from '@/components/ui/Toast';
import {formatDate} from '@/lib/date';
import {disruptionApi} from '../api/disruptionApi';
import {DaysDiff, Disclaimer, StatusBadge, TextList} from '../components/Parts';
import {disruptionError} from '../errors';
import {useDisruption, useDisruptionStep} from '../hooks';
import type {ImpactAnalysis, RecoverySuggestion} from '../types';

// AI-009: one disruption: what it affects, the recovery scenarios side by side, the preview, apply and undo.
export default function DisruptionPage() {
  const {t} = useTranslation();
  const {idTrip, disruptionId} = useParams();
  const navigate = useNavigate();
  const query = useDisruption(disruptionId);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [asking, setAsking] = useState<'apply' | 'undo' | null>(null);

  const step = {tripId: idTrip, id: disruptionId};
  const analyze = useDisruptionStep(step.tripId, step.id, () => disruptionApi.analyze(disruptionId!));
  const suggest = useDisruptionStep(step.tripId, step.id, () => disruptionApi.recoveryOptions(disruptionId!));
  const apply = useDisruptionStep(step.tripId, step.id, (suggestionId: string) => disruptionApi.apply(disruptionId!, suggestionId), {changesTrip: true});
  const undo = useDisruptionStep(step.tripId, step.id, () => disruptionApi.undo(disruptionId!), {changesTrip: true});
  const busy = analyze.isPending || suggest.isPending || apply.isPending || undo.isPending;

  const fail = (error: unknown) => {
    const {key, params} = disruptionError(error);
    Toast.show({type: 'error', text1: t(key, params)});
  };
  const done = (key: string) => () => {
    setPreviewId(null);
    Toast.show({type: 'success', text1: t(key)});
  };

  const header = <BackHeader title={t('disruption.title')} onBack={() => navigate(routes.DisruptionsScreen(idTrip!))} />;
  if (query.isError) {
    return (
      <>
        {header}
        <p role="alert" className="p-6 text-center text-slate-600">
          {t(disruptionError(query.error).key)}
        </p>
      </>
    );
  }
  if (!query.data) {
    return (
      <>
        {header}
        <div className="grid place-items-center p-8">
          <Spinner />
        </div>
      </>
    );
  }

  const {disruption, suggestions, history, canEdit} = query.data;
  const applied = disruption.status === 'applied';
  const preview = suggestions.find(s => s.id === previewId && s.preview);

  return (
    <>
      {header}
      <main className="mx-auto max-w-5xl space-y-4 p-4">
        <Disclaimer />

        <section className="card space-y-2 p-4">
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-lg font-semibold text-slate-900">
              {disruption.customCategory || t(`disruption.categories.${disruption.category}`)}
            </h2>
            <StatusBadge status={disruption.status} />
          </div>
          <p className="text-sm whitespace-pre-line text-slate-700">{disruption.description}</p>
          <p className="text-xs text-slate-500">
            {[
              t('disruption.userReported'),
              disruption.reportedBy && t('disruption.reportedBy', {name: disruption.reportedBy}),
              disruption.date && formatDate(disruption.date),
              disruption.expectedDelayMinutes !== null && t('disruption.delayValue', {minutes: disruption.expectedDelayMinutes}),
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {disruption.attachments.length > 0 && (
            <div className="flex gap-2">
              {disruption.attachments.map((url, i) => (
                <a key={url} href={url} target="_blank" rel="noreferrer">
                  <img src={url} alt={t('disruption.photo', {number: i + 1})} className="size-20 rounded-lg object-cover" />
                </a>
              ))}
            </div>
          )}
          {canEdit && !applied && (
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => analyze.mutate(undefined, {onError: fail})}>
              {analyze.isPending && <Spinner />}
              {t(analyze.isPending ? 'disruption.analysis.running' : disruption.analysis ? 'disruption.analysis.again' : 'disruption.analysis.run')}
            </button>
          )}
          {applied && canEdit && (
            <button type="button" className="btn btn-outline" disabled={busy} onClick={() => setAsking('undo')}>
              {t('disruption.undo.button')}
            </button>
          )}
        </section>

        {disruption.analysis && <Analysis analysis={disruption.analysis} />}

        {disruption.analysis && (
          <section aria-label={t('disruption.options.title')} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-slate-900">{t('disruption.options.title')}</h2>
              {canEdit && !applied && (
                <button type="button" className="btn btn-primary" disabled={busy} onClick={() => suggest.mutate(undefined, {onError: fail, onSuccess: () => setPreviewId(null)})}>
                  {suggest.isPending && <Spinner />}
                  {t(suggest.isPending ? 'disruption.options.running' : suggestions.length ? 'disruption.options.again' : 'disruption.options.run')}
                </button>
              )}
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {suggestions.map(suggestion => (
                <Scenario
                  key={suggestion.id}
                  suggestion={suggestion}
                  selected={suggestion.id === previewId}
                  onPreview={() => setPreviewId(suggestion.id)}
                />
              ))}
            </div>
          </section>
        )}

        {preview && !applied && (
          <section aria-label={t('disruption.options.preview')} className="card space-y-3 p-4">
            <h2 className="text-lg font-semibold text-slate-900">{t('disruption.options.previewTitle', {name: preview.title})}</h2>
            {preview.preview!.length === 0 ? (
              <p className="text-sm text-slate-600">{t('disruption.options.noChanges')}</p>
            ) : (
              <DaysDiff days={preview.preview!} />
            )}
            {canEdit && (
              <button type="button" className="btn btn-primary" disabled={busy} onClick={() => setAsking('apply')}>
                {apply.isPending && <Spinner />}
                {t('disruption.apply.button')}
              </button>
            )}
          </section>
        )}

        {history.length > 0 && (
          <section aria-label={t('disruption.changes.title')} className="space-y-2">
            <h2 className="text-lg font-semibold text-slate-900">{t('disruption.changes.title')}</h2>
            {history.map(entry => (
              <div key={entry.id} className="card space-y-2 p-4">
                <p className="text-sm text-slate-700">
                  {t('disruption.changes.applied', {name: entry.appliedBy, time: formatDate(entry.appliedAt)})}
                </p>
                {entry.undoneAt && (
                  <p className="text-sm text-slate-500">
                    {t('disruption.changes.undone', {name: entry.undoneBy, time: formatDate(entry.undoneAt)})}
                  </p>
                )}
                <DaysDiff days={entry.days} />
              </div>
            ))}
          </section>
        )}
      </main>

      <ConfirmModal
        visible={asking !== null}
        title={t(asking === 'undo' ? 'disruption.undo.title' : 'disruption.apply.title')}
        confirmText={t(asking === 'undo' ? 'disruption.undo.confirm' : 'disruption.apply.confirm')}
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          if (asking === 'undo') {
            undo.mutate(undefined, {onError: fail, onSuccess: done('disruption.undo.done')});
          } else if (preview) {
            apply.mutate(preview.id, {onError: fail, onSuccess: done('disruption.apply.done')});
          }
          setAsking(null);
        }}>
        <p className="text-center text-sm text-slate-600">
          {t(asking === 'undo' ? 'disruption.undo.message' : 'disruption.apply.message')}
        </p>
      </ConfirmModal>
    </>
  );
}

function Analysis({analysis}: {analysis: ImpactAnalysis}) {
  const {t} = useTranslation();
  return (
    <section aria-label={t('disruption.analysis.title')} className="card space-y-3 p-4">
      <h2 className="text-lg font-semibold text-slate-900">{t('disruption.analysis.title')}</h2>
      <p className="text-sm text-slate-700">{analysis.summary}</p>
      <div>
        <h4 className="text-sm font-semibold text-slate-800">{t('disruption.analysis.affected')}</h4>
        {analysis.affected.length === 0 && <p className="text-sm text-slate-500">{t('disruption.analysis.none')}</p>}
        <ul className="mt-1 space-y-2">
          {analysis.affected.map(item => (
            <li key={item.activityId} className="rounded-xl p-3 text-sm ring-1 ring-slate-200">
              <p className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
                {item.name}
                <span className="rounded-full bg-rose-50 px-2 py-0.5 text-xs text-rose-700">{t(`disruption.analysis.impact.${item.impact}`)}</span>
                {item.completed && (
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700">{t('disruption.analysis.completed')}</span>
                )}
              </p>
              {item.explanation && <p className="mt-1 text-slate-600">{item.explanation}</p>}
            </li>
          ))}
        </ul>
      </div>
      <TextList title={t('disruption.analysis.subsequent')} items={analysis.subsequent.map(item => item.name)} />
      <TextList
        title={t('disruption.analysis.dependencies')}
        items={analysis.dependencies.map(item => `${item.from} → ${item.to}${item.reason ? `: ${item.reason}` : ''}`)}
      />
      <TextList title={t('disruption.analysis.conflicts')} items={analysis.conflicts} />
      <TextList
        title={t('disruption.analysis.remaining')}
        items={[analysis.remainingTime, t('disruption.analysis.remainingDays', {count: analysis.remainingDays})].filter(Boolean)}
      />
      <TextList title={t('disruption.analysis.verify')} items={analysis.verify} />
    </section>
  );
}

function Scenario({suggestion, selected, onPreview}: {suggestion: RecoverySuggestion; selected: boolean; onPreview: () => void}) {
  const {t} = useTranslation();
  const minutes = suggestion.timeImpactMinutes;
  const time =
    minutes === null
      ? t('disruption.options.timeUnknown')
      : minutes === 0
        ? t('disruption.options.timeSame')
        : t(minutes > 0 ? 'disruption.options.timeMore' : 'disruption.options.timeLess', {minutes: Math.abs(minutes)});
  return (
    <article data-testid={`scenario-${suggestion.scenario}`} className={`card flex flex-col gap-2 p-4 ${selected ? 'ring-2 ring-brand-600' : ''}`}>
      <p className="text-xs font-semibold text-brand-700 uppercase">{t(`disruption.options.scenarios.${suggestion.scenario}`)}</p>
      <h3 className="font-semibold text-slate-900">{suggestion.title}</h3>
      <p className="text-sm text-slate-600">{suggestion.impactSummary}</p>
      <dl className="grid grid-cols-2 gap-2 text-sm">
        <div>
          <dt className="text-xs text-slate-500">{t('disruption.options.timeImpact')}</dt>
          <dd className="text-slate-800">{time}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">{t('disruption.options.cost')}</dt>
          <dd className="text-slate-800">{t('disruption.options.costUnknown')}</dd>
        </div>
      </dl>
      <TextList
        title={t('disruption.options.changes')}
        items={
          suggestion.proposedChanges.length === 0
            ? [t('disruption.options.noChanges')]
            : suggestion.proposedChanges.map(change =>
              t(`disruption.options.change.${change.type}`, {
                name: change.name,
                day: change.day,
                toDay: change.toDay,
                to: change.replacement?.name,
              }),
            )
        }
      />
      <TextList title={t('disruption.options.pros')} items={suggestion.pros} />
      <TextList title={t('disruption.options.cons')} items={suggestion.cons} />
      <TextList title={t('disruption.options.verify')} items={suggestion.verify} />
      <div className="mt-auto pt-2">
        {suggestion.status !== 'proposed' && (
          <p className="mb-2 text-sm font-semibold text-slate-700">{t(`disruption.options.${suggestion.status}`)}</p>
        )}
        {suggestion.stale ? (
          <p className="text-sm text-amber-700">{t('disruption.options.stale')}</p>
        ) : (
          suggestion.applicable && (
            <button type="button" className="btn btn-outline w-full" aria-pressed={selected} onClick={onPreview}>
              {t('disruption.options.preview')}
            </button>
          )
        )}
      </div>
    </article>
  );
}
