import {useEffect, useRef, useState} from 'react';
import {useInfiniteQuery, useMutation, useQueryClient} from '@tanstack/react-query';
import {Link, useLocation} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {IoEllipsisHorizontal, IoEyeOffOutline, IoFlagOutline, IoPencilOutline, IoTrashOutline} from 'react-icons/io5';
import {routes} from '@/app/routes';
import ConfirmModal from '@/components/ui/ConfirmModal';
import DropdownSelect from '@/components/ui/DropdownSelect';
import Spinner from '@/components/ui/Spinner';
import Toast from '@/components/ui/Toast';
import {getUser} from '@/features/auth/store/session';
import {useClickOutside} from '@/hooks/useClickOutside';
import {connectionErrorKey} from '@/lib/apiClient';
import {timeAgo} from '@/lib/date';
import {intlLocale} from '@/lib/i18n';
import {tripsApi} from '../api/tripsApi';
import {REACTION_COLOR, REACTION_EMOJI, REACTIONS, topReactions} from '../reactions';
import type {ReactionType} from '../reactions';
import CommentText from './CommentText';
import MentionComposer from './MentionComposer';
import {ReportPostDialog} from './ReportPostButton';
import type {CommentSort, PostComment} from '../types';

const SORTS: CommentSort[] = ['relevant', 'newest', 'oldest'];

function Avatar({name, image, small = false}: {name: string; image?: string; small?: boolean}) {
  const size = small ? 'size-7' : 'size-8';
  return image ? (
    <img src={image} alt="" className={`${size} shrink-0 rounded-full object-cover`} />
  ) : (
    <span
      aria-hidden
      className={`grid ${size} shrink-0 place-items-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700`}>
      {name.charAt(0).toUpperCase() || 'A'}
    </span>
  );
}

