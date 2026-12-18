import {FormEvent, useId, useMemo, useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {IoAirplane, IoChatbubbles, IoClose, IoLocationOutline, IoSearch} from 'react-icons/io5';
import {routes} from '@/app/routes';
import {removeVietnameseTones} from '@/lib/text';
import {useClickOutside} from '@/hooks/useClickOutside';
import {searchLink} from '@/features/search/links';
import {provices} from '@/features/trips/data/provinces';

const MAX_PROVINCES = 4;
const normalize = (text: string) => removeVietnameseTones(text).toLowerCase();

interface Row {
  id: string;
  label: string;
  hint: string;
  icon: typeof IoSearch;
  run: () => void;
}

// "Where do you want to go?": typing lists the matching provinces (open the destination, its
// reviews and rating) and two ways to go on with whatever was typed: plan a trip there, or read
// what the community posted about it. Enter plans a trip.
export default function HomeSearch() {
  const {t} = useTranslation();
  const navigate = useNavigate();
  const listId = useId();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const ref = useClickOutside(() => setOpen(false));
  const text = query.trim();

  const rows = useMemo<Row[]>(() => {
    if (!text) return [];
    const key = normalize(text);
    const provinces = provices
      .filter(name => normalize(name).includes(key))
      .slice(0, MAX_PROVINCES)
      .map<Row>(name => ({
        id: `province-${name}`,
        label: name,
        hint: t('home.searchDestination'),
        icon: IoLocationOutline,
        run: () => navigate(routes.Destination(name)),
      }));
    return [
      ...provinces,
      {
        id: 'plan',
        label: t('home.searchPlan', {place: text}),
        hint: t('home.searchPlanHint'),
        icon: IoAirplane,
        run: () => navigate(routes.TripPlanChoose, {state: {location: text}}),
      },
      {
        id: 'global',
        label: t('home.searchGlobal', {place: text}),
        hint: t('home.searchGlobalHint'),
        icon: IoSearch,
        run: () => navigate(searchLink(text)),
      },
      {
        id: 'posts',
        label: t('home.searchPosts', {place: text}),
        hint: t('home.searchPostsHint'),
        icon: IoChatbubbles,
        run: () => navigate(`${routes.Explore}?q=${encodeURIComponent(text)}`),
      },
    ];
  }, [text, navigate, t]);

  const showList = open && rows.length > 0;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (active >= 0 && rows[active]) {
      rows[active].run();
      return;
    }
    // Enter without choosing a row plans a trip to what was typed
    navigate(routes.TripPlanChoose, {state: {location: text}});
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
    <div ref={ref} className="relative -mt-3">
      <form role="search" onSubmit={submit} className="relative">
        <IoSearch
          size={20}
          className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-slate-400"
        />
        <input
          type="search"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
          autoComplete="off"
          value={query}
          onChange={e => {
            setQuery(e.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder={t('home.search')}
          aria-label={t('home.search')}
          className="h-13 w-full rounded-2xl bg-white pr-12 pl-12 text-[15px] shadow-soft ring-1 ring-slate-100 transition outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-brand-400 [&::-webkit-search-cancel-button]:appearance-none"
        />
        {query && (
          <button
            type="button"
            aria-label={t('home.searchClear')}
            onClick={() => {
              setQuery('');
              setActive(-1);
            }}
            className="absolute top-1/2 right-2.5 grid size-8 -translate-y-1/2 place-items-center rounded-full text-slate-500 hover:bg-slate-100">
            <IoClose size={18} />
          </button>
        )}
      </form>

      {showList && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-2 w-full animate-fade-in overflow-hidden rounded-2xl bg-white p-1 shadow-xl ring-1 ring-slate-100">
          {rows.map((row, index) => (
            <li
              key={row.id}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              onMouseEnter={() => setActive(index)}
              onMouseDown={event => event.preventDefault()}
              onClick={row.run}
              className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 ${
                index === active ? 'bg-brand-50' : ''
              }`}>
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-brand-600">
                <row.icon size={18} />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-slate-900">{row.label}</span>
                <span className="block truncate text-xs text-slate-500">{row.hint}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
