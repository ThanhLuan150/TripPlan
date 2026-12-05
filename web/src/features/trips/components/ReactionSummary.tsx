import {useEffect, useRef, useState} from 'react';
import {useInfiniteQuery, useQuery} from '@tanstack/react-query';
import {Link} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {IoClose} from 'react-icons/io5';
import {routes} from '@/app/routes';
import Spinner from '@/components/ui/Spinner';
import {tripsApi} from '../api/tripsApi';
import {REACTIONS, REACTION_EMOJI, topReactions} from '../reactions';
import type {ReactionCounts, ReactionType} from '../reactions';
import type {ReactionPerson} from '../types';

const OPEN_DELAY_MS = 300;
const CLOSE_DELAY_MS = 200;
// people named in the hover list; the others are counted ("and 12 others")
const PREVIEW = 10;

function Avatar({person}: {person: ReactionPerson}) {
  const name = person.author?.fullname ?? '';
  return person.author?.image ? (
    <img src={person.author.image} alt="" className="size-10 shrink-0 rounded-full object-cover" />
  ) : (
    <span
      aria-hidden
      className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-100 font-semibold text-brand-700"
    >
      {name.charAt(0).toUpperCase() || 'A'}
    </span>
  );
}

// Everybody who reacted, with tabs per reaction, like the list Facebook opens from the number of reactions.
function ReactionsDialog({
  tripId,
  counts,
  initialTab = 'all',
  onClose,
}: {
  tripId: string;
  counts: ReactionCounts;
  initialTab?: ReactionType | 'all';
  onClose: () => void;
}) {
  const {t} = useTranslation();
  const [tab, setTab] = useState<ReactionType | 'all'>(initialTab);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const list = useInfiniteQuery({
    queryKey: ['postReactions', tripId, tab, 'dialog'],
    initialPageParam: 1,
    queryFn: ({pageParam}) =>
      tripsApi.listReactions(tripId, {
        type: tab === 'all' ? undefined : tab,
        page: pageParam,
      }),
    getNextPageParam: last => (last.page * last.limit < last.total ? last.page + 1 : undefined),
  });
  const people = list.data?.pages.flatMap(page => page.items) ?? [];
  const tabs = REACTIONS.filter(type => (counts[type] ?? 0) > 0);

  return (
    <div
      className="fixed inset-0 z-[900] grid place-items-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t('trips.reactions.listTitle')}
    >
      <div className="absolute inset-0 animate-fade-in bg-slate-900/40" onClick={onClose} />
      <div className="relative flex max-h-[80vh] w-full max-w-md animate-pop-in flex-col rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <div role="tablist" aria-label={t('trips.reactions.title')} className="flex flex-wrap gap-1">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'all'}
              onClick={() => setTab('all')}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${tab === 'all' ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100'}`}
            >
              {t('trips.reactions.all')}
            </button>
            {tabs.map(type => (
              <button
                key={type}
                type="button"
                role="tab"
                aria-selected={tab === type}
                aria-label={t(`trips.reactions.${type}`)}
                onClick={() => setTab(type)}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${tab === type ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100'}`}
              >
                <span aria-hidden>{REACTION_EMOJI[type]}</span> {counts[type]}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-label={t('common.close')}
            onClick={onClose}
            className="grid size-9 place-items-center rounded-full text-slate-500 hover:bg-slate-100"
          >
            <IoClose size={20} />
          </button>
        </div>

        <div className="overflow-y-auto px-2 py-2">
          {list.isLoading && (
            <div className="grid place-items-center py-8">
              <Spinner size={24} />
            </div>
          )}
          {list.isError && (
            <p role="alert" className="py-6 text-center text-sm text-slate-500">
              {t('trips.reactions.listFailed')}{' '}
              <button
                type="button"
                className="font-semibold text-brand-700 hover:underline"
                onClick={() => list.refetch()}
              >
                {t('common.retry')}
              </button>
            </p>
          )}
          {list.data && people.length === 0 && (
            <p className="py-6 text-center text-sm text-slate-400">{t('trips.reactions.empty')}</p>
          )}
          <ul>
            {people.map((person, index) => {
              const name = person.author?.fullname ?? t('trips.postCard.anonymous');
              const row = (
                <>
                  <span className="relative">
                    <Avatar person={person} />
                    <span
                      aria-hidden
                      className="absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full bg-white text-xs leading-none ring-2 ring-white"
                    >
                      {REACTION_EMOJI[person.type]}
                    </span>
                  </span>
                  <span className="min-w-0 truncate font-semibold text-slate-900">{name}</span>
                </>
              );
              return (
                <li key={index}>
                  {person.author ? (
                    <Link
                      to={routes.UserProfile(person.author.id)}
                      className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-slate-100"
                    >
                      {row}
                    </Link>
                  ) : (
                    <div className="flex items-center gap-3 px-2 py-2">{row}</div>
                  )}
                </li>
              );
            })}
          </ul>
          {list.hasNextPage && (
            <button
              type="button"
              disabled={list.isFetchingNextPage}
              onClick={() => list.fetchNextPage()}
              className="mx-2 my-2 text-sm font-semibold text-slate-500 hover:underline"
            >
              {t('trips.reactions.more')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// The faces of the reactions and the total of a post. Pointing at the total lists everybody who reacted, and
// pointing at one face (Haha, Love...) lists only the people who chose it (like the tooltips on Facebook, one
// line per person, the rest counted); clicking opens the whole list on that reaction's tab.
export default function ReactionSummary({
  tripId,
  counts,
  total,
}: {
  tripId: string;
  counts: ReactionCounts;
  total: number;
}) {
  const {t} = useTranslation();
  // what the pointer is over: the total (everybody) or the face of one reaction (only the people who chose it)
  const [hover, setHover] = useState<ReactionType | 'all' | null>(null);
  const [dialog, setDialog] = useState<ReactionType | 'all' | null>(null);
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const later = (value: ReactionType | 'all' | null, delay: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setHover(value), delay);
  };
  const openDialog = (tab: ReactionType | 'all') => {
    window.clearTimeout(timer.current);
    setHover(null);
    setDialog(tab);
  };

  const preview = useQuery({
    queryKey: ['postReactions', tripId, hover ?? 'all', 'preview', total],
    enabled: hover !== null && total > 0,
    queryFn: () =>
      tripsApi.listReactions(tripId, {
        type: hover && hover !== 'all' ? hover : undefined,
        limit: PREVIEW,
      }),
  });
  const faces = topReactions(counts);

  return (
    <div className="relative flex items-center gap-1.5" onMouseLeave={() => later(null, CLOSE_DELAY_MS)}>
      {total > 0 && (
        <span className="flex -space-x-1">
          {(faces.length > 0 ? faces : (['like'] as const)).map(type => (
            <button
              key={type}
              type="button"
              aria-label={`${t('trips.reactions.listTitle')}: ${t(`trips.reactions.${type}`)}`}
              onMouseEnter={() => later(type, OPEN_DELAY_MS)}
              onClick={() => openDialog(type)}
              className="grid size-5 place-items-center rounded-full bg-white text-sm leading-none ring-2 ring-white transition hover:z-10 hover:scale-125"
            >
              <span aria-hidden>{REACTION_EMOJI[type]}</span>
            </button>
          ))}
        </span>
      )}
      <button
        type="button"
        disabled={total === 0}
        aria-label={t('trips.reactions.listTitle')}
        onMouseEnter={() => later('all', OPEN_DELAY_MS)}
        onClick={() => openDialog('all')}
        className="flex items-center gap-1.5 hover:underline disabled:no-underline"
      >
        <span data-testid="likes-count">{total}</span>
        <span className="sr-only">{t('trips.postCard.likes', {count: total})}</span>
      </button>

      {hover !== null && total > 0 && (
        <div
          role="tooltip"
          onMouseEnter={() => later(hover, 0)}
          className="absolute bottom-full left-0 z-20 mb-1 w-max max-w-[260px] rounded-lg bg-slate-900/90 px-3 py-2 text-[13px] text-white shadow-lg"
        >
          {hover !== 'all' && (
            <p className="mb-1 font-semibold">
              <span aria-hidden>{REACTION_EMOJI[hover]}</span> {t(`trips.reactions.${hover}`)}
            </p>
          )}
          {preview.isLoading && <Spinner size={16} />}
          {preview.data && (
            <ul className="space-y-0.5">
              {preview.data.items.map((person, index) => (
                <li key={index} className="truncate">
                  {hover === 'all' && <span aria-hidden>{REACTION_EMOJI[person.type]} </span>}
                  {person.author?.fullname ?? t('trips.postCard.anonymous')}
                </li>
              ))}
              {preview.data.total > preview.data.items.length && (
                <li className="text-white/70">
                  {t('trips.reactions.andOthers', {
                    count: preview.data.total - preview.data.items.length,
                  })}
                </li>
              )}
            </ul>
          )}
        </div>
      )}

      {dialog !== null && (
        <ReactionsDialog tripId={tripId} counts={counts} initialTab={dialog} onClose={() => setDialog(null)} />
      )}
    </div>
  );
}
