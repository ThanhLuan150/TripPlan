import {useTranslation} from 'react-i18next';
import {useNavigate, useParams} from 'react-router-dom';
import {IoBookmark, IoBookmarkOutline} from 'react-icons/io5';
import {routes} from '@/app/routes';
import BackHeader from '@/components/layout/BackHeader';
import {landmarkApi} from '../api/landmarkApi';
import LandmarkChat from '../components/LandmarkChat';
import {ConfidenceBadge, Disclaimer, LandmarkDetails, LoadState} from '../components/Parts';
import {landmarkError} from '../errors';
import {useLandmarkChange, useRecognition} from '../hooks';

// One candidate: what trusted sources say about it, and follow-up questions.
export default function LandmarkDetailPage() {
  const {t} = useTranslation();
  const navigate = useNavigate();
  const {recognitionId = '', candidateId} = useParams();
  const {data, error, refetch} = useRecognition(recognitionId);
  const candidate = data?.candidates.find(item => item.id === candidateId);
  const toggle = useLandmarkChange((savedId: string | null) =>
    savedId ? landmarkApi.unsave(savedId) : landmarkApi.save(recognitionId, candidateId!),
  );
  const Icon = candidate?.savedId ? IoBookmark : IoBookmarkOutline;

  return (
    <>
      <BackHeader
        title={candidate?.landmarkName ?? t('landmarks.title')}
        onBack={() => navigate(routes.LandmarkRecognitionScreen(recognitionId))}
      />
      <main className="mx-auto max-w-3xl space-y-4 p-4">
        {!data ? (
          <LoadState error={error} retry={() => refetch()} />
        ) : !candidate ? (
          <p role="alert" className="card p-4 text-center text-sm text-slate-600">
            {t('landmarks.errors.notFound')}
          </p>
        ) : (
          <>
            <section className="card space-y-2 p-4">
              <h1 className="text-xl font-bold text-slate-900">{candidate.landmarkName}</h1>
              {candidate.location && <p className="text-sm text-slate-600">{candidate.location}</p>}
              <ConfidenceBadge landmark={candidate} />
              {!(data.certain && data.candidates[0].id === candidate.id) && (
                <p className="text-sm text-amber-800">{t('landmarks.result.possible')}</p>
              )}
              <button type="button" className="btn btn-outline" disabled={toggle.isPending} onClick={() => toggle.mutate(candidate.savedId)}>
                <Icon size={18} aria-hidden />
                {t(candidate.savedId ? 'landmarks.saved.remove' : 'landmarks.saved.add')}
              </button>
              {toggle.error && (
                <p role="alert" className="text-sm text-rose-700">
                  {t(landmarkError(toggle.error).key)}
                </p>
              )}
            </section>
            <Disclaimer />
            <LandmarkDetails landmark={candidate} />
            <LandmarkChat
              key={candidate.id}
              recognitionId={recognitionId}
              candidateId={candidate.id}
              turns={data.conversation.filter(turn => turn.candidateId === candidate.id)}
            />
          </>
        )}
      </main>
    </>
  );
}
