import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {Link, useNavigate, useParams} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {IoArrowBack} from 'react-icons/io5';
import {routes} from '@/app/routes';
import Spinner from '@/components/ui/Spinner';
import {apiStatus, connectionErrorKey} from '@/lib/apiClient';
import {communityApi} from '../api/communityApi';
import PersonList from '../components/PersonList';
import Pager from '../components/Pager';
import type {FollowKind} from '../types';

// Who follows an account, or whom it follows (/user/:id/followers, /user/:id/following; :id can
// be "me"). Opened by tapping the numbers on a profile; the two tabs switch between the lists.
export default function FollowListPage({kind}: {kind: FollowKind}) {
  const {t} = useTranslation();
  const navigate = useNavigate();
  const {id = ''} = useParams();
  const [page, setPage] = useState(1);
  // the account's name for the title (shares the cache of its profile page)
  const profile = useQuery({queryKey: ['community-user', id], queryFn: () => communityApi.profile(id), retry: false});
  const key = ['community-follows', id, kind, page];
  const query = useQuery({queryKey: key, queryFn: () => communityApi.follows(id, kind, page), retry: false});
  const result = query.data;
  const missing = apiStatus(query.error) === 404;

  const tab = (target: FollowKind, to: string) => (
    <Link
      to={to}
      replace
      aria-current={target === kind ? 'page' : undefined}
      onClick={() => setPage(1)}
      className={`flex-1 border-b-2 px-3 py-3 text-center text-sm font-semibold ${
        target === kind ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:bg-slate-50'
      }`}>
      {t(`community.${target}`)}
      {profile.data && ` (${target === 'followers' ? profile.data.followersCount : profile.data.followingCount})`}
    </Link>
  );

  return (
    <div className="min-h-dvh bg-slate-100 shadow-[0_0_0_100vmax_rgb(241_245_249)] [clip-path:inset(0_-100vmax)]">
      <div className="mx-auto w-full max-w-[680px] space-y-3 px-3 py-5 sm:px-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label={t('common.back')}
            onClick={() => navigate(-1)}
            className="grid size-10 place-items-center rounded-full text-slate-700 transition hover:bg-slate-200">
            <IoArrowBack size={22} />
          </button>
          <h1 className="min-w-0 truncate text-xl font-bold text-slate-900">
            {profile.data?.isSelf ? t('community.mine') : (profile.data?.fullname ?? t('community.title'))}
          </h1>
        </div>

        <div className="card overflow-hidden">
          <div className="flex border-b border-slate-100">
            {tab('followers', routes.UserFollowers(id))}
            {tab('following', routes.UserFollowing(id))}
          </div>
          {query.isLoading && (<div className="grid min-h-[40dvh] place-items-center"><Spinner /></div>)}
          {query.isError && (
            <div className="p-5 text-center text-slate-600">
              <p>
                {t(missing ? 'community.notFound' : (connectionErrorKey(query.error) ?? 'community.follows.failed'))}
              </p>
              {!missing && (
                <button type="button" className="btn btn-outline mt-3" onClick={() => query.refetch()}>
                  {t('common.retry')}
                </button>
              )}
            </div>
          )}
          {result && result.items.length === 0 && (
            <p className="p-8 text-center text-sm text-slate-500">{t(`community.follows.empty_${kind}`)}</p>
          )}
          {result && result.items.length > 0 && <PersonList people={result.items} queryKey={key} />}
        </div>
        {result && result.items.length > 0 && <Pager result={result} onPage={setPage} />}
      </div>
    </div>
  );
}
