import {useEffect, useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {Link, useNavigate} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {IoArrowBack, IoClose, IoSearch, IoTimeOutline} from 'react-icons/io5';
import {routes} from '@/app/routes';
import Spinner from '@/components/ui/Spinner';
import {connectionErrorKey} from '@/lib/apiClient';
import {storage} from '@/lib/storage';
import {communityApi} from '../api/communityApi';
import PersonList from '../components/PersonList';
import Pager from '../components/Pager';

// the backend refuses a shorter or a longer keyword
export const MIN_PEOPLE_SEARCH = 2;
const MAX_PEOPLE_SEARCH = 100;
// wait for the user to stop typing before asking the server
const SEARCH_DELAY_MS = 350;
// keywords remembered on this device (like the recent searches of Facebook)
export const RECENT_PEOPLE_KEY = 'recentPeopleSearches';
const MAX_RECENT = 8;

const readRecent = (): string[] => {
  try {
    const list = JSON.parse(storage.getItem(RECENT_PEOPLE_KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((item): item is string => typeof item === 'string').slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
};

// Find other people by name, Facebook style: a back arrow and a grey search pill on top, filter
// chips under it, recent searches while the box is empty, then a card of people (big avatar, name,
// points and followers, and the Follow button on the right).
export default function PeopleSearchPage() {
  const {t} = useTranslation();
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [recent, setRecent] = useState<string[]>(readRecent);

  // typing searches by itself after a short pause; a new keyword starts on page 1
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQ(text.replace(/\s+/g, ' ').trim());
      setPage(1);
    }, SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [text]);

  const searching = q.length >= MIN_PEOPLE_SEARCH;
  const key = ['people-search', q, page];
  const query = useQuery({
    queryKey: key,
    queryFn: () => communityApi.searchPeople(q, page),
    enabled: searching,
    retry: false,
  });
  const result = query.data;

  // a search the user chose to run (Enter, or a person opened from the results) is remembered
  const remember = (keyword: string) => {
    const next = keyword.replace(/\s+/g, ' ').trim();
    if (next.length < MIN_PEOPLE_SEARCH) return;
    const list = [next, ...recent.filter(item => item.toLowerCase() !== next.toLowerCase())].slice(0, MAX_RECENT);
    setRecent(list);
    storage.setItem(RECENT_PEOPLE_KEY, JSON.stringify(list));
  };
  const forget = (keyword?: string) => {
    const list = keyword === undefined ? [] : recent.filter(item => item !== keyword);
    setRecent(list);
    storage.setItem(RECENT_PEOPLE_KEY, JSON.stringify(list));
  };

  return (
    <div className="min-h-dvh bg-slate-100 shadow-[0_0_0_100vmax_rgb(241_245_249)] [clip-path:inset(0_-100vmax)]">
      <div className="mx-auto w-full max-w-[680px] space-y-3 px-3 py-4 sm:px-4">
        <h1 className="sr-only">{t('community.people.title')}</h1>

        <form
          role="search"
          className="flex items-center gap-2"
          onSubmit={event => {
            event.preventDefault();
            remember(text);
          }}>
          <button
            type="button"
            aria-label={t('common.back')}
            onClick={() => navigate(-1)}
            className="grid size-10 shrink-0 place-items-center rounded-full text-slate-700 transition hover:bg-slate-200">
            <IoArrowBack size={22} />
          </button>
          <div className="relative flex-1">
            <IoSearch
              size={18}
              className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-500"
              aria-hidden
            />
            <input
              type="search"
              autoFocus
              value={text}
              maxLength={MAX_PEOPLE_SEARCH}
              aria-label={t('community.people.searchLabel')}
              placeholder={t('community.people.searchPlaceholder')}
              onChange={event => setText(event.target.value)}
              className="w-full rounded-full border-0 bg-slate-200/80 py-2.5 pr-11 pl-10 text-[15px] outline-none transition focus:bg-white focus:ring-2 focus:ring-brand-300 [&::-webkit-search-cancel-button]:appearance-none"
            />
            {text !== '' && (
              <button
                type="button"
                aria-label={t('community.people.clear')}
                onClick={() => setText('')}
                className="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-slate-500 hover:bg-slate-300/60">
                <IoClose size={18} />
              </button>
            )}
          </div>
        </form>

        {/* filters, like the chips under the Facebook search box */}
        <nav aria-label={t('community.people.filters')} className="flex gap-2 overflow-x-auto px-1 pb-1">
          <span
            aria-current="page"
            className="shrink-0 rounded-full bg-brand-100 px-4 py-1.5 text-sm font-semibold text-brand-700">
            {t('community.people.filterPeople')}
          </span>
          <Link
            to={q ? `${routes.Explore}?q=${encodeURIComponent(q)}` : routes.Explore}
            className="shrink-0 rounded-full bg-slate-200/80 px-4 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-300/70">
            {t('community.people.filterPosts')}
          </Link>
        </nav>

        {!searching && recent.length > 0 && (
          <section aria-label={t('community.people.recent')} className="card overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3">
              <h2 className="text-base font-bold text-slate-900">{t('community.people.recent')}</h2>
              <button
                type="button"
                onClick={() => forget()}
                className="text-sm font-medium text-brand-600 hover:underline">
                {t('community.people.recentClear')}
              </button>
            </div>
            <ul>
              {recent.map(keyword => (
                <li key={keyword} className="flex items-center hover:bg-slate-50">
                  <button
                    type="button"
                    onClick={() => setText(keyword)}
                    className="flex min-w-0 flex-1 items-center gap-3 px-4 py-2.5 text-left">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-slate-200 text-slate-600">
                      <IoTimeOutline size={18} />
                    </span>
                    <span className="truncate text-[15px] text-slate-800">{keyword}</span>
                  </button>
                  <button
                    type="button"
                    aria-label={t('community.people.recentRemove', {keyword})}
                    onClick={() => forget(keyword)}
                    className="mr-2 grid size-8 place-items-center rounded-full text-slate-500 hover:bg-slate-200">
                    <IoClose size={18} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {!searching && recent.length === 0 && (
          <p className="py-6 text-center text-sm text-slate-500">{t('community.people.hint')}</p>
        )}

        {searching && query.isLoading && (<div className="grid min-h-[40dvh] place-items-center"><Spinner /></div>)}
        {searching && query.isError && (
          <div className="card p-5 text-center text-slate-600">
            <p>{t(connectionErrorKey(query.error) ?? 'community.people.failed')}</p>
            <button type="button" className="btn btn-outline mt-3" onClick={() => query.refetch()}>
              {t('common.retry')}
            </button>
          </div>
        )}
        {searching && result && result.items.length === 0 && (
          <p className="py-6 text-center text-sm text-slate-500">{t('community.people.empty', {q})}</p>
        )}
        {searching && result && result.items.length > 0 && (
          <>
            <div className="card overflow-hidden">
              <p className="px-4 pt-3 pb-1 text-lg font-bold text-slate-900">{t('community.people.filterPeople')}</p>
              <p className="px-4 pb-2 text-[13px] text-slate-500">{t('community.people.count', {count: result.total})}</p>
              <div onClickCapture={() => remember(q)}>
                <PersonList people={result.items} queryKey={key} />
              </div>
            </div>
            <Pager result={result} onPage={setPage} />
          </>
        )}
      </div>
    </div>
  );
}
