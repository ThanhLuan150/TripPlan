import {useState} from 'react';
import {Link, useNavigate} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {
  IoAirplane,
  IoBookmark,
  IoChatbubbles,
  IoCompass,
  IoRestaurant,
  IoAccessibility,
  IoCamera,
  IoEarth,
  IoLanguage,
  IoSparkles,
  IoNotificationsOutline,
  IoTrophy,
} from 'react-icons/io5';
import {routes} from '@/app/routes';
import SectionHeader from '@/components/ui/SectionHeader';
import {useProfile} from '@/hooks/useProfile';
import {useRanking} from '@/features/ranking/hooks/useRanking';
import {useNotifications} from '@/features/profile/useNotifications';
import {useTrips} from '@/features/trips/hooks/useTrips';
import {useVideos} from '@/features/videos/useVideos';
import VideoCard from '@/features/videos/VideoCard';
import {useHomeContent} from '../useHomeContent';
import HomeSearch from '../components/HomeSearch';
import HeroSlider from '../components/HeroSlider';
import MyTripsSection from '../components/MyTripsSection';
import ForYouSection from '../components/ForYouSection';
import CommunitySection from '../components/CommunitySection';
import AboutSection from '../components/AboutSection';
// Notification badge: unread notifications, "9+" from ten
const badgeText = (count: number) => (count >= 10 ? '9+' : String(count));

const quickActions = [
  {to: routes.Chat, labelKey: 'home.quickChat', icon: IoChatbubbles, tone: 'bg-sky-50 text-sky-600'},
  {to: routes.TripPlanChoose, labelKey: 'home.quickPlan', icon: IoAirplane, tone: 'bg-brand-50 text-brand-600'},
  {to: routes.Ranking, labelKey: 'home.quickRanking', icon: IoTrophy, tone: 'bg-amber-50 text-amber-600'},
  {to: routes.Explore, labelKey: 'home.quickExplore', icon: IoCompass, tone: 'bg-violet-50 text-violet-600'},
  {to: routes.Recommend, labelKey: 'home.quickRecommend', icon: IoSparkles, tone: 'bg-rose-50 text-rose-600'},
  {to: routes.SavedPosts, labelKey: 'home.quickSaved', icon: IoBookmark, tone: 'bg-emerald-50 text-emerald-600'},
  {to: routes.FoodScreen, labelKey: 'home.quickFood', icon: IoRestaurant, tone: 'bg-orange-50 text-orange-600'},
  {to: routes.AccessibilityScreen, labelKey: 'home.quickAccessibility', icon: IoAccessibility, tone: 'bg-teal-50 text-teal-600'},
  {to: routes.LandmarkScreen, labelKey: 'home.quickLandmark', icon: IoCamera, tone: 'bg-rose-50 text-rose-600'},
  {to: routes.CulturalScreen, labelKey: 'home.quickCulture', icon: IoEarth, tone: 'bg-indigo-50 text-indigo-600'},
  {to: routes.LanguageCoach, labelKey: 'home.quickLanguage', icon: IoLanguage, tone: 'bg-fuchsia-50 text-fuchsia-600'},
];

const rankRing = ['ring-amber-400', 'ring-slate-300', 'ring-orange-300'];

// Photo of a ranked traveller; falls back to the first letter when it is missing or fails to load.
function RankAvatar({name, src, ring}: {name?: string; src?: string; ring: string}) {
  const [failed, setFailed] = useState(false);
  const box = `size-14 rounded-full ring-2 ${ring}`;
  // The backend's stock avatar (white silhouette touching the edges) is clipped by the round mask.
  const isStockAvatar = !!src && src.includes('avatar-trang-67');
  if (!src || failed || isStockAvatar) {
    return (
      <span className={`${box} grid place-items-center bg-brand-50 text-lg font-semibold text-brand-800`}>
        {(name ?? '').charAt(0).toUpperCase() || '?'}
      </span>
    );
  }
  return <img src={src} alt="" onError={() => setFailed(true)} className={`${box} bg-slate-100 object-cover object-top`} />;
}

