import {useState} from 'react';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {useTranslation} from 'react-i18next';
import {IoClose, IoTimeOutline} from 'react-icons/io5';
import ConfirmModal from '@/components/ui/ConfirmModal';
import Toast from '@/components/ui/Toast';
import {connectionErrorKey} from '@/lib/apiClient';
import {SEARCH_HISTORY_KEY, searchHistoryApi, type SearchHistoryEntry} from '../api/searchHistoryApi';

// The keywords the user searched lately (private, newest first). Pick one to search it again,
// remove one, or clear them all. Nothing shows while there is no history (or it cannot be loaded):
// the search works without it.
export default function SearchHistoryList({onPick}: {onPick: (keyword: string) => void}) {
  const {t} = useTranslation();
  const queryClient = useQueryClient();
  const [clearing, setClearing] = useState(false);
  const {data} = useQuery({queryKey: SEARCH_HISTORY_KEY, queryFn: searchHistoryApi.list, retry: false});

  const refresh = () => queryClient.invalidateQueries({queryKey: SEARCH_HISTORY_KEY});
  const fail = (failure: unknown) =>
    Toast.show({type: 'error', text1: t('common.failed'), text2: t(connectionErrorKey(failure) ?? 'trips.explore.history.deleteFailed')});

  const remove = useMutation({
    mutationFn: (item: SearchHistoryEntry) => searchHistoryApi.remove(item.id),
    onSuccess: refresh,
    onError: failure => {
      fail(failure);
      refresh(); // it may be gone already
    },
  });
  const clear = useMutation({
    mutationFn: searchHistoryApi.clear,
    onSuccess: () => {
      setClearing(false);
      Toast.show({type: 'success', text1: t('trips.explore.history.cleared')});
      refresh();
    },
    onError: failure => {
      setClearing(false);
      fail(failure);
    },
  });

  const items = data?.items ?? [];
  if (items.length === 0) {
    return null;
  }

  return (
    <section aria-label={t('trips.explore.history.title')} className="max-w-xl space-y-2">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-700">
          <IoTimeOutline size={16} className="text-brand-600" aria-hidden />
          {t('trips.explore.history.title')}
        </h2>
        <button
          type="button"
          className="text-xs font-medium text-rose-600 hover:underline disabled:opacity-50"
          disabled={clear.isPending}
          onClick={() => setClearing(true)}>
          {t('trips.explore.history.clearAll')}
        </button>
      </div>
      <ul className="flex flex-wrap gap-2">
        {items.map(item => (
          <li key={item.id} className="flex items-center rounded-full border border-slate-200 bg-white text-sm">
            <button
              type="button"
              className="max-w-[16rem] truncate rounded-l-full py-1 pr-1 pl-3 text-slate-700 hover:text-brand-700"
              aria-label={t('trips.explore.history.use', {keyword: item.keyword})}
              onClick={() => onPick(item.keyword)}>
              {item.keyword}
            </button>
            <button
              type="button"
              className="grid size-7 place-items-center rounded-r-full text-slate-400 hover:text-rose-600"
              aria-label={t('trips.explore.history.remove', {keyword: item.keyword})}
              disabled={remove.isPending}
              onClick={() => remove.mutate(item)}>
              <IoClose size={14} />
            </button>
          </li>
        ))}
      </ul>

      <ConfirmModal
        visible={clearing}
        danger
        title={t('trips.explore.history.clearTitle')}
        confirmText={t('trips.explore.history.clearAction')}
        onCancel={() => setClearing(false)}
        onConfirm={() => clear.mutate()}>
        <p className="text-center text-sm text-slate-600">{t('trips.explore.history.clearText')}</p>
      </ConfirmModal>
    </section>
  );
}
