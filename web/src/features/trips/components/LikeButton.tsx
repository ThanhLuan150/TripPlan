import {useEffect, useRef, useState} from 'react';
import {useMutation} from '@tanstack/react-query';
import {Link, useLocation} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {IoThumbsUpOutline} from 'react-icons/io5';
import {routes} from '@/app/routes';
import Toast from '@/components/ui/Toast';
import {getUser} from '@/features/auth/store/session';
import {apiStatus, connectionErrorKey} from '@/lib/apiClient';
import {tripsApi} from '../api/tripsApi';
import {REACTION_COLOR, REACTION_EMOJI, REACTIONS} from '../reactions';
import type {ReactionCounts, ReactionType} from '../reactions';

interface Change {
  liked: boolean;
  likesCount: number;
  reaction: ReactionType | null;
  reactions: ReactionCounts;
}

interface Props {
  // the post (public trip) being reacted to
  tripId: string;
  liked?: boolean;
  likesCount?: number;
  // what the viewer reacted with (null / missing with liked: a plain like)
  reaction?: ReactionType | null;
  className?: string;
  // 'bar': a flat button with its label that shares the row with the others (feed); the count is then shown
  // by the caller, which hears about it in onChange
  variant?: 'pill' | 'bar';
  onChange?: (state: Change) => void;
}

const OPEN_DELAY_MS = 200;
const CLOSE_DELAY_MS = 250;
const LONG_PRESS_MS = 450;

// Like / reactions of a post, like Facebook: a tap likes (or takes the reaction back), and holding the pointer
// over the button (or long-pressing it, or pressing the up arrow) opens the seven reactions: like, love, care,
// haha, wow, sad, angry. The server answers with the real state, which is what is shown (the count is never
// worked out here). A visitor who is not signed in sees the total and a link to sign in.
export default function LikeButton({
  tripId,
  liked = false,
  likesCount = 0,
  reaction = null,
  className = '',
  variant = 'pill',
  onChange,
}: Props) {
  const {t} = useTranslation();
  const location = useLocation();
  const mine = liked ? (reaction ?? 'like') : null;
  const [state, setState] = useState({mine, likesCount});
  const [open, setOpen] = useState(false);
  const timer = useRef<number>();
  // a refetch (or another page of the list) brings the latest state from the server
  useEffect(() => setState({mine, likesCount}), [mine, likesCount]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const react = useMutation({
    mutationFn: (type: ReactionType | null) =>
      type ? tripsApi.likePublic(tripId, type) : tripsApi.unlikePublic(tripId),
    onSuccess: result => {
      const next = result.liked ? (result.reaction ?? 'like') : null;
      setState({mine: next, likesCount: result.likesCount});
      onChange?.({
        liked: result.liked,
        likesCount: result.likesCount,
        reaction: next,
        reactions: result.reactions ?? {},
      });
    },
    onError: error =>
      Toast.show({
        type: 'error',
        text1: t('common.failed'),
        text2: t(
          connectionErrorKey(error) ?? (apiStatus(error) === 404 ? 'trips.like.unavailable' : 'trips.like.failed'),
        ),
      }),
  });

  const later = (value: boolean, delay: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(value), delay);
  };

  const bar = variant === 'bar';
  const base = bar
    ? `flex min-w-0 flex-1 items-center justify-center gap-1 rounded-lg px-1 py-2 text-[13px] whitespace-nowrap sm:gap-2 sm:px-3 sm:text-sm font-semibold transition ${className}`
    : `inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition ${className}`;
  const count = bar ? (
    <span>{state.mine ? t(`trips.reactions.${state.mine}`) : t('trips.like.like')}</span>
  ) : (
    <span data-testid="likes-count">{state.likesCount}</span>
  );

  if (!getUser()) {
    const pick = {to: routes.Login, state: {from: location}};
    return (
      <div
        className={`relative ${bar ? 'flex min-w-0 flex-1' : 'inline-flex'}`}
        onMouseEnter={() => later(true, OPEN_DELAY_MS)}
        onMouseLeave={() => later(false, CLOSE_DELAY_MS)}
      >
        {open && (
          <div
            role="group"
            aria-label={t('trips.reactions.title')}
            className="absolute bottom-full left-0 z-20 mb-1 flex gap-1 rounded-full bg-white px-2 py-1.5 shadow-lg ring-1 ring-slate-200"
          >
            {REACTIONS.map(type => (
              <Link
                key={type}
                {...pick}
                aria-label={t(`trips.reactions.${type}`)}
                title={t(`trips.reactions.${type}`)}
                className="grid size-10 place-items-center rounded-full text-[26px] leading-none transition hover:-translate-y-1.5 hover:scale-125"
              >
                <span aria-hidden>{REACTION_EMOJI[type]}</span>
              </Link>
            ))}
          </div>
        )}
        <Link
          {...pick}
          aria-label={t('trips.like.signIn')}
          className={`${base} w-full justify-center text-slate-600 hover:bg-slate-100`}
        >
          <IoThumbsUpOutline size={18} />
          {count}
        </Link>
      </div>
    );
  }

  const choose = (type: ReactionType) => {
    window.clearTimeout(timer.current);
    setOpen(false);
    react.mutate(type);
  };

  return (
    <div
      className={`relative ${bar ? 'flex min-w-0 flex-1' : 'inline-flex'}`}
      onMouseEnter={() => later(true, OPEN_DELAY_MS)}
      onMouseLeave={() => later(false, CLOSE_DELAY_MS)}
      onKeyDown={event => {
        if (event.key === 'ArrowUp') {
          setOpen(true);
        } else if (event.key === 'Escape') {
          setOpen(false);
        }
      }}
    >
      {open && (
        <div
          role="group"
          aria-label={t('trips.reactions.title')}
          className="absolute bottom-full left-0 z-20 mb-1 flex gap-1 rounded-full bg-white px-2 py-1.5 shadow-lg ring-1 ring-slate-200"
        >
          {REACTIONS.map(type => (
            <button
              key={type}
              type="button"
              aria-label={t(`trips.reactions.${type}`)}
              title={t(`trips.reactions.${type}`)}
              disabled={react.isPending}
              onClick={() => choose(type)}
              className={`grid size-10 place-items-center rounded-full text-[26px] leading-none transition hover:-translate-y-1.5 hover:scale-125 ${
                state.mine === type ? 'bg-slate-100' : ''
              }`}
            >
              <span aria-hidden>{REACTION_EMOJI[type]}</span>
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        aria-pressed={state.mine !== null}
        aria-label={t(state.mine ? 'trips.like.unlike' : 'trips.like.like')}
        disabled={react.isPending}
        onClick={() => {
          setOpen(false);
          react.mutate(state.mine ? null : 'like');
        }}
        onTouchStart={() => later(true, LONG_PRESS_MS)}
        onTouchEnd={() => window.clearTimeout(timer.current)}
        onContextMenu={event => open && event.preventDefault()}
        className={`${base} w-full justify-center disabled:opacity-60 ${
          state.mine
            ? `${REACTION_COLOR[state.mine]} ${bar ? 'hover:bg-slate-100' : 'bg-slate-50'}`
            : 'text-slate-600 hover:bg-slate-100'
        }`}
      >
        {state.mine ? (
          <span aria-hidden className="text-lg leading-none">
            {REACTION_EMOJI[state.mine]}
          </span>
        ) : (
          <IoThumbsUpOutline size={18} />
        )}
        {count}
      </button>
    </div>
  );
}
