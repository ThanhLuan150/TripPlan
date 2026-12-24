import {useTranslation} from 'react-i18next';
import {Link, useNavigate, useParams} from 'react-router-dom';
import {routes} from '@/app/routes';
import BackHeader from '@/components/layout/BackHeader';
import {AnalysisView, Disclaimer, Failure, FactLine, Loading, OverallBadge, Sources, StatusBadge} from '../components/Parts';
import {useAssessment, useCategoryLabel} from '../hooks';
import {restsOnUnverified} from '../basis';
import type {Assessment, Basis, RequirementStatus} from '../types';

// AI-011: how one place fits what the person needs.
export default function AssessmentPage() {
  const {t} = useTranslation();
  const navigate = useNavigate();
  const {assessmentId} = useParams();
  const query = useAssessment(assessmentId);

  return (
    <>
      <BackHeader title={query.data?.destination.name ?? t('accessibility.title')} onBack={() => navigate(routes.AccessibilityScreen)} />
      <main className="mx-auto max-w-3xl space-y-4 p-4">
        <Disclaimer />
        {query.isError ? <Failure error={query.error} /> : !query.data ? <Loading /> : <Result data={query.data} />}
      </main>
    </>
  );
}

function Result({data}: {data: Assessment}) {
  const {t, i18n} = useTranslation();
  const label = useCategoryLabel();
  const facts = new Map(data.analysis.facts.map(fact => [fact.id, fact]));
  const row = (key: string, name: string, item: {status: RequirementStatus; basis: Basis; evidence: string[]; explanation: string; difficulty?: string}) => (
    <li key={key} className="space-y-1">
      <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-800">
        {name}
        <StatusBadge status={item.status} basis={item.basis} />
      </span>
      {item.explanation && <p className="text-sm text-slate-700">{item.explanation}</p>}
      {item.difficulty && <p className="text-sm text-amber-800">{item.difficulty}</p>}
      {item.evidence.map(id => (facts.has(id) ? <FactLine key={id} fact={facts.get(id)!} /> : null))}
    </li>
  );

  return (
    <>
      <section aria-label={t('accessibility.result.title')} className="card space-y-2 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <OverallBadge overall={data.overall} />
          <span className="text-xs text-slate-500">
            {t('accessibility.result.confidence', {
              level: t(`accessibility.result.levels.${data.confidenceLevel}`),
              percent: Math.round(data.confidence * 100),
            })}
          </span>
        </div>
        {restsOnUnverified(data) && <p className="text-sm text-amber-800">{t('accessibility.result.restsOnUnverified')}</p>}
        {data.summary && <p className="text-sm text-slate-700">{data.summary}</p>}
        {data.aiStatus === 'used' && <p className="text-xs text-slate-500">{t('accessibility.result.aiNote')}</p>}
        {data.aiStatus === 'failed' && (
          <p role="status" className="text-sm text-amber-800">
            {t('accessibility.result.aiFailed')}
          </p>
        )}
        <p className="text-xs text-slate-500">
          {t('accessibility.result.assessedAt', {time: new Date(data.assessedAt).toLocaleString(i18n.language)})}
          {data.stale && ` · ${t('accessibility.result.stale')}`}
        </p>
        <Link to={routes.AccessibilityPlaceScreen(data.destination.id)} className="text-sm font-medium text-brand-700 hover:underline">
          {t('accessibility.result.placeLink')}
        </Link>
      </section>

      <section aria-label={t('accessibility.result.requirements')} className="card space-y-3 p-4">
        <h2 className="text-sm font-semibold text-slate-900">{t('accessibility.result.requirements')}</h2>
        <ul className="space-y-3">
          {data.requirements.map(item => row(item.key, label(item.key, item.label), item))}
          {data.custom.map(item => row(`custom:${item.text}`, item.text, item))}
        </ul>
      </section>

      {data.difficulties.length > 0 && (
        <section aria-label={t('accessibility.result.difficulties')} className="card space-y-2 p-4">
          <h2 className="text-sm font-semibold text-slate-900">{t('accessibility.result.difficulties')}</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
            {data.difficulties.map(item => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      )}

      {data.alternatives.length > 0 && (
        <section aria-label={t('accessibility.result.alternatives')} className="card space-y-2 p-4">
          <h2 className="text-sm font-semibold text-slate-900">{t('accessibility.result.alternatives')}</h2>
          <ul className="space-y-2">
            {data.alternatives.map(other => (
              <li key={other.id} className="flex flex-wrap items-center gap-2 text-sm">
                <Link to={routes.AccessibilityPlaceScreen(other.id)} className="font-medium text-brand-700 hover:underline">
                  {other.name}
                </Link>
                <span className="text-xs text-slate-500">{t('accessibility.result.meets', {met: other.met, total: other.total})}</span>
                <Link
                  to={`${routes.AccessibilityCompare}?ids=${data.destination.id},${other.id}`}
                  className="text-xs text-slate-600 underline">
                  {t('accessibility.result.compare')}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <AnalysisView analysis={data.analysis} />
      <Sources sources={data.sourceReferences} />
    </>
  );
}
