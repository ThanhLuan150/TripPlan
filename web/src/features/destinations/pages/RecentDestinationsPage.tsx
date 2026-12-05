import {useState} from 'react';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {Link} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {IoClose, IoLocationSharp, IoTimeOutline, IoTrashOutline} from 'react-icons/io5';
import {routes} from '@/app/routes';
import ConfirmModal from '@/components/ui/ConfirmModal';
import Spinner from '@/components/ui/Spinner';
import Toast from '@/components/ui/Toast';
import {connectionErrorKey} from '@/lib/apiClient';
import {formatDate} from '@/lib/date';
import {RECENT_KEY, recentApi, type RecentDestination} from '../recent';

// The destinations the signed-in user opened lately, newest visit first. Private: the server only
// answers with the caller's own list. Each entry can be removed, or the whole history cleared.
export default function RecentDestinationsPage() {
  const {t} = useTranslation();
  const queryClient = useQueryClient();
  const [clearing, setClearing] = useState(false);
  const {data, isLoading, error, refetch} = useQuery({queryKey: RECENT_KEY, queryFn: recentApi.list});

  const refresh = () => queryClient.invalidateQueries({queryKey: RECENT_KEY});
  const fail = (failure: unknown) =>
    Toast.show({type: 'error', text1: t('common.failed'), text2: t(connectionErrorKey(failure) ?? 'recent.deleteFailed')});

  const remove = useMutation({
    mutationFn: (item: RecentDestination) => recentApi.remove(item.id),
    onSuccess: refresh,
    onError: failure => {
      fail(failure);
      refresh(); // it may be gone already
    },
  });
  const clear = useMutation({
    mutationFn: recentApi.clear,
    onSuccess: () => {
      setClearing(false);
      Toast.show({type: 'success', text1: t('recent.cleared')});
      refresh();
    },
    onError: failure => {
      setClearing(false);
      fail(failure);
    },
  });

  const items = data?.items ?? [];

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5 px-4 py-6 md:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900">
            <IoTimeOutline size={22} className="text-brand-600" />
            {t('recent.title')}
          </h1>
          <p className="mt-1 text-sm text-slate-500">{t('recent.subtitle')}</p>
        </div>
        {items.length > 0 && (
          <button type="button" className="btn btn-outline text-rose-600" disabled={clear.isPending} onClick={() => setClearing(true)}>
            <IoTrashOutline size={16} />
            {t('recent.clearAll')}
          </button>
        )}
      </div>

      {isLoading && (
        <div className="grid min-h-[60dvh] place-items-center">
          <Spinner size={32} />
        </div>
      )}

      {error && !data && (
        <div role="alert" className="card flex flex-col items-center gap-3 p-10 text-center">
          <p className="text-sm text-slate-600">{t(connectionErrorKey(error) ?? 'recent.error')}</p>
          <button type="button" className="btn btn-outline" onClick={() => refetch()}>
            {t('common.retry')}
          </button>
        </div>
      )}

      {data && items.length === 0 && (
        <div className="card flex flex-col items-center gap-3 p-10 text-center">
          <p className="text-sm text-slate-500">{t('recent.empty')}</p>
          <Link to={routes.Explore} className="btn btn-primary">
            {t('recent.goExplore')}
          </Link>
        </div>
      )}

      {items.length > 0 && (
        <ul className="space-y-2">
          {items.map(item => (
            <li key={item.id} className="card flex items-center gap-3 p-3">
              <Link to={routes.Destination(item.destination)} className="flex min-w-0 flex-1 items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
                  <IoLocationSharp size={20} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-slate-900">{item.destination}</span>
                  <span className="block text-xs text-slate-500">{t('recent.viewedAt', {date: formatDate(item.viewedAt)})}</span>
                </span>
              </Link>
              <button
                type="button"
                aria-label={t('recent.remove', {place: item.destination})}
                className="grid size-9 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                disabled={remove.isPending}
                onClick={() => remove.mutate(item)}>
                <IoClose size={18} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <ConfirmModal
        visible={clearing}
        danger
        title={t('recent.clearTitle')}
        confirmText={t('recent.clearAction')}
        onCancel={() => setClearing(false)}
        onConfirm={() => clear.mutate()}>
        <p className="text-center text-sm text-slate-600">{t('recent.clearText')}</p>
      </ConfirmModal>
    </div>
  );
}
