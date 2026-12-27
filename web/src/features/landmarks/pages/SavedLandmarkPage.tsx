import {useTranslation} from 'react-i18next';
import {useNavigate, useParams} from 'react-router-dom';
import {routes} from '@/app/routes';
import BackHeader from '@/components/layout/BackHeader';
import {ConfidenceBadge, Disclaimer, LandmarkDetails, LoadState} from '../components/Parts';
import {useSavedLandmark} from '../hooks';

export default function SavedLandmarkPage() {
  const {t} = useTranslation();
  const navigate = useNavigate();
  const {savedId} = useParams();
  const {data, error, refetch} = useSavedLandmark(savedId);

  return (
    <>
      <BackHeader title={data?.landmarkName ?? t('landmarks.saved.title')} onBack={() => navigate(routes.LandmarkSaved)} />
      <main className="mx-auto max-w-3xl space-y-4 p-4">
        {!data ? (
          <LoadState error={error} retry={() => refetch()} />
        ) : (
          <>
            <section className="card space-y-2 p-4">
              <h1 className="text-xl font-bold text-slate-900">{data.landmarkName}</h1>
              {data.location && <p className="text-sm text-slate-600">{data.location}</p>}
              <ConfidenceBadge landmark={data} />
            </section>
            <Disclaimer />
            <LandmarkDetails landmark={data} />
          </>
        )}
      </main>
    </>
  );
}
