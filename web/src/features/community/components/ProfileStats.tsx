import {Link} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {routes} from '@/app/routes';
import type {CommunityUser} from '../types';

// Activity numbers under the name on a profile. Only the numbers that really have data are
// shown (a 0 is left out). Followers / following come from the always-current top-level
// counts (follow / unfollow update those), the rest from `stats`. `trips` and `favorites`
// are sent by the server for the owner only, so another account never shows them.
export default function ProfileStats({user}: {user: CommunityUser}) {
  const {t} = useTranslation();
  const stats = user.stats;
  const items = [
    {
      key: 'trips',
      value: stats?.trips,
      label: t('community.stats.trips'),
      testId: 'stat-trips',
      to: user.isSelf ? routes.AddNewTrip : undefined,
    },
    {key: 'posts', value: stats?.posts, label: t('community.stats.posts'), testId: 'stat-posts', to: routes.UserPosts(user.id)},
    {key: 'favorites', value: stats?.favorites, label: t('community.stats.favorites'), testId: 'stat-favorites'},
    {
      key: 'followers',
      value: user.followersCount,
      label: t('community.followers'),
      testId: 'followers-count',
      to: routes.UserFollowers(user.id),
    },
    {
      key: 'following',
      value: user.followingCount,
      label: t('community.following'),
      testId: 'following-count',
      to: routes.UserFollowing(user.id),
    },
  ].filter(item => (item.value ?? 0) > 0);

  if (items.length === 0) {
    // a new account: nothing to count yet (only the owner is told, with a hint)
    return user.isSelf ? (
      <p data-testid="stats-empty" className="mt-2 text-sm text-slate-500">
        {t('community.stats.empty')}
      </p>
    ) : null;
  }

  return (
    <p className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm text-slate-600 sm:justify-start">
      {items.map(item =>
        'to' in item && item.to ? (
          <Link key={item.key} to={item.to} data-testid={item.testId} className="hover:text-brand-700 hover:underline">
            <strong className="text-slate-900">{item.value}</strong> {item.label}
          </Link>
        ) : (
          <span key={item.key} data-testid={item.testId}>
            <strong className="text-slate-900">{item.value}</strong> {item.label}
          </span>
        ),
      )}
    </p>
  );
}
