import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {Link, useNavigate} from 'react-router-dom';
import {IoTrashOutline} from 'react-icons/io5';
import {routes} from '@/app/routes';
import BackHeader from '@/components/layout/BackHeader';
import ConfirmModal from '@/components/ui/ConfirmModal';
import {landmarkApi} from '../api/landmarkApi';
import {LoadState} from '../components/Parts';
import {landmarkError} from '../errors';
import {useLandmarkChange, useSavedLandmarks} from '../hooks';
import type {SavedLandmark} from '../types';

// The personal collection.
export default function SavedLandmarksPage() {
  const {t} = useTranslation();
  const navigate = useNavigate();
  const {data, error, refetch} = useSavedLandmarks();
  const [removing, setRemoving] = useState<SavedLandmark>();
  const remove = useLandmarkChange((id: string) => landmarkApi.unsave(id));

  return (
    <>
      <BackHeader title={t('landmarks.saved.title')} onBack={() => navigate(routes.LandmarkScreen)} />
      <main className="mx-auto max-w-3xl space-y-2 p-4">
        {remove.error && (
          <p role="alert" className="text-sm text-rose-700">
            {t(landmarkError(remove.error).key)}
          </p>
        )}
        {!data ? (
          <LoadState error={error} retry={() => refetch()} />
        ) : data.length === 0 ? (
          <p className="text-sm text-slate-500">{t('landmarks.saved.empty')}</p>
        ) : (
          data.map(item => (
            <div key={item.id} className="card flex items-center gap-2 p-3">
              <Link to={routes.LandmarkSavedDetail(item.id)} className="min-w-0 flex-1">
                <span className="block font-semibold text-slate-900">{item.landmarkName}</span>
                <span className="block text-xs text-slate-500">{item.location}</span>
              </Link>
              <button
                type="button"
                aria-label={t('landmarks.saved.removeNamed', {name: item.landmarkName})}
                onClick={() => setRemoving(item)}
                className="grid size-10 place-items-center rounded-full text-rose-600 hover:bg-rose-50">
                <IoTrashOutline size={18} />
              </button>
            </div>
          ))
        )}
      </main>
      <ConfirmModal
        visible={!!removing}
        danger
        title={t('landmarks.saved.removeTitle')}
        confirmText={t('landmarks.saved.removeConfirm')}
        onCancel={() => setRemoving(undefined)}
        onConfirm={() => {
          remove.mutate(removing!.id);
          setRemoving(undefined);
        }}>
        <p className="text-center text-sm text-slate-600">{t('landmarks.saved.removeText', {name: removing?.landmarkName})}</p>
      </ConfirmModal>
    </>
  );
}
