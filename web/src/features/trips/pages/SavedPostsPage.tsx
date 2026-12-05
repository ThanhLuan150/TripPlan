import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {Link} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {IoBookmarkOutline} from 'react-icons/io5';
import {routes} from '@/app/routes';
import Spinner from '@/components/ui/Spinner';
import {connectionErrorKey} from '@/lib/apiClient';
import {tripsApi} from '../api/tripsApi';
import PostCard from '../components/PostCard';

// The signed-in user's own saved posts. The list is private (the server only ever answers
// with the caller's own) and leaves out posts that were deleted or are no longer public.
export default function SavedPostsPage() {
  const {t} = useTranslation();
  const [page, setPage] = useState(1);
  const {data, isLoading, error, refetch} = useQuery({
    queryKey: ['savedPosts', page],
    queryFn: () => tripsApi.savedPosts(page),
    placeholderData: previous => previous,
  });

  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  return (
    <div className="min-h-dvh bg-slate-100 shadow-[0_0_0_100vmax_rgb(241_245_249)] [clip-path:inset(0_-100vmax)]">
      <div className="mx-auto w-full max-w-[680px] space-y-4 px-3 py-5 sm:px-4">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900">
            <IoBookmarkOutline size={22} className="text-brand-600" />
            {t('trips.saved.title')}
          </h1>
          <p className="mt-1 text-sm text-slate-500">{t('trips.saved.subtitle')}</p>
        </div>

        {isLoading && (
          <div className="grid min-h-[60dvh] place-items-center">
            <Spinner size={32} />
          </div>
        )}

        {error && !data && (
          <div role="alert" className="card flex flex-col items-center gap-3 p-10 text-center">
            <p className="text-sm text-slate-600">{t(connectionErrorKey(error) ?? 'trips.saved.error')}</p>
            <button type="button" className="btn btn-outline" onClick={() => refetch()}>
              {t('common.retry')}
            </button>
          </div>
        )}

        {data && data.items.length === 0 && (
          <div className="card flex flex-col items-center gap-3 p-10 text-center">
            <p className="text-sm text-slate-500">{t('trips.saved.empty')}</p>
            <Link to={routes.Explore} className="btn btn-primary">
              {t('trips.saved.goExplore')}
            </Link>
          </div>
        )}

        {data && data.items.length > 0 && (
          <>
            <ul className="space-y-4">
              {data.items.map(item => (
                <li key={item._id}>
                  <PostCard item={{...item, saved: true}} />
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
