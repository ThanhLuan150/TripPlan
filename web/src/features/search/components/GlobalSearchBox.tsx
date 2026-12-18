import {FormEvent, useId, useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {useNavigate} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {IoClose, IoSearch, IoTimeOutline, IoTrendingUpOutline} from 'react-icons/io5';
import type {IconType} from 'react-icons';
import {useClickOutside} from '@/hooks/useClickOutside';
import {useDebouncedValue} from '@/hooks/useDebouncedValue';
import {SEARCH_HISTORY_KEY, searchHistoryApi} from '@/features/trips/api/searchHistoryApi';
import {MAX_SEARCH, MIN_SEARCH, searchApi} from '../api/searchApi';
import {searchLink, suggestionLink} from '../links';
import {TYPE_ICONS} from '../typeIcons';

// wait for the user to stop typing before asking the server
export const SUGGEST_DELAY_MS = 300;
const MAX_RECENT_SHOWN = 5;

interface Row {
  id: string;
  label: string;
  hint?: string;
  icon: IconType;
  run: () => void;
}

// The one search box of the app: typing suggests trips, posts, people and places (after a short pause);
// while the box is empty it offers the recent searches and the popular keywords. Enter (or the first
// row) opens the full results page.
export default function GlobalSearchBox({
  initial = '',
  autoFocus = false,
  alignRight = false,
  className = '',
}: {
  initial?: string;
  autoFocus?: boolean;
  // the list opens towards the left (a box near the right edge of the page)
  alignRight?: boolean;
  className?: string;
}) {
  const {t} = useTranslation();
  const navigate = useNavigate();
  const listId = useId();
  const [text, setText] = useState(initial);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const ref = useClickOutside(() => setOpen(false));
  const keyword = text.replace(/\s+/g, ' ').trim();
  const debounced = useDebouncedValue(keyword, SUGGEST_DELAY_MS);
  const typing = keyword.length >= MIN_SEARCH;

  const suggestions = useQuery({
    queryKey: ['search-suggest', debounced],
    queryFn: () => searchApi.suggest(debounced),
    enabled: open && debounced.length >= MIN_SEARCH,
    retry: false,
  });
  const history = useQuery({queryKey: SEARCH_HISTORY_KEY, queryFn: searchHistoryApi.list, enabled: open && !typing, retry: false});
  const popular = useQuery({queryKey: ['search-popular'], queryFn: searchApi.popular, enabled: open && !typing, retry: false, staleTime: 5 * 60_000});

  const go = (q: string) => {
    setOpen(false);
    setActive(-1);
    navigate(searchLink(q));
  };

  const rows: Row[] = typing
    ? [
        {id: 'all', label: t('search.box.searchFor', {q: keyword}), icon: IoSearch, run: () => go(keyword)},
        ...(debounced === keyword ? suggestions.data ?? [] : []).map<Row>(item => ({
          id: `${item.type}-${item.id}`,
          label: item.label,
          hint: [t(`search.types.${item.type}`), item.subtitle].filter(Boolean).join(' · '),
          icon: TYPE_ICONS[item.type],
          run: () => {
            setOpen(false);
            navigate(suggestionLink(item));
          },
        })),
      ]
    : [
        ...(history.data?.items ?? []).slice(0, MAX_RECENT_SHOWN).map<Row>(item => ({
          id: `recent-${item.id}`,
          label: item.keyword,
          hint: t('search.recent'),
          icon: IoTimeOutline,
          run: () => go(item.keyword),
        })),
        ...(popular.data ?? []).map<Row>(item => ({
          id: `popular-${item.keyword}`,
          label: item.keyword,
          hint: t('search.popular'),
          icon: IoTrendingUpOutline,
          run: () => go(item.keyword),
        })),
      ];
  const showList = open && rows.length > 0;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (active >= 0 && rows[active]) {
      rows[active].run();
    } else if (typing) {
      go(keyword);
    }
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowDown' && rows.length) {
      event.preventDefault();
      setOpen(true);
      setActive(i => (i + 1) % rows.length);
    } else if (event.key === 'ArrowUp' && rows.length) {
      event.preventDefault();
      setActive(i => (i <= 0 ? rows.length - 1 : i - 1));
    } else if (event.key === 'Escape') {
      setOpen(false);
      setActive(-1);
    }
  };

  return (
    <div ref={ref} className={`relative ${className}`}>
      <form role="search" onSubmit={submit} className="relative">
        <IoSearch size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400" aria-hidden />
        <input
          type="search"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
          autoComplete="off"
          autoFocus={autoFocus}
          value={text}
          maxLength={MAX_SEARCH}
          placeholder={t('search.box.placeholder')}
          aria-label={t('search.box.label')}
          onChange={event => {
            setText(event.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          className="h-10 w-full rounded-full bg-slate-100 pr-10 pl-10 text-sm transition outline-none placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-brand-400 [&::-webkit-search-cancel-button]:appearance-none"
        />
        {text !== '' && (
          <button
            type="button"
            aria-label={t('search.box.clear')}
            onClick={() => {
              setText('');
              setActive(-1);
            }}
            className="absolute top-1/2 right-1.5 grid size-7 -translate-y-1/2 place-items-center rounded-full text-slate-500 hover:bg-slate-200">
            <IoClose size={16} />
          </button>
        )}
      </form>

      {showList && (
        <ul
          id={listId}
          role="listbox"
          className={`absolute z-50 mt-2 w-full min-w-72 animate-fade-in overflow-hidden rounded-2xl bg-white p-1 shadow-xl ring-1 ring-slate-100 ${alignRight ? 'right-0' : ''}`}>
          {rows.map((row, index) => (
            <li
              key={row.id}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              onMouseEnter={() => setActive(index)}
              onMouseDown={event => event.preventDefault()}
              onClick={row.run}
              className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 ${index === active ? 'bg-brand-50' : ''}`}>
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-brand-600">
                <row.icon size={17} />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-slate-900">{row.label}</span>
                {row.hint && <span className="block truncate text-xs text-slate-500">{row.hint}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
