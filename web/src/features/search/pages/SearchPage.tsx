import {useEffect, useRef, useState} from 'react';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {Link, useNavigate, useSearchParams} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {IoArrowBack, IoClose, IoTimeOutline, IoTrendingUpOutline} from 'react-icons/io5';
import Spinner from '@/components/ui/Spinner';
import ConfirmModal from '@/components/ui/ConfirmModal';
import Toast from '@/components/ui/Toast';
import {connectionErrorKey} from '@/lib/apiClient';
import Pager from '@/features/community/components/Pager';
import {SEARCH_HISTORY_KEY, searchHistoryApi} from '@/features/trips/api/searchHistoryApi';
import GlobalSearchBox from '../components/GlobalSearchBox';
import ResultGroup from '../components/ResultGroup';
import {MIN_SEARCH, searchApi} from '../api/searchApi';
import {searchLink} from '../links';
import {SEARCH_GROUPS, SEARCH_TYPES, type SearchGroup, type SearchType} from '../types';

const clean = (value: string | null) => (value ?? '').replace(/\s+/g, ' ').trim();

// Search results: ?q=keyword&type=all|trips|posts|users|places&page=n. "All" shows the first few of every
// group with a "see all" link; one type is paginated. Without a keyword the page offers the search
// history (remove one / clear all) and the popular keywords.
export default function SearchPage() {
  const {t} = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const q = clean(params.get('q'));
  const rawType = params.get('type');
  const type: SearchType = SEARCH_TYPES.includes(rawType as SearchType) ? (rawType as SearchType) : 'all';
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);
  const searching = q.length >= MIN_SEARCH;
  const [clearing, setClearing] = useState(false);

  const results = useQuery({
    queryKey: ['search', q, type, page],
    queryFn: () => searchApi.search(q, type, page),
    enabled: searching,
    retry: false,
  });

  // a search that was answered is remembered in the history (once per keyword shown)
  const remembered = useRef('');
  useEffect(() => {
    if (results.isSuccess && remembered.current !== q) {
      remembered.current = q;
      searchHistoryApi.record(q).then(
        () => queryClient.invalidateQueries({queryKey: SEARCH_HISTORY_KEY}),
        () => undefined,
      );
    }
  }, [results.isSuccess, q, queryClient]);

  const history = useQuery({queryKey: SEARCH_HISTORY_KEY, queryFn: searchHistoryApi.list, enabled: !searching, retry: false});
  const popular = useQuery({queryKey: ['search-popular'], queryFn: searchApi.popular, enabled: !searching, retry: false, staleTime: 5 * 60_000});
  const refreshHistory = () => queryClient.invalidateQueries({queryKey: SEARCH_HISTORY_KEY});
  const removeOne = useMutation({
    mutationFn: (id: string) => searchHistoryApi.remove(id),
    onSettled: refreshHistory,
  });
  const clearAll = useMutation({
    mutationFn: searchHistoryApi.clear,
    onSuccess: () => {
      Toast.show({type: 'success', text1: t('search.history.cleared')});
      refreshHistory();
    },
    onError: failure => Toast.show({type: 'error', text1: t('common.failed'), text2: t(connectionErrorKey(failure) ?? 'search.history.failed')}),
    onSettled: () => setClearing(false),
  });

  const setType = (next: SearchType) => setParams(next === 'all' ? {q} : {q, type: next});
  const setPage = (next: number) => setParams({q, type, page: String(next)});

  const popularItems = popular.data ?? [];
  const historyItems = history.data?.items ?? [];
  const data = results.data;
  const counts = data?.counts ?? {};
  const visible: SearchGroup[] = type === 'all' ? SEARCH_GROUPS : [type];
  const nothing = data !== undefined && visible.every(group => (data.groups[group]?.total ?? 0) === 0);
  const single = type !== 'all' ? data?.groups[type] : undefined;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 px-3 py-4 sm:px-4">
      <h1 className="sr-only">{t('search.title')}</h1>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={t('common.back')}
          onClick={() => navigate(-1)}
          className="grid size-10 shrink-0 place-items-center rounded-full text-slate-700 transition hover:bg-slate-200">
          <IoArrowBack size={22} />
        </button>
        <GlobalSearchBox key={q} initial={q} autoFocus={!searching} className="flex-1" />
      </div>

      {searching && (
        <nav aria-label={t('search.filters')} className="flex gap-2 overflow-x-auto pb-1">
          {SEARCH_TYPES.map(item => (
            <button
              key={item}
              type="button"
              aria-pressed={type === item}
              onClick={() => setType(item)}
              className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                type === item ? 'bg-brand-100 text-brand-700' : 'bg-slate-200/80 text-slate-700 hover:bg-slate-300/70'
              }`}>
              {t(`search.types.${item}`)}
              {item !== 'all' && counts[item] !== undefined && <span className="ml-1.5 text-xs opacity-70">{counts[item]}</span>}
            </button>
          ))}
        </nav>
      )}

      {!searching && (
        <div className="space-y-5">
          <p className="py-2 text-center text-sm text-slate-500">{t('search.hint', {min: MIN_SEARCH})}</p>
          {historyItems.length > 0 && (
            <section aria-label={t('search.history.title')} className="card overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3">
                <h2 className="text-base font-bold text-slate-900">{t('search.history.title')}</h2>
                <button type="button" onClick={() => setClearing(true)} className="text-sm font-medium text-rose-600 hover:underline">
                  {t('search.history.clearAll')}
                </button>
              </div>
              <ul>
                {historyItems.map(item => (
                  <li key={item.id} className="flex items-center hover:bg-slate-50">
                    <Link to={searchLink(item.keyword)} className="flex min-w-0 flex-1 items-center gap-3 px-4 py-2.5">
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-slate-200 text-slate-600">
                        <IoTimeOutline size={18} />
                      </span>
                      <span className="truncate text-[15px] text-slate-800">{item.keyword}</span>
                    </Link>
                    <button
                      type="button"
                      aria-label={t('search.history.remove', {keyword: item.keyword})}
                      onClick={() => removeOne.mutate(item.id)}
                      className="mr-2 grid size-8 place-items-center rounded-full text-slate-500 hover:bg-slate-200">
                      <IoClose size={18} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {popularItems.length > 0 && (
            <section aria-label={t('search.popular')}>
              <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-700">
                <IoTrendingUpOutline size={16} className="text-brand-600" aria-hidden />
                {t('search.popular')}
              </h2>
              <ul className="flex flex-wrap gap-2">
                {popularItems.map(item => (
                  <li key={item.keyword}>
                    <Link to={searchLink(item.keyword)} className="block rounded-full border border-slate-200 bg-white px-3 py-1 text-sm text-slate-700 hover:text-brand-700">
                      {item.keyword}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {searching && results.isLoading && (
        <div className="grid min-h-[40dvh] place-items-center">
          <Spinner />
        </div>
      )}
      {searching && results.isError && (
        <div className="card p-5 text-center text-slate-600">
          <p>{t(connectionErrorKey(results.error) ?? 'search.failed')}</p>
          <button type="button" className="btn btn-outline mt-3" onClick={() => results.refetch()}>
            {t('common.retry')}
          </button>
        </div>
      )}
      {searching && nothing && (
        <div className="py-10 text-center">
          <p className="font-semibold text-slate-800">{t('search.empty', {q})}</p>
          <p className="mt-1 text-sm text-slate-500">{t('search.emptyHint')}</p>
        </div>
      )}
      {searching && data && !nothing && (
        <div className="space-y-4">
          {visible.map(group => (
            <ResultGroup
              key={group}
              group={group}
              result={data.groups[group]}
              onSeeAll={type === 'all' ? () => setType(group) : undefined}
            />
          ))}
          {single && single.total > 0 && <Pager result={{page: data.page, limit: data.limit, total: single.total}} onPage={setPage} />}
        </div>
      )}

      <ConfirmModal
        visible={clearing}
        danger
        title={t('search.history.clearTitle')}
        confirmText={t('search.history.clearAction')}
        onCancel={() => setClearing(false)}
        onConfirm={() => clearAll.mutate()}>
        <p className="text-center text-sm text-slate-600">{t('search.history.clearText')}</p>
      </ConfirmModal>
    </div>
  );
}
