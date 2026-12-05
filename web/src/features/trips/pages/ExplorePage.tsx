import {useEffect, useState} from 'react';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {Link, useSearchParams} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {IoClose, IoCompassOutline, IoPeopleOutline, IoSearch} from 'react-icons/io5';
import {routes} from '@/app/routes';
import Spinner from '@/components/ui/Spinner';
import {connectionErrorKey} from '@/lib/apiClient';
import {SEARCH_HISTORY_KEY, searchHistoryApi} from '../api/searchHistoryApi';
import {tripsApi} from '../api/tripsApi';
import PostCard from '../components/PostCard';
import SearchHistoryList from '../components/SearchHistoryList';

// the backend rejects a longer keyword
export const MAX_SEARCH_LENGTH = 100;
// wait for the user to stop typing before asking the server
const SEARCH_DELAY_MS = 350;
// the server keeps only keywords with a letter or a digit
const isRecordable = (keyword: string) => /[\p{L}\p{N}]/u.test(keyword);

// Trips other people made public: browse them, search them, open one, keep a private copy.
// Only the plan is listed (no owner, progress or photos). The keyword lives in the address
// (?q=), so a search can be shared and the Back button works.
export default function ExplorePage() {
  const {t} = useTranslation();
  const [params, setParams] = useSearchParams();
  // the keyword being searched (from the address) and the text in the box
  const q = (params.get('q') ?? '').trim().slice(0, MAX_SEARCH_LENGTH);
  const [text, setText] = useState(q);
  const [page, setPage] = useState(1);
  const queryClient = useQueryClient();

  // a search the user chose to run (Enter, or a keyword picked from the history) goes into their
  // history; it is a bonus, so a failure is ignored
  const remember = (keyword: string) => {
    const next = keyword.trim();
    if (next && isRecordable(next)) {
      searchHistoryApi
        .record(next)
        .then(() => queryClient.invalidateQueries({queryKey: SEARCH_HISTORY_KEY}))
        .catch(() => undefined);
    }
  };

  const applyKeyword = (keyword: string) => {
    const next = keyword.trim();
    if (next !== q) {
      setPage(1);
      setParams(next ? {q: next} : {}, {replace: true});
    }
  };

  // typing searches by itself after a short pause
  useEffect(() => {
    if (text.trim() === q) {
      return;
    }
    const timer = window.setTimeout(() => applyKeyword(text), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, q]);

  // Back / Forward (or a link with ?q=) changes the keyword: the box follows
  useEffect(() => {
    setText(current => (current.trim() === q ? current : q));
  }, [q]);

  const {data, isLoading, error, refetch} = useQuery({
    queryKey: ['publicTrips', page, q],
    queryFn: () => tripsApi.listPublic(page, q),
    placeholderData: previous => previous,
  });

  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  const searching = q !== '';

  const clear = () => {
    setText('');
    applyKeyword('');
  };

  return (
    <div className="min-h-dvh bg-slate-100 shadow-[0_0_0_100vmax_rgb(241_245_249)] [clip-path:inset(0_-100vmax)]">
      <div className="mx-auto w-full max-w-[680px] space-y-4 px-3 py-5 sm:px-4">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900">
            <IoCompassOutline size={22} className="text-brand-600" />
            {t('trips.explore.title')}
          </h1>
          <p className="mt-1 text-sm text-slate-500">{t('trips.explore.subtitle')}</p>
          <Link
            to={routes.People}
            className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:text-brand-700">
            <IoPeopleOutline size={17} />
            {t('community.people.link')}
          </Link>
        </div>

        <form
          role="search"
          className="relative"
          onSubmit={event => {
            event.preventDefault();
            applyKeyword(text);
            remember(text);
          }}
        >
          <IoSearch
            size={18}
            className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400"
            aria-hidden
          />
          <input
            type="search"
            value={text}
            maxLength={MAX_SEARCH_LENGTH}
            aria-label={t('trips.explore.searchLabel')}
            placeholder={t('trips.explore.searchPlaceholder')}
            onChange={event => setText(event.target.value)}
            className="w-full rounded-full border-0 bg-white py-2.5 pr-11 pl-10 text-[15px] shadow-[0_1px_2px_rgba(0,0,0,0.2)] outline-none focus:ring-2 focus:ring-brand-300 [&::-webkit-search-cancel-button]:appearance-none"
          />
          {text !== '' && (
            <button
              type="button"
              aria-label={t('trips.explore.clearSearch')}
              onClick={clear}
              className="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-slate-500 hover:bg-slate-100"
            >
              <IoClose size={18} />
            </button>
          )}
        </form>

        {!searching && (
          <SearchHistoryList
            onPick={keyword => {
              setText(keyword);
              applyKeyword(keyword);
              remember(keyword);
            }}
          />
        )}

        {searching && data && data.items.length > 0 && (
          <p className="text-sm text-slate-600" role="status">
            {t('trips.explore.results', {q, count: data.total})}
          </p>
        )}

        {isLoading && (
          <div className="grid min-h-[60dvh] place-items-center">
            <Spinner size={32} />
          </div>
        )}

        {error && !data && (
          <div role="alert" className="card flex flex-col items-center gap-3 p-10 text-center">
            <p className="text-sm text-slate-600">
              {t(connectionErrorKey(error) ?? (searching ? 'trips.explore.searchFailed' : 'trips.explore.error'))}
            </p>
            <button type="button" className="btn btn-outline" onClick={() => refetch()}>
              {t('common.retry')}
            </button>
          </div>
        )}

        {data && data.items.length === 0 && (
          <div className="card flex flex-col items-center gap-3 p-10 text-center">
            <p className="text-sm text-slate-500">
              {searching ? t('trips.explore.noResults', {q}) : t('trips.explore.empty')}
            </p>
            {searching && (
              <>
                <p className="text-xs text-slate-400">{t('trips.explore.noResultsHint')}</p>
                <button type="button" className="btn btn-outline" onClick={clear}>
                  {t('trips.explore.clearSearch')}
                </button>
              </>
            )}
          </div>
        )}

        {data && data.items.length > 0 && (
          <>
            <ul className="space-y-4">
              {data.items.map(item => (
                <li key={item._id}>
                  <PostCard item={item} />
                </li>
              ))}
            </ul>

            {pages > 1 && (
              <nav aria-label={t('trips.explore.pagination')} className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={page <= 1}
                  onClick={() => setPage(page - 1)}
                >
                  {t('trips.explore.prev')}
                </button>
                <span className="text-sm text-slate-600">{t('trips.explore.page', {page, pages})}</span>
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={page >= pages}
                  onClick={() => setPage(page + 1)}
                >
                  {t('trips.explore.next')}
                </button>
              </nav>
            )}
          </>
        )}
      </div>
    </div>
  );
}
