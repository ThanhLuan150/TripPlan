import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {useNavigate, useParams} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {IoArrowBack} from 'react-icons/io5';
import Spinner from '@/components/ui/Spinner';
import {apiStatus, connectionErrorKey} from '@/lib/apiClient';
import PostCard from '@/features/trips/components/PostCard';
import {tripsApi} from '@/features/trips/api/tripsApi';
import {communityApi} from '../api/communityApi';
import Pager from '../components/Pager';

// The public posts of one account (/user/:id/posts; :id can be "me"), opened by tapping the
// posts number on a profile. The same cards as the Explore page: like, comment, save, share.
export default function UserPostsPage() {
  const {t} = useTranslation();
  const navigate = useNavigate();
  const {id = ''} = useParams();
  const [page, setPage] = useState(1);
  // the account's name for the title (shares the cache of its profile page)
  const profile = useQuery({queryKey: ['community-user', id], queryFn: () => communityApi.profile(id), retry: false});
  const query = useQuery({
    queryKey: ['community-posts', id, page],
    queryFn: () => tripsApi.listUserPosts(id, page),
    retry: false,
    placeholderData: previous => previous,
  });
  const data = query.data;
  const missing = apiStatus(query.error) === 404;
  const user = profile.data;

  return (
    <div className="min-h-dvh bg-slate-100 shadow-[0_0_0_100vmax_rgb(241_245_249)] [clip-path:inset(0_-100vmax)]">
      <div className="mx-auto w-full max-w-[680px] space-y-4 px-3 py-5 sm:px-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label={t('common.back')}
            onClick={() => navigate(-1)}
            className="grid size-10 place-items-center rounded-full text-slate-700 transition hover:bg-slate-200">
            <IoArrowBack size={22} />
          </button>
          <h1 className="min-w-0 truncate text-xl font-bold text-slate-900">
            {user && !user.isSelf ? t('community.posts.titleOf', {name: user.fullname}) : t('community.posts.title')}
          </h1>
        </div>

        {query.isLoading && (<div className="grid min-h-[40dvh] place-items-center"><Spinner /></div>)}
        {query.isError && !data && (
          <div className="card p-6 text-center text-slate-600">
            <p>{t(missing ? 'community.notFound' : (connectionErrorKey(query.error) ?? 'community.posts.failed'))}</p>
            {!missing && (
              <button type="button" className="btn btn-outline mt-3" onClick={() => query.refetch()}>
                {t('common.retry')}
              </button>
            )}
          </div>
        )}
        {data && data.items.length === 0 && (
          <p className="card p-8 text-center text-sm text-slate-500">{t('community.posts.empty')}</p>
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
            <Pager result={data} onPage={setPage} />
          </>
        )}
      </div>
    </div>
  );
}
