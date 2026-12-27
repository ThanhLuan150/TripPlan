import {useEffect, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {Link, useNavigate, useSearchParams} from 'react-router-dom';
import {useQueryClient} from '@tanstack/react-query';
import {IoBookmarkOutline, IoCameraOutline, IoImageOutline, IoTrashOutline} from 'react-icons/io5';
import {routes} from '@/app/routes';
import BackHeader from '@/components/layout/BackHeader';
import ConfirmModal from '@/components/ui/ConfirmModal';
import Spinner from '@/components/ui/Spinner';
import {formatDate} from '@/lib/date';
import {landmarkApi} from '../api/landmarkApi';
import {Disclaimer, LoadState} from '../components/Parts';
import {landmarkError} from '../errors';
import {landmarkKeys, useHistory, useLandmarkChange} from '../hooks';

// AI-014: photograph or upload a landmark, and see the earlier recognitions.
export default function LandmarksPage() {
  const {t} = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const [params] = useSearchParams();
  const tripId = params.get('trip') ?? undefined;
  const [page, setPage] = useState(1);
  const history = useHistory(page);
  const [file, setFile] = useState<File>();
  const [url, setUrl] = useState<string>();
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [deleting, setDeleting] = useState<string>();
  const remove = useLandmarkChange((id: string) => landmarkApi.remove(id));
  const limits = history.data?.limits;

  useEffect(() => {
    if (!file) {
      return;
    }
    const made = URL.createObjectURL(file);
    setUrl(made);
    return () => {
      URL.revokeObjectURL(made);
      setUrl(undefined);
    };
  }, [file]);

  const choose = (chosen: File | undefined) => {
    if (chosen) {
      setFile(chosen);
      setError(undefined);
    }
  };

  const analyze = async () => {
    setError(undefined);
    setProgress(0);
    setBusy(true);
    try {
      const detail = await landmarkApi.analyze(file!, tripId, setProgress);
      client.setQueryData(landmarkKeys.detail(detail.recognition.id), detail);
      await client.invalidateQueries({queryKey: ['landmarks', 'history']});
      navigate(routes.LandmarkRecognitionScreen(detail.recognition.id));
    } catch (e) {
      const failure = landmarkError(e);
      setError(t(failure.key, failure.params));
      client.invalidateQueries({queryKey: ['landmarks', 'history']});
    } finally {
      setBusy(false);
    }
  };

  const picker = (labelKey: string, Icon: typeof IoImageOutline, camera: boolean) => (
    <label className="btn btn-outline cursor-pointer">
      <Icon size={18} aria-hidden />
      {t(labelKey)}
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        {...(camera && {capture: 'environment' as const})}
        className="sr-only"
        aria-label={t(labelKey)}
        disabled={busy}
        onChange={e => {
          choose(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
    </label>
  );

  return (
    <>
      <BackHeader title={t('landmarks.title')} onBack={() => navigate(tripId ? routes.DetailTripScreen(tripId) : routes.Home)} />
      <main className="mx-auto max-w-3xl space-y-4 p-4">
        <p className="text-sm text-slate-600">{t('landmarks.intro')}</p>
        <Disclaimer />
        <Link to={routes.LandmarkSaved} className="btn btn-outline">
          <IoBookmarkOutline size={18} aria-hidden />
          {t('landmarks.saved.title')}
        </Link>

        <section className="card space-y-4 p-4" aria-label={t('landmarks.upload.title')}>
          <h2 className="text-lg font-semibold text-slate-900">{t('landmarks.upload.title')}</h2>
          {limits && !limits.enabled && (
            <p role="alert" className="text-sm text-rose-700">
              {t('landmarks.errors.disabled')}
            </p>
          )}
          {error && (
            <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {picker('landmarks.upload.camera', IoCameraOutline, true)}
            {picker('landmarks.upload.choose', IoImageOutline, false)}
          </div>
          {limits && <p className="text-xs text-slate-500">{t('landmarks.upload.rules', {max: limits.maxImageMb, days: limits.retentionDays})}</p>}
          {/* the address comes from a chosen file: escaped before it reaches the page (CodeQL js/xss-through-dom) */}
          {url && <img src={encodeURI(url)} alt={t('landmarks.upload.preview')} className="max-h-80 w-full rounded-xl object-contain" />}
          {busy && (
            <div role="status" className="space-y-1">
              <div className="flex items-center gap-2 text-sm text-slate-700">
                <Spinner />
                {progress < 100 ? t('landmarks.upload.uploading', {percent: progress}) : t('landmarks.upload.recognising')}
              </div>
              <progress className="w-full" max={100} value={progress} aria-label={t('landmarks.upload.progress')} />
            </div>
          )}
          {file && (
            <button type="button" className="btn btn-primary w-full" disabled={busy || limits?.enabled === false} onClick={analyze}>
              {t(busy ? 'landmarks.upload.analyzing' : 'landmarks.upload.analyze')}
            </button>
          )}
        </section>

        <section className="space-y-2" aria-label={t('landmarks.history.title')}>
          <h2 className="text-lg font-semibold text-slate-900">{t('landmarks.history.title')}</h2>
          {!history.data ? (
            <LoadState error={history.error} retry={() => history.refetch()} />
          ) : history.data.recognitions.length === 0 ? (
            <p className="text-sm text-slate-500">{t('landmarks.history.empty')}</p>
          ) : (
            history.data.recognitions.map(item => {
              const date = formatDate(item.createdAt);
              // a doubtful first candidate is shown as "possibly"
              const label = item.top
                ? t(item.top.certain ? 'landmarks.history.likely' : 'landmarks.history.possibly', {name: item.top.landmarkName})
                : t(`landmarks.history.${item.status}`);
              return (
                <div key={item.id} className="card flex items-center gap-2 p-3">
                  <Link to={routes.LandmarkRecognitionScreen(item.id)} className="min-w-0 flex-1">
                    <span className="block font-semibold text-slate-900">{label}</span>
                    <span className="block text-xs text-slate-500">{date}</span>
                  </Link>
                  <button
                    type="button"
                    aria-label={t('landmarks.history.delete', {date})}
                    onClick={() => setDeleting(item.id)}
                    className="grid size-10 place-items-center rounded-full text-rose-600 hover:bg-rose-50">
                    <IoTrashOutline size={18} />
                  </button>
                </div>
              );
            })
          )}
          {history.data && history.data.pages > 1 && (
            <div className="flex items-center justify-between">
              <button type="button" className="btn btn-outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                {t('landmarks.history.newer')}
              </button>
              <span className="text-sm text-slate-500">
                {page} / {history.data.pages}
              </span>
              <button type="button" className="btn btn-outline" disabled={page >= history.data.pages} onClick={() => setPage(page + 1)}>
                {t('landmarks.history.older')}
              </button>
            </div>
          )}
        </section>
      </main>
      <ConfirmModal
        visible={!!deleting}
        danger
        title={t('landmarks.history.deleteTitle')}
        confirmText={t('landmarks.history.deleteConfirm')}
        onCancel={() => setDeleting(undefined)}
        onConfirm={() => {
          remove.mutate(deleting!, {onError: e => setError(t(landmarkError(e).key))});
          setDeleting(undefined);
        }}>
        <p className="text-center text-sm text-slate-600">{t('landmarks.history.deleteText')}</p>
      </ConfirmModal>
    </>
  );
}
