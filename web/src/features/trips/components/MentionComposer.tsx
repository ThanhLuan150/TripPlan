import {useEffect, useId, useRef, useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {useTranslation} from 'react-i18next';
import {IoSend} from 'react-icons/io5';
import {tripsApi} from '../api/tripsApi';
import {mentionTokenAt} from '../mentions';
import {MAX_COMMENT_LENGTH} from '../types';
import type {MentionSuggestion} from '../types';

// A box to write a comment or a reply (Enter sends). Typing "@" opens the list of accounts to mention (COMMUNITY-009):
// arrows move, Enter / Tab / click choose, Escape closes. Used for the post, for a reply and to edit.
export default function MentionComposer({
  tripId,
  label,
  placeholder,
  initial = '',
  autoFocus = false,
  pending,
  onSubmit,
  onCancel,
}: {
  tripId: string;
  label: string;
  placeholder: string;
  initial?: string;
  autoFocus?: boolean;
  pending: boolean;
  onSubmit: (text: string) => void;
  onCancel?: () => void;
}) {
  const {t} = useTranslation();
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(initial);
  const [caret, setCaret] = useState(initial.length);
  const [active, setActive] = useState(0);
  const [closed, setClosed] = useState(false);
  const empty = text.trim() === '' || text.trim().length > MAX_COMMENT_LENGTH;

  const token = closed ? null : mentionTokenAt(text, caret);
  // a short pause while typing, so each letter does not ask the server
  const [query, setQuery] = useState<string | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(token ? token.query : null), 150);
    return () => window.clearTimeout(timer);
  }, [token?.query, token === null]); // eslint-disable-line react-hooks/exhaustive-deps

  const suggestions = useQuery({
    queryKey: ['mentionSuggestions', tripId, query],
    queryFn: () => tripsApi.mentionSuggestions(tripId, query ?? ''),
    enabled: query !== null,
    staleTime: 30_000,
  });
  const options: MentionSuggestion[] = token && query !== null ? (suggestions.data ?? []) : [];
  const open = options.length > 0;

  useEffect(() => setActive(0), [query]);

  const choose = (user: MentionSuggestion) => {
    if (!token) {
      return;
    }
    const next = `${text.slice(0, token.start)}@${user.username} ${text.slice(caret)}`;
    const position = token.start + user.username.length + 2;
    setText(next);
    setCaret(position);
    setClosed(false);
    window.requestAnimationFrame(() => {
      input.current?.focus();
      input.current?.setSelectionRange(position, position);
    });
  };

  return (
    <form
      className="relative flex items-center gap-2"
      onSubmit={event => {
        event.preventDefault();
        if (!empty) {
          onSubmit(text.trim());
          setText('');
          setCaret(0);
        }
      }}>
      <input
        ref={input}
        value={text}
        maxLength={MAX_COMMENT_LENGTH}
        aria-label={label}
        placeholder={placeholder}
        autoFocus={autoFocus}
        aria-controls={open ? listId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        onChange={event => {
          setText(event.target.value);
          setCaret(event.target.selectionStart ?? event.target.value.length);
          setClosed(false);
        }}
        onSelect={event => setCaret(event.currentTarget.selectionStart ?? text.length)}
        onKeyDown={event => {
          if (open && event.key === 'ArrowDown') {
            event.preventDefault();
            setActive(value => (value + 1) % options.length);
          } else if (open && event.key === 'ArrowUp') {
            event.preventDefault();
            setActive(value => (value - 1 + options.length) % options.length);
          } else if (open && (event.key === 'Enter' || event.key === 'Tab')) {
            event.preventDefault();
            choose(options[active]);
          } else if (event.key === 'Escape') {
            if (open) {
              event.stopPropagation();
              setClosed(true);
            } else {
              onCancel?.();
            }
          }
        }}
        className="min-w-0 flex-1 rounded-full bg-slate-100 px-4 py-2 text-[15px] outline-none focus:ring-2 focus:ring-brand-300"
      />
      <button
        type="submit"
        aria-label={t('trips.comments.send')}
        disabled={empty || pending}
        className="grid size-9 place-items-center rounded-full text-brand-600 hover:bg-brand-50 disabled:opacity-40">
        <IoSend size={18} />
      </button>
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={t('trips.comments.mentionList')}
          className="absolute bottom-full left-0 z-30 mb-1 max-h-60 w-72 max-w-full overflow-auto rounded-xl bg-white p-1 shadow-lg ring-1 ring-slate-200">
          {options.map((user, index) => (
            <li
              key={user.id}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              onMouseDown={event => {
                event.preventDefault();
                choose(user);
              }}
              onMouseEnter={() => setActive(index)}
              className={`flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm ${index === active ? 'bg-brand-50' : ''}`}>
              {user.image ? (
                <img src={user.image} alt="" className="size-7 shrink-0 rounded-full object-cover" />
              ) : (
                <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700">
                  {user.fullname.charAt(0).toUpperCase()}
                </span>
              )}
              <span className="min-w-0">
                <span className="block truncate font-medium text-slate-900">{user.fullname}</span>
                <span className="block truncate text-xs text-slate-500">@{user.username}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
