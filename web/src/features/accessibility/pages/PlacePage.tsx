import {useTranslation} from 'react-i18next';
import {useNavigate, useParams} from 'react-router-dom';
import {routes} from '@/app/routes';
import BackHeader from '@/components/layout/BackHeader';
import {AnalysisView, Disclaimer, Failure, Loading, Sources} from '../components/Parts';
import {useAssess, usePlace} from '../hooks';

// AI-011: what is recorded about one place.
export default function PlacePage() {
  const {t} = useTranslation();
  const navigate = useNavigate();
  const {placeId} = useParams();
  const query = usePlace(placeId);
  const assess = useAssess();
  const data = query.data;

  return (
    <>
      <BackHeader title={data?.destination.name ?? t('accessibility.title')} onBack={() => navigate(routes.AccessibilityScreen)} />
      <main className="mx-auto max-w-3xl space-y-4 p-4">
        <Disclaimer />
        {query.isError ? (
          <Failure error={query.error} />
        ) : !data ? (
          <Loading />
        ) : (
          <>
            <p className="text-sm text-slate-600">{data.destination.address || data.destination.province}</p>
            {assess.isError && <Failure error={assess.error} />}
            <button
              type="button"
              className="btn btn-primary w-full"
              disabled={assess.isPending}
              onClick={() =>
                assess.mutate(
                  {destinationId: data.destination.id},
                  {onSuccess: result => navigate(routes.AccessibilityAssessmentScreen(result.id))},
                )
              }>
              {t(assess.isPending ? 'accessibility.check.checking' : 'accessibility.check.forMe')}
            </button>
            <AnalysisView analysis={data.analysis} />
            <Sources sources={data.sourceReferences} />
          </>
        )}
      </main>
    </>
  );
}
