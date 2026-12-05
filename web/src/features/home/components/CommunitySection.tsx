import {Link} from 'react-router-dom';
import {useQuery} from '@tanstack/react-query';
import {useTranslation} from 'react-i18next';
import {IoChatbubbleOutline, IoHeartOutline, IoLocationOutline} from 'react-icons/io5';
import {routes} from '@/app/routes';
import SectionHeader from '@/components/ui/SectionHeader';
import {tripsApi} from '@/features/trips/api/tripsApi';

const MAX_POSTS = 3;

// "From the community" on the home page: the newest public posts (same first page as Explore)
export default function CommunitySection() {
  const {t} = useTranslation();
  const {data, isLoading, isError} = useQuery({
    queryKey: ['publicTrips', 1, ''],
    queryFn: () => tripsApi.listPublic(1),
  });
  if (isError) return null;

  const posts = (data?.items ?? []).slice(0, MAX_POSTS);

  return (
    <section aria-label={t('home.community')}>
      <SectionHeader title={t('home.community')} to={routes.Explore} />
      {isLoading && (
        <div className="grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map(i => (
            <div key={i} className="h-48 animate-pulse rounded-2xl bg-slate-200" />
          ))}
        </div>
      )}
      {!isLoading && posts.length === 0 && (
        <p className="card p-6 text-center text-sm text-slate-500">{t('home.communityEmpty')}</p>
      )}
      {posts.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-3">
          {posts.map(post => {
            const image = post.postImages?.[0];
            return (
              <Link
                key={post._id}
                to={routes.PublicTrip(post._id)}
                className="card group flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-md">
                {image && (
                  <img
                    src={image}
                    alt=""
                    loading="lazy"
                    className="aspect-[16/9] w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                )}
                <div className="flex flex-1 flex-col gap-1.5 p-4">
                  <span className="truncate font-semibold text-slate-900">{post.nameTrip || post.location}</span>
                  <span className="flex items-center gap-1 truncate text-sm text-slate-500">
                    <IoLocationOutline size={15} className="shrink-0 text-brand-600" />
                    {post.location}
                  </span>
                  {post.postContent && <p className="line-clamp-2 text-sm text-slate-600">{post.postContent}</p>}
                  <div className="mt-auto flex items-center gap-3 pt-2 text-xs text-slate-400">
                    {post.author && <span className="truncate font-medium text-slate-500">{post.author.fullname}</span>}
                    <span className="ml-auto flex items-center gap-1">
                      <IoHeartOutline size={14} />
                      {post.likesCount ?? 0}
                    </span>
                    <span className="flex items-center gap-1">
                      <IoChatbubbleOutline size={14} />
                      {post.commentsCount ?? 0}
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
