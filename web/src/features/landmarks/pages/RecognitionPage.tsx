import {useTranslation} from 'react-i18next';
import {Link, useNavigate, useParams} from 'react-router-dom';
import {routes} from '@/app/routes';
import BackHeader from '@/components/layout/BackHeader';
import {ConfidenceBadge, Disclaimer, LoadState} from '../components/Parts';
import {useLandmarkImage, useRecognition} from '../hooks';

// The photo and what it may show. A doubtful result is never worded as a fact.
export default function RecognitionPage() {
  const {t} = useTranslation();
  const navigate = useNavigate();
  const {recognitionId} = useParams();
  const {data, error, refetch} = useRecognition(recognitionId);
  const image = useLandmarkImage(recognitionId, !!data?.recognition.hasImage);

  return (
    <>
      <BackHeader title={t('landmarks.result.title')} onBack={() => navigate(routes.LandmarkScreen)} />
      <main className="mx-auto max-w-3xl space-y-4 p-4">
        {!data ? (
          <LoadState error={error} retry={() => refetch()} />
        ) : (
          <>
            {image && <img src={image} alt={t('landmarks.result.photo')} className="max-h-80 w-full rounded-xl object-contain" />}
            {data.candidates.length === 0 ? (
              <div className="card space-y-3 p-4 text-center">
                <p className="text-sm text-slate-700">
                  {t(data.recognition.status === 'failed' ? 'landmarks.result.failed' : 'landmarks.result.unknown')}
                </p>
                <Link to={routes.LandmarkScreen} className="btn btn-primary">
                  {t('landmarks.result.another')}
                </Link>
              </div>
            ) : (
              <>
                <Disclaimer />
                <h2 className="text-lg font-semibold text-slate-900">
                  {t(
                    data.certain
                      ? 'landmarks.result.certain'
                      : data.candidates.length > 1
                        ? 'landmarks.result.several'
                        : 'landmarks.result.unsure',
                  )}
                </h2>
                <ul className="space-y-2">
                  {data.candidates.map(candidate => (
                    <li key={candidate.id}>
                      <Link to={routes.LandmarkDetailScreen(data.recognition.id, candidate.id)} className="card block space-y-2 p-4">
                        <span className="block font-semibold text-slate-900">{candidate.landmarkName}</span>
                        {candidate.location && <span className="block text-sm text-slate-600">{candidate.location}</span>}
                        <ConfidenceBadge landmark={candidate} />
                        {candidate.description && <span className="block text-sm text-slate-600">{t('landmarks.clue', {clue: candidate.description})}</span>}
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </main>
    </>
  );
}
