import {useEffect, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {Link, useNavigate, useSearchParams} from 'react-router-dom';
import {useQueryClient} from '@tanstack/react-query';
import {IoBookmarkOutline, IoCameraOutline, IoImageOutline, IoOptionsOutline, IoTrashOutline} from 'react-icons/io5';
import {routes} from '@/app/routes';
import BackHeader from '@/components/layout/BackHeader';
import ConfirmModal from '@/components/ui/ConfirmModal';
import Spinner from '@/components/ui/Spinner';
import {formatDate} from '@/lib/date';
import {foodApi} from '../api/foodApi';
import MenuCropper from '../components/MenuCropper';
import {Disclaimer} from '../components/Parts';
import {cropImage, NO_CROP} from '../crop';
import {foodError} from '../errors';
import {foodKeys, useAnalyses, useFoodChange} from '../hooks';
import type {Crop} from '../types';

// AI-010: photograph or upload a menu, cut it to the dishes, and see the earlier analyses.
export default function FoodPage() {
  const {t} = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const [params] = useSearchParams();
  const tripId = params.get('trip') ?? undefined;
  const [page, setPage] = useState(1);
  const list = useAnalyses(page);
  const [file, setFile] = useState<File>();
  const [url, setUrl] = useState<string>();
  const [crop, setCrop] = useState<Crop>(NO_CROP);
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [deleting, setDeleting] = useState<string>();
  const remove = useFoodChange((id: string) => foodApi.remove(id));
  const limits = list.data?.limits;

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
      setCrop(NO_CROP);
      setError(undefined);
    }
  };

  const analyze = async () => {
    setError(undefined);
    setProgress(0);
    setBusy(true);
    try {
      const detail = await foodApi.analyze(await cropImage(file!, crop), tripId, setProgress);
      client.setQueryData(foodKeys.detail(detail.analysis.id), detail);
      await client.invalidateQueries({queryKey: ['food', 'analyses']});
      navigate(routes.FoodAnalysisScreen(detail.analysis.id));
    } catch (e) {
      const failure = foodError(e);
      setError(t(failure.key, failure.params));
      client.invalidateQueries({queryKey: ['food', 'analyses']});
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
      <BackHeader title={t('food.title')} onBack={() => navigate(tripId ? routes.DetailTripScreen(tripId) : routes.Home)} />
      <main className="mx-auto max-w-3xl space-y-4 p-4">
        <p className="text-sm text-slate-600">{t('food.intro')}</p>
        <Disclaimer />
        <nav className="flex flex-wrap gap-2" aria-label={t('food.title')}>
          <Link to={routes.FoodSaved} className="btn btn-outline">
            <IoBookmarkOutline size={18} aria-hidden />
            {t('food.saved.title')}
          </Link>
          <Link to={routes.FoodPreferences} className="btn btn-outline">
            <IoOptionsOutline size={18} aria-hidden />
            {t('food.preferences.title')}
          </Link>
        </nav>

        <section className="card space-y-4 p-4" aria-label={t('food.upload.title')}>
          <h2 className="text-lg font-semibold text-slate-900">{t('food.upload.title')}</h2>
          {limits && !limits.enabled && (
            <p role="alert" className="text-sm text-rose-700">
              {t('food.errors.disabled')}
            </p>
          )}
          {error && (
            <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {picker('food.upload.camera', IoCameraOutline, true)}
            {picker('food.upload.choose', IoImageOutline, false)}
          </div>
          {limits && <p className="text-xs text-slate-500">{t('food.upload.rules', {max: limits.maxImageMb, days: limits.retentionDays})}</p>}
          {url && <MenuCropper url={url} crop={crop} onChange={setCrop} />}
          {busy && (
            <div role="status" className="space-y-1">
              <div className="flex items-center gap-2 text-sm text-slate-700">
                <Spinner />
                {progress < 100 ? t('food.upload.uploading', {percent: progress}) : t('food.upload.reading')}
              </div>
              <progress className="w-full" max={100} value={progress} aria-label={t('food.upload.progress')} />
            </div>
          )}
          {file && (
            <button type="button" className="btn btn-primary w-full" disabled={busy || limits?.enabled === false} onClick={analyze}>
              {t(busy ? 'food.upload.analyzing' : 'food.upload.analyze')}
            </button>
          )}
        </section>

        <section className="space-y-2" aria-label={t('food.history.title')}>
          <h2 className="text-lg font-semibold text-slate-900">{t('food.history.title')}</h2>
          {list.isError ? (
            <div className="card space-y-3 p-4 text-center">
              <p role="alert" className="text-sm text-slate-600">
                {t(foodError(list.error).key)}
              </p>
              <button type="button" className="btn btn-outline" onClick={() => list.refetch()}>
                {t('food.retry')}
              </button>
            </div>
          ) : !list.data ? (
            <div className="grid place-items-center p-8">
              <Spinner />
            </div>
          ) : list.data.analyses.length === 0 ? (
            <p className="text-sm text-slate-500">{t('food.history.empty')}</p>
          ) : (
            list.data.analyses.map(item => {
              const date = formatDate(item.createdAt);
              const label =
                item.status === 'completed' ? t('food.history.dishes', {count: item.dishCount}) : t(`food.history.${item.status}`);
              return (
                <div key={item.id} className="card flex items-center gap-2 p-3">
                  <Link to={routes.FoodAnalysisScreen(item.id)} className="min-w-0 flex-1">
                    <span className="block font-semibold text-slate-900">{label}</span>
                    <span className="block text-xs text-slate-500">{date}</span>
                  </Link>
                  <button
                    type="button"
                    aria-label={t('food.history.delete', {date})}
                    onClick={() => setDeleting(item.id)}
                    className="grid size-10 place-items-center rounded-full text-rose-600 hover:bg-rose-50">
                    <IoTrashOutline size={18} />
                  </button>
                </div>
              );
            })
          )}
          {list.data && list.data.pages > 1 && (
            <div className="flex items-center justify-between">
              <button type="button" className="btn btn-outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                {t('food.history.newer')}
              </button>
              <span className="text-sm text-slate-500">
                {page} / {list.data.pages}
              </span>
              <button type="button" className="btn btn-outline" disabled={page >= list.data.pages} onClick={() => setPage(page + 1)}>
                {t('food.history.older')}
              </button>
            </div>
          )}
        </section>
      </main>
      <ConfirmModal
        visible={!!deleting}
        danger
        title={t('food.history.deleteTitle')}
        confirmText={t('food.history.deleteConfirm')}
        onCancel={() => setDeleting(undefined)}
        onConfirm={() => {
          remove.mutate(deleting!, {onError: e => setError(t(foodError(e).key))});
          setDeleting(undefined);
        }}>
        <p className="text-center text-sm text-slate-600">{t('food.history.deleteText')}</p>
      </ConfirmModal>
    </>
  );
}