export default function HomePage() {
  const {t} = useTranslation();
  const navigate = useNavigate();
  const {data: trips, isSuccess: tripsLoaded} = useTrips();
  const {user, name} = useProfile();
  const {data: ranks = [], isLoading: rankingLoading} = useRanking('highest');
  const {data: videos, isLoading: videosLoading} = useVideos(true);
  const {unread} = useNotifications();
  const {data: content, isLoading: contentLoading} = useHomeContent();
  const suggestions = content?.suggestions ?? [];

  return (
    <div className="space-y-8 px-4 py-5 md:px-6 md:py-8">
      {/* greeting */}
      <header className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm text-slate-500">{t('home.hello')}</p>
          <h1 className="truncate text-xl font-bold text-slate-900 md:text-2xl">
            {name || t('home.you')} 👋
          </h1>
        </div>
        <Link
          to={routes.Notification}
          aria-label={t('home.notifications')}
          className="relative grid size-11 place-items-center rounded-full bg-white text-slate-700 shadow-soft ring-1 ring-slate-100 transition hover:text-brand-600">
          <IoNotificationsOutline size={22} />
          {unread > 0 && (
            <span
              aria-label={t('home.unread', {count: unread})}
              className="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-slate-50">
              {badgeText(unread)}
            </span>
          )}
        </Link>
        {user?.image && (
          <Link to={routes.Profile} aria-label={t('nav.account')} className="md:hidden">
            <img
              src={user.image}
              alt=""
              className="size-11 rounded-full object-cover shadow-soft ring-2 ring-white"
            />
          </Link>
        )}
      </header>

      <HomeSearch />

      <HeroSlider banners={content?.banners ?? []} loading={contentLoading} />

      {/* quick actions */}
      <div className="grid grid-cols-3 gap-3">
        {quickActions.map(({to, labelKey, icon: Icon, tone}) => (
          <Link
            key={labelKey}
            to={to}
            className="card flex flex-col items-center gap-2 px-2 py-4 text-center transition hover:-translate-y-0.5 hover:shadow-md sm:flex-row sm:px-4 sm:text-left">
            <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${tone}`}>
              <Icon size={22} />
            </span>
            <span className="text-xs font-semibold text-slate-800 sm:text-sm">{t(labelKey)}</span>
          </Link>
        ))}
      </div>

      {/* a new user (no plan yet) learns what the site does before anything else */}
      {tripsLoaded && !trips?.length && <AboutSection />}

      <MyTripsSection />

      <ForYouSection />

      <section>
        <SectionHeader title={t('home.suggestions')} />
        <div className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 after:w-1 after:shrink-0 after:content-[''] md:mx-0 md:px-0 md:after:hidden">
          {contentLoading &&
            [0, 1, 2].map(i => (
              <div key={i} className="aspect-[4/3] w-56 shrink-0 animate-pulse rounded-2xl bg-slate-200 md:w-64" />
            ))}
          {suggestions.map(item => (
            <button
              key={item.id}
              type="button"
              disabled={!item.location}
              onClick={() => navigate(routes.TripPlanChoose, {state: {location: item.location}})}
              aria-label={item.location ? t('home.planFor', {place: item.title || item.location}) : item.title}
              className="group relative aspect-[4/3] w-56 shrink-0 snap-start overflow-hidden rounded-2xl bg-slate-200 text-left shadow-soft md:w-64">
              <img
                src={item.imageUrl}
                alt=""
                loading="lazy"
                className="size-full object-cover transition duration-500 group-hover:scale-105"
              />
              {item.title && (
                <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/70 to-transparent p-3 pt-8 text-sm font-semibold text-white">
                  {item.title}
                </span>
              )}
            </button>
          ))}
        </div>
        {!contentLoading && suggestions.length === 0 && (
          <p className="card p-6 text-center text-sm text-slate-500">{t('home.suggestionsEmpty')}</p>
        )}
      </section>

      <CommunitySection />

      <section>
        <SectionHeader title={t('home.videos')} to={routes.VideoTravel} />
        <div className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 after:w-1 after:shrink-0 after:content-[''] md:mx-0 md:px-0 md:after:hidden">
          {videosLoading &&
            [0, 1, 2, 3].map(i => <div key={i} className="aspect-[9/16] w-32 shrink-0 animate-pulse rounded-2xl bg-slate-200 md:w-40" />)}
          {videos?.map(item => (
            <VideoCard key={item.id} video={item} compact />
          ))}
        </div>
        {!videosLoading && !videos?.length && (
          <p className="card p-6 text-center text-sm text-slate-500">{t('home.videosEmpty')}</p>
        )}
      </section>

      <section>
        <SectionHeader title={t('home.rankingTitle')} to={routes.Ranking} />
        <div className="card p-4">
          {rankingLoading && (
            <div className="flex gap-4">
              {[0, 1, 2, 3, 4].map(i => (
                <div key={i} className="flex animate-pulse flex-col items-center gap-2">
                  <div className="size-14 rounded-full bg-slate-200" />
                  <div className="h-2.5 w-12 rounded bg-slate-100" />
                </div>
              ))}
            </div>
          )}
          {!rankingLoading && ranks.length === 0 && (
            <p className="py-4 text-center text-sm text-slate-500">{t('home.rankingEmpty')}</p>
          )}
          <div className="no-scrollbar flex gap-4 overflow-x-auto px-1 pt-2 pb-1">
            {ranks.map((item, index) => {
              const itemClass = 'flex w-24 shrink-0 flex-col items-center gap-1.5 text-center';
              const content = (
                <>
                  <div className="relative">
                    <RankAvatar
                      name={item.fullname}
                      src={item.image}
                      ring={rankRing[index] ?? 'ring-slate-100'}
                    />
                    <span className="absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full bg-slate-900 text-[10px] font-bold text-white ring-2 ring-white">
                      {index + 1}
                    </span>
                  </div>
                  <span
                    title={item.fullname}
                    className="w-full truncate text-xs font-medium text-slate-700">
                    {item.fullname}
                  </span>
                </>
              );
              // avatar and name together open the public profile
              return item._id ? (
                <Link key={item._id} to={routes.UserProfile(item._id)} className={itemClass}>
                  {content}
                </Link>
              ) : (
                <div key={index} className={itemClass}>
                  {content}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {tripsLoaded && !!trips?.length && <AboutSection />}
    </div>
  );
}