// The "..." of a comment: edit (its writer), report (another signed-in user) and delete (writer, post owner or admin).
function CommentMenu({
  comment,
  onEdit,
  onDelete,
  onReport,
}: {
  comment: PostComment;
  onEdit: () => void;
  onDelete: () => void;
  onReport: () => void;
}) {
  const {t} = useTranslation();
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(() => setOpen(false));
  const item = 'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium hover:bg-slate-100';

  return (
    <div ref={ref} className="relative self-center">
      <button
        type="button"
        aria-label={t('trips.comments.actions')}
        aria-expanded={open}
        onClick={() => setOpen(value => !value)}
        className="grid size-7 place-items-center rounded-full text-slate-500 hover:bg-slate-100">
        <IoEllipsisHorizontal size={16} />
      </button>
      {open && (
        <div role="menu" className="absolute left-0 z-20 mt-1 w-40 rounded-xl bg-white p-1 shadow-lg ring-1 ring-slate-100">
          {comment.canEdit && (
            <button
              type="button"
              role="menuitem"
              className={`${item} text-slate-700`}
              onClick={() => {
                setOpen(false);
                onEdit();
              }}>
              <IoPencilOutline size={16} />
              {t('trips.comments.edit')}
            </button>
          )}
          {comment.canReport && (
            <button
              type="button"
              role="menuitem"
              className={`${item} text-slate-700`}
              onClick={() => {
                setOpen(false);
                onReport();
              }}>
              <IoFlagOutline size={16} />
              {t('trips.comments.report')}
            </button>
          )}
          {comment.canDelete && (
            <button
              type="button"
              role="menuitem"
              aria-label={t('trips.comments.delete')}
              className={`${item} text-rose-600`}
              onClick={() => {
                setOpen(false);
                onDelete();
              }}>
              <IoTrashOutline size={16} />
              {t('trips.comments.delete')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

interface ItemProps {
  tripId: string;
  comment: PostComment;
  isReply?: boolean;
  signedIn: boolean;
  onReply: (comment: PostComment) => void;
  onChanged: () => void;
  onDelete: (comment: PostComment) => void;
}

// One comment or reply: the writer's photo and name in a grey bubble, then Like · Reply · time · Edited.
function CommentItem({tripId, comment, isReply = false, signedIn, onReply, onChanged, onDelete}: ItemProps) {
  const {t, i18n} = useTranslation();
  const [editing, setEditing] = useState(false);
  const [reporting, setReporting] = useState(false);
  const name = comment.author?.fullname ?? t('trips.postCard.anonymous');
  const likes = comment.likesCount ?? 0;
  const mine: ReactionType | null = comment.liked ? (comment.reaction ?? 'like') : null;
  const faces = topReactions(comment.reactions ?? (likes > 0 ? {like: likes} : undefined));
  const [picking, setPicking] = useState(false);
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const later = (value: boolean, delay: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setPicking(value), delay);
  };

  const like = useMutation({
    mutationFn: (type: ReactionType | null) => (type ? tripsApi.likeComment(tripId, comment._id, type) : tripsApi.unlikeComment(tripId, comment._id)),
    onSuccess: onChanged,
    onError: error => Toast.show({type: 'error', text1: t('common.failed'), text2: t(connectionErrorKey(error) ?? 'trips.comments.likeFailed')}),
  });

  const edit = useMutation({
    mutationFn: (content: string) => tripsApi.editComment(tripId, comment._id, content),
    onSuccess: () => {
      setEditing(false);
      onChanged();
    },
    onError: error => Toast.show({type: 'error', text1: t('common.failed'), text2: t(connectionErrorKey(error) ?? 'trips.comments.editFailed')}),
  });

  const action = 'font-semibold hover:underline disabled:opacity-60';

  return (
    <div className="flex gap-2">
      <Avatar name={name} image={comment.author?.image} small={isReply} />
      <div className="min-w-0 flex-1">
        {editing ? (
          <div className="space-y-1">
            <MentionComposer
              tripId={tripId}
              label={t('trips.comments.editPlaceholder')}
              placeholder={t('trips.comments.editPlaceholder')}
              initial={comment.content}
              autoFocus
              pending={edit.isPending}
              onSubmit={text => edit.mutate(text)}
              onCancel={() => setEditing(false)}
            />
            <p className="px-3 text-xs text-slate-500">
              {t('trips.comments.escToCancel')} ·{' '}
              <button type="button" className="font-semibold text-brand-700 hover:underline" onClick={() => setEditing(false)}>
                {t('trips.comments.cancel')}
              </button>
            </p>
          </div>
        ) : (
          <>
            <div className="flex items-start gap-1">
              <div className="relative min-w-0 rounded-2xl bg-slate-100 px-3 py-2">
                <p className="text-[13px] font-semibold text-slate-900">{name}</p>
                {comment.hidden && !comment.content ? (
                  <p className="flex items-center gap-1.5 text-[14px] text-slate-500 italic">
                    <IoEyeOffOutline size={15} aria-hidden />
                    {t('trips.comments.hiddenByModerator')}
                  </p>
                ) : (
                  <p className="text-[15px] break-words whitespace-pre-line text-slate-800">
                    {comment.hidden && <span className="mr-1 text-xs font-semibold text-rose-600">[{t('trips.comments.hidden')}]</span>}
                    <CommentText content={comment.content} mentions={comment.mentions} />
                  </p>
                )}
                {likes > 0 && (
                  <span
                    aria-label={t('trips.comments.likesCount', {count: likes})}
                    className="absolute -right-2 -bottom-2.5 inline-flex items-center gap-0.5 rounded-full bg-white px-1.5 py-0.5 text-xs text-slate-600 shadow ring-1 ring-slate-100">
                    {faces.map(type => (
                      <span key={type} aria-hidden className="text-[13px] leading-none">
                        {REACTION_EMOJI[type]}
                      </span>
                    ))}
                    {likes}
                  </span>
                )}
              </div>
              {(comment.canEdit || comment.canDelete || comment.canReport) && (
                <CommentMenu
                  comment={comment}
                  onEdit={() => setEditing(true)}
                  onDelete={() => onDelete(comment)}
                  onReport={() => setReporting(true)}
                />
              )}
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 px-3 text-xs text-slate-500">
              {signedIn && (
                <span
                  className="relative"
                  onMouseEnter={() => later(true, 200)}
                  onMouseLeave={() => later(false, 250)}
                  onKeyDown={event => {
                    if (event.key === 'ArrowUp') {
                      setPicking(true);
                    } else if (event.key === 'Escape') {
                      setPicking(false);
                    }
                  }}>
                  {picking && (
                    <span
                      role="group"
                      aria-label={t('trips.reactions.title')}
                      className="absolute bottom-full left-0 z-20 mb-1 flex gap-1 rounded-full bg-white px-2 py-1 shadow-lg ring-1 ring-slate-200">
                      {REACTIONS.map(type => (
                        <button
                          key={type}
                          type="button"
                          aria-label={t(`trips.reactions.${type}`)}
                          title={t(`trips.reactions.${type}`)}
                          disabled={like.isPending}
                          onClick={() => {
                            window.clearTimeout(timer.current);
                            setPicking(false);
                            like.mutate(type);
                          }}
                          className={`grid size-8 place-items-center rounded-full text-[20px] leading-none transition hover:-translate-y-1 hover:scale-125 ${
                            mine === type ? 'bg-slate-100' : ''
                          }`}>
                          <span aria-hidden>{REACTION_EMOJI[type]}</span>
                        </button>
                      ))}
                    </span>
                  )}
                  <button
                    type="button"
                    aria-pressed={mine !== null}
                    aria-label={t(mine ? 'trips.comments.unlike' : 'trips.comments.like')}
                    disabled={like.isPending}
                    onClick={() => {
                      setPicking(false);
                      like.mutate(mine ? null : 'like');
                    }}
                    className={`${action} ${mine ? REACTION_COLOR[mine] : ''}`}>
                    {mine ? t(`trips.reactions.${mine}`) : t('trips.comments.like')}
                  </button>
                </span>
              )}
              {signedIn && !comment.hidden && (
                <button type="button" onClick={() => onReply(comment)} className={action}>
                  {t('trips.comments.reply')}
                </button>
              )}
              <time dateTime={comment.createdAt}>{timeAgo(comment.createdAt, intlLocale(i18n.language))}</time>
              {comment.editedAt && <span>{t('trips.comments.edited')}</span>}
            </p>
          </>
        )}
      </div>
      {reporting && <ReportPostDialog tripId={tripId} commentId={comment._id} onClose={() => setReporting(false)} />}
    </div>
  );
}

// The replies of one comment: loaded when opened (and when there is a new one), oldest first.
function Replies({
  tripId,
  comment,
  signedIn,
  onReply,
  onChanged,
  onDelete,
}: Omit<ItemProps, 'isReply'> & {comment: PostComment}) {
  const {t} = useTranslation();
  const replies = useInfiniteQuery({
    queryKey: ['postReplies', tripId, comment._id],
    initialPageParam: 1,
    queryFn: ({pageParam}) => tripsApi.listReplies(tripId, comment._id, pageParam),
    getNextPageParam: last => (last.page * last.limit < last.total ? last.page + 1 : undefined),
  });
  const items = replies.data?.pages.flatMap(page => page.items) ?? [];

  return (
    <div className="mt-2 space-y-3 pl-10">
      {replies.isLoading && <Spinner size={18} />}
      {replies.isError && (
        <button type="button" className="text-sm font-semibold text-brand-700 hover:underline" onClick={() => replies.refetch()}>
          {t('common.retry')}
        </button>
      )}
      {items.map(reply => (
        <CommentItem
          key={reply._id}
          tripId={tripId}
          comment={reply}
          isReply
          signedIn={signedIn}
          onReply={() => onReply(comment)}
          onChanged={onChanged}
          onDelete={onDelete}
        />
      ))}
      {replies.hasNextPage && (
        <button
          type="button"
          disabled={replies.isFetchingNextPage}
          onClick={() => replies.fetchNextPage()}
          className="text-sm font-semibold text-slate-500 hover:underline">
          {t('trips.comments.moreReplies')}
        </button>
      )}
    </div>
  );
}

// The comments of one post, like under a Facebook post: sort (most relevant / newest / oldest), the writer's
// photo and name in a grey bubble, Like · Reply · time · Edited under it, replies one level deep, and a "..."
// to edit (writer) or delete (writer, post owner or admin). Anyone reads; writing needs sign-in. The number of
// comments of the card follows through onCount.
export default function CommentSection({tripId, onCount}: {tripId: string; onCount: (count: number) => void}) {
  const {t} = useTranslation();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [sort, setSort] = useState<CommentSort>('relevant');
  // the comment being answered, and the comments whose replies are open
  const [replyTo, setReplyTo] = useState<PostComment | null>(null);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState<PostComment | null>(null);
  const queryKey = ['postComments', tripId, sort];
  const replyBox = useRef<HTMLDivElement>(null);

  const comments = useInfiniteQuery({
    queryKey,
    initialPageParam: 1,
    queryFn: ({pageParam}) => tripsApi.listComments(tripId, pageParam, sort),
    getNextPageParam: last => (last.page * last.limit < last.total ? last.page + 1 : undefined),
  });
  const items: PostComment[] = comments.data?.pages.flatMap(page => page.items) ?? [];

  // a notification opens the post with ?comment=<id>: bring that comment into view (once it is loaded)
  const wanted = new URLSearchParams(location.search).get('comment');
  const wantedLoaded = Boolean(wanted) && items.some(item => item._id === wanted);
  useEffect(() => {
    if (wanted && wantedLoaded) {
      document.getElementById(`comment-${wanted}`)?.scrollIntoView?.({block: 'center'});
    }
  }, [wanted, wantedLoaded]);

  const refresh = () => {
    queryClient.invalidateQueries({queryKey: ['postComments', tripId]});
    queryClient.invalidateQueries({queryKey: ['postReplies', tripId]});
  };
  const onError = (error: unknown, fallback: string) =>
    Toast.show({type: 'error', text1: t('common.failed'), text2: t(connectionErrorKey(error) ?? fallback)});

  const add = useMutation({
    mutationFn: ({text, parent}: {text: string; parent?: PostComment}) => tripsApi.addComment(tripId, text, parent?._id),
    onSuccess: (result, {parent}) => {
      onCount(result.commentsCount);
      if (parent) {
        setReplyTo(null);
        setOpen(current => new Set(current).add(parent._id));
      }
      refresh();
    },
    onError: (error, {parent}) => onError(error, parent ? 'trips.comments.replyFailed' : 'trips.comments.failed'),
  });

  const remove = useMutation({
    mutationFn: (comment: PostComment) => tripsApi.deleteComment(tripId, comment._id),
    onSuccess: result => {
      onCount(result.commentsCount);
      refresh();
    },
    onError: error => onError(error, 'trips.comments.deleteFailed'),
  });

  useEffect(() => {
    if (replyTo) {
      replyBox.current?.querySelector('input')?.focus();
    }
  }, [replyTo]);

  const signedIn = Boolean(getUser());
  const sortOptions = SORTS.map(value => ({value, label: t(`trips.comments.sort${value[0].toUpperCase()}${value.slice(1)}`)}));
  const toggleReplies = (id: string) =>
    setOpen(current => {
      const next = new Set(current);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });

  return (
    <section aria-label={t('trips.comments.title')} className="space-y-3 border-t border-slate-200 px-4 py-3">
      {items.length > 1 && (
        <DropdownSelect
          label={t('trips.comments.sortLabel')}
          value={sort}
          options={sortOptions}
          onChange={value => setSort(value as CommentSort)}
          className="w-44 text-sm"
        />
      )}
      {comments.isLoading && (
        <div className="grid place-items-center py-3">
          <Spinner size={22} />
        </div>
      )}
      {comments.isError && (
        <p role="alert" className="text-sm text-slate-500">
          {t('trips.comments.loadFailed')}{' '}
          <button type="button" className="font-semibold text-brand-700 hover:underline" onClick={() => comments.refetch()}>
            {t('common.retry')}
          </button>
        </p>
      )}
      {comments.data && items.length === 0 && <p className="text-center text-sm text-slate-400">{t('trips.comments.empty')}</p>}

      <ul className="space-y-4">
        {items.map(comment => (
          <li key={comment._id} id={`comment-${comment._id}`}>
            <CommentItem
              tripId={tripId}
              comment={comment}
              signedIn={signedIn}
              onReply={setReplyTo}
              onChanged={refresh}
              onDelete={setDeleting}
            />
            {(comment.repliesCount ?? 0) > 0 && !open.has(comment._id) && (
              <button
                type="button"
                onClick={() => toggleReplies(comment._id)}
                className="mt-1.5 ml-10 text-sm font-semibold text-slate-600 hover:underline">
                {t('trips.comments.viewReplies', {count: comment.repliesCount})}
              </button>
            )}
            {open.has(comment._id) && (
              <>
                <Replies
                  tripId={tripId}
                  comment={comment}
                  signedIn={signedIn}
                  onReply={setReplyTo}
                  onChanged={refresh}
                  onDelete={setDeleting}
                />
                <button
                  type="button"
                  onClick={() => toggleReplies(comment._id)}
                  className="mt-1.5 ml-10 text-sm font-semibold text-slate-500 hover:underline">
                  {t('trips.comments.hideReplies')}
                </button>
              </>
            )}
            {replyTo?._id === comment._id && (
              <div ref={replyBox} className="mt-2 space-y-1 pl-10">
                <MentionComposer
                  tripId={tripId}
                  label={t('trips.comments.replyPlaceholder')}
                  placeholder={t('trips.comments.replyPlaceholder')}
                  autoFocus
                  pending={add.isPending}
                  onSubmit={text => add.mutate({text, parent: comment})}
                  onCancel={() => setReplyTo(null)}
                />
                <p className="px-3 text-xs text-slate-500">
                  {t('trips.comments.replyingTo', {name: comment.author?.fullname ?? t('trips.postCard.anonymous')})} ·{' '}
                  <button type="button" className="font-semibold text-brand-700 hover:underline" onClick={() => setReplyTo(null)}>
                    {t('trips.comments.cancel')}
                  </button>
                </p>
              </div>
            )}
          </li>
        ))}
      </ul>

      {comments.hasNextPage && (
        <button
          type="button"
          disabled={comments.isFetchingNextPage}
          onClick={() => comments.fetchNextPage()}
          className="text-sm font-semibold text-slate-500 hover:underline">
          {t('trips.comments.more')}
        </button>
      )}

      {signedIn ? (
        <MentionComposer
          tripId={tripId}
          label={t('trips.comments.placeholder')}
          placeholder={t('trips.comments.placeholder')}
          pending={add.isPending}
          onSubmit={text => add.mutate({text})}
        />
      ) : (
        <p className="text-center text-sm">
          <Link to={routes.Login} state={{from: location}} className="font-semibold text-brand-700 hover:underline">
            {t('trips.comments.signIn')}
          </Link>
        </p>
      )}

      <ConfirmModal
        visible={deleting !== null}
        danger
        title={t('trips.comments.delete')}
        confirmText={t('trips.comments.delete')}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) {
            remove.mutate(deleting);
          }
          setDeleting(null);
        }}
      />
    </section>
  );
}
