import {useTranslation} from 'react-i18next';
import {Link, useNavigate, useSearchParams} from 'react-router-dom';
import {routes} from '@/app/routes';
import BackHeader from '@/components/layout/BackHeader';
import {Disclaimer, Failure, Loading, OverallBadge, StatusBadge} from '../components/Parts';
import {useCategoryLabel, useComparison} from '../hooks';
import {restsOnUnverified} from '../basis';
import type {Comparison} from '../types';

// AI-011: several places side by side.
export default function ComparePage() {
  const {t} = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const ids = (params.get('ids') ?? '').split(',').filter(Boolean);
  const query = useComparison(ids);

  return (
    <>
      <BackHeader title={t('accessibility.compare.title')} onBack={() => navigate(routes.AccessibilityScreen)} />
      <main className="mx-auto max-w-4xl space-y-4 p-4">
        <Disclaimer />
        {ids.length < 2 ? (
          <p className="card p-4 text-center text-sm text-slate-600">{t('accessibility.errors.invalidComparison')}</p>
        ) : query.isError ? (
          <Failure error={query.error} />
        ) : !query.data ? (
          <Loading />
        ) : (
          <Table data={query.data} />
        )}
      </main>
    </>
  );
}

function Table({data}: {data: Comparison}) {
  const {t} = useTranslation();
  const label = useCategoryLabel();
  const best = data.assessments.find(item => item.destination.id === data.best);

  return (
    <>
      <p role="status" className="text-sm text-slate-700">
        {best ? t('accessibility.compare.best', {name: best.destination.name}) : t('accessibility.compare.noBest')}
      </p>
      <div className="card overflow-x-auto p-0">
        <table className="w-full min-w-max text-left text-sm">
          <caption className="sr-only">{t('accessibility.compare.title')}</caption>
          <thead>
            <tr className="border-b border-slate-100">
              <th scope="col" className="p-3">
                {t('accessibility.compare.criterion')}
              </th>
              {data.assessments.map(item => (
                <th key={item.id} scope="col" className={`p-3 ${item.destination.id === data.best ? 'bg-emerald-50' : ''}`}>
                  <Link to={routes.AccessibilityAssessmentScreen(item.id)} className="text-brand-700 hover:underline">
                    {item.destination.name}
                  </Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-slate-100">
              <th scope="row" className="p-3 font-medium">
                {t('accessibility.compare.overall')}
              </th>
              {data.assessments.map(item => (
                <td key={item.id} className="p-3">
                  <OverallBadge overall={item.overall} />
                  {restsOnUnverified(item) && <p className="mt-1 max-w-52 text-xs text-amber-800">{t('accessibility.result.restsOnUnverified')}</p>}
                </td>
              ))}
            </tr>
            {data.criteria.map(criterion => (
              <tr key={criterion.key} className="border-b border-slate-100">
                <th scope="row" className="p-3 font-medium">
                  {criterion.key.startsWith('custom:') ? criterion.label : label(criterion.key, criterion.label)}
                </th>
                {criterion.results.map((status, i) => (
                  <td key={data.assessments[i].id} className="p-3">
                    <StatusBadge status={status} basis={criterion.bases[i]} />
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <th scope="row" className="p-3 font-medium">
                {t('accessibility.compare.confidence')}
              </th>
              {data.assessments.map(item => (
                <td key={item.id} className="p-3 text-slate-600">
                  {t(`accessibility.result.levels.${item.confidenceLevel}`)}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </>
  );
}
