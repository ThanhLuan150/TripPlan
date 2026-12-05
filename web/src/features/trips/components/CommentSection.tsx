import {useState} from 'react';
import {useInfiniteQuery, useMutation, useQueryClient} from '@tanstack/react-query';
import {Link, useLocation} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {IoSend, IoTrashOutline} from 'react-icons/io5';
import {routes} from '@/app/routes';
import Spinner from '@/components/ui/Spinner';
import Toast from '@/components/ui/Toast';
import {getUser} from '@/features/auth/store/session';
import {connectionErrorKey} from '@/lib/apiClient';
import {timeAgo} from '@/lib/date';
import {intlLocale} from '@/lib/i18n';
import {tripsApi} from '../api/tripsApi';
import {MAX_COMMENT_LENGTH} from '../types';
import type {PostComment} from '../types';

function Avatar({name, image}: {name: string; image?: string}) {
  return image ? (
    <img src={image} alt="" className="size-8 shrink-0 rounded-full object-cover" />
  ) : (
    <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700">
      {name.charAt(0).toUpperCase() || 'A'}
    </span>
  );
}

// The comments of one post, like under a Facebook post: the writer's photo and name in a grey bubble, the
// time and a delete button (writer, post owner or admin), and a box to write one. Anyone reads; writing
// needs sign-in. The number of comments of the card follows through onCount.
export default function CommentSection({tripId, onCount}: {tripId: string; onCount: (count: number) => void}) {
  const {t, i18n} = useTranslation();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [text, setText] = useState('');
  const queryKey = ['postComments', tripId];

  const comments = useInfiniteQuery({
    queryKey,
    initialPageParam: 1,
    queryFn: ({pageParam}) => tripsApi.listComments(tripId, pageParam),
    getNextPageParam: last => (last.page * last.limit < last.total ? last.page + 1 : undefined),
  });
  const items: PostComment[] = comments.data?.pages.flatMap(page => page.items) ?? [];

  const onError = (error: unknown, fallback: string) =>
    Toast.show({type: 'error', text1: t('common.failed'), text2: t(connectionErrorKey(error) ?? fallback)});

  const add = useMutation({
    mutationFn: () => tripsApi.addComment(tripId, text.trim()),
    onSuccess: result => {
      setText('');
      onCount(result.commentsCount);
      queryClient.invalidateQueries({queryKey});
    },
    onError: error => onError(error, 'trips.comments.failed'),
  });

  const remove = useMutation({
    mutationFn: (commentId: string) => tripsApi.deleteComment(tripId, commentId),
    onSuccess: result => {
      onCount(result.commentsCount);
      queryClient.invalidateQueries({queryKey});
    },
    onError: error => onError(error, 'trips.comments.deleteFailed'),
  });

  const signedIn = Boolean(getUser());
  const empty = text.trim() === '' || text.trim().length > MAX_COMMENT_LENGTH;

  return (
    <section aria-label={t('trips.comments.title')} className="space-y-3 border-t border-slate-200 px-4 py-3">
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

      <ul className="space-y-3">
        {items.map(comment => {
          const name = comment.author?.fullname ?? t('trips.postCard.anonymous');
          return (
            <li key={comment._id} className="flex gap-2">
              <Avatar name={name} image={comment.author?.image} />
              <div className="min-w-0">
                <div className="rounded-2xl bg-slate-100 px-3 py-2">
                  <p className="text-[13px] font-semibold text-slate-900">{name}</p>
                  <p className="text-[15px] break-words whitespace-pre-line text-slate-800">{comment.content}</p>
                </div>
                <p className="mt-0.5 flex items-center gap-3 px-3 text-xs text-slate-500">
                  <time dateTime={comment.createdAt}>{timeAgo(comment.createdAt, intlLocale(i18n.language))}</time>
                  {comment.canDelete && (
                    <button
                      type="button"
                      aria-label={t('trips.comments.delete')}
                      disabled={remove.isPending}
                      onClick={() => remove.mutate(comment._id)}
                      className="inline-flex items-center gap-1 font-semibold hover:underline">
                      <IoTrashOutline size={12} />
                      {t('trips.comments.delete')}
                    </button>
                  )}
                </p>
              </div>
            </li>
          );
        })}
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
        <form
          className="flex items-center gap-2"
          onSubmit={event => {
            event.preventDefault();
            if (!empty) {
              add.mutate();
            }
          }}>
          <input
            value={text}
            maxLength={MAX_COMMENT_LENGTH}
            aria-label={t('trips.comments.placeholder')}
            placeholder={t('trips.comments.placeholder')}
            onChange={event => setText(event.target.value)}
            className="min-w-0 flex-1 rounded-full bg-slate-100 px-4 py-2 text-[15px] outline-none focus:ring-2 focus:ring-brand-300"
          />
          <button
            type="submit"
            aria-label={t('trips.comments.send')}
            disabled={empty || add.isPending}
            className="grid size-9 place-items-center rounded-full text-brand-600 hover:bg-brand-50 disabled:opacity-40">
            <IoSend size={18} />
          </button>
        </form>
      ) : (
        <p className="text-center text-sm">
          <Link to={routes.Login} state={{from: location}} className="font-semibold text-brand-700 hover:underline">
            {t('trips.comments.signIn')}
          </Link>
        </p>
      )}
    </section>
  );
}
