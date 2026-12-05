import {useState} from 'react';
import {Link} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {IoCalendarOutline, IoChatbubbleOutline, IoLocationSharp, IoShareSocialOutline} from 'react-icons/io5';
import {routes} from '@/app/routes';
import Toast from '@/components/ui/Toast';
import {addCommas, formatDate, timeAgo} from '@/lib/date';
import {intlLocale} from '@/lib/i18n';
import type {PostAudience, PublicTripCard} from '../types';
import AudienceDialog, {AudienceIcon} from './AudiencePicker';
import PostMenu from './PostMenu';
import CommentSection from './CommentSection';
import type {ReactionCounts} from '../reactions';
import LikeButton from './LikeButton';
import ReactionSummary from './ReactionSummary';
import SaveButton from './SaveButton';

// the introduction is cut here with a "See more" (like a long Facebook post)
const SEE_MORE_FROM = 180;

// Round photo of the author, or the first letter of the name on a colour.
function Avatar({name, image}: {name: string; image?: string}) {
  return image ? (
    <img src={image} alt="" className="size-10 shrink-0 rounded-full object-cover ring-1 ring-slate-200" />
  ) : (
    <span
      aria-hidden
      className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-100 text-base font-semibold text-brand-700"
    >
      {name.charAt(0).toUpperCase() || 'A'}
    </span>
  );
}

// The photos of a post as on Facebook: one big, two side by side, or one big with the others in a row; the
// ones beyond the fifth are not shown. Every photo opens the post.
function PhotoGrid({photos, href}: {photos: string[]; href: string}) {
  const cell = (url: string, className: string) => (
    <Link key={url} to={href} className={`block overflow-hidden bg-slate-100 ${className}`}>
      <img src={url} alt="" loading="lazy" className="size-full object-cover" />
    </Link>
  );
  if (photos.length === 1) {
    return <div className="max-h-[560px] overflow-hidden">{cell(photos[0], 'max-h-[560px]')}</div>;
  }
  if (photos.length === 2) {
    return <div className="grid grid-cols-2 gap-0.5">{photos.map(url => cell(url, 'aspect-square'))}</div>;
  }
  return (
    <div className="grid gap-0.5">
      {cell(photos[0], 'aspect-[16/10]')}
      <div
        className={`grid gap-0.5 ${photos.length === 3 ? 'grid-cols-2' : photos.length === 4 ? 'grid-cols-3' : 'grid-cols-4'}`}
      >
        {photos.slice(1).map(url => cell(url, 'aspect-square'))}
      </div>
    </div>
  );
}

// One post of the feed, laid out like a Facebook post: who posted it and when, the introduction, the
// trip as a big picture, the number of likes, and a row of actions (Like, Save, Share).
export default function PostCard({item}: {item: PublicTripCard}) {
  const {t, i18n} = useTranslation();
  const [likes, setLikes] = useState(item.likesCount ?? 0);
  const [counts, setCounts] = useState<ReactionCounts>(item.reactions ?? {});
  const [expanded, setExpanded] = useState(false);
  const [comments, setComments] = useState(item.commentsCount ?? 0);
  const [showComments, setShowComments] = useState(false);
  const [audience, setAudience] = useState<PostAudience>(item.postAudience ?? 'public');
  const [pickAudience, setPickAudience] = useState(false);
  const [removed, setRemoved] = useState(false);

  const name = item.author?.fullname ?? t('trips.postCard.anonymous');
  const when = timeAgo(item.postedAt, intlLocale(i18n.language));
  const content = item.postContent ?? '';
  const long = content.length > SEE_MORE_FROM;
  const cost = (item.transportCostTotal ?? 0) + (item.foodCostTotal ?? 0) + (item.otherCostTotal ?? 0);
  const postPath = routes.PublicTrip(item._id);
  const photos = (item.postImages ?? []).slice(0, 5);

  const share = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${postPath}`);
      Toast.show({type: 'success', text1: t('trips.postCard.linkCopied')});
    } catch {
      Toast.show({
        type: 'error',
        text1: t('common.failed'),
        text2: t('trips.postCard.copyFailed'),
      });
    }
  };

  // the globe: the owner taps it to change who sees the post, like Facebook
  const audienceIcon = item.mine ? (
    <button
      type="button"
      aria-label={t('trips.postMenu.audience')}
      title={t('trips.postMenu.audience')}
      onClick={() => setPickAudience(true)}
      className="rounded p-0.5 hover:bg-slate-100">
      <AudienceIcon audience={audience} />
    </button>
  ) : (
    <AudienceIcon audience={audience} />
  );
  const avatar = <Avatar name={name} image={item.author?.image} />;

  if (removed) {
    return null;
  }

  return (
    <article className="overflow-hidden rounded-lg bg-white shadow-[0_1px_2px_rgba(0,0,0,0.2)]">
      <header className="flex items-center px-4 pt-3">
        <div className="flex min-w-0 items-center gap-3">
          {item.author ? (
            <Link to={routes.UserProfile(item.author.id)} aria-hidden tabIndex={-1} className="hover:opacity-90">
              {avatar}
            </Link>
          ) : (
            avatar
          )}
          <span className="min-w-0">
            {item.author ? (
              <Link to={routes.UserProfile(item.author.id)} className="block truncate text-[15px] font-semibold text-slate-900 hover:underline">
                {name}
              </Link>
            ) : (
              <span className="block truncate text-[15px] font-semibold text-slate-900">{name}</span>
            )}
            <span className="flex items-center gap-1 text-xs text-slate-500">
              {when && <time dateTime={item.postedAt}>{when}</time>}
              {when && <span aria-hidden>·</span>}
              {audienceIcon}
            </span>
          </span>
        </div>
        <PostMenu item={item} audience={audience} onAudience={setAudience} onRemoved={() => setRemoved(true)} />
      </header>
      {pickAudience && <AudienceDialog tripId={item._id} current={audience} onClose={() => setPickAudience(false)} onChanged={setAudience} />}

      {content && (
        <p className="px-4 pt-3 text-[15px] leading-relaxed whitespace-pre-line text-slate-800">
          {long && !expanded ? `${content.slice(0, SEE_MORE_FROM).trimEnd()}… ` : content}
          {long && !expanded && (
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="font-semibold text-slate-500 hover:underline"
            >
              {t('trips.postCard.seeMore')}
            </button>
          )}
        </p>
      )}

      {photos.length > 0 ? (
        <div className="mt-3">
          <PhotoGrid photos={photos} href={postPath} />
          <Link
            to={postPath}
            className="flex items-center gap-3 bg-slate-100 px-4 py-2.5 hover:bg-slate-200/70"
            aria-label={item.nameTrip ?? item.location}
          >
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1 text-xs text-slate-500 uppercase">
                <IoLocationSharp size={12} className="shrink-0" />
                <span className="truncate">{item.location}</span>
              </span>
              <span className="block truncate font-semibold text-slate-900">{item.nameTrip ?? item.location}</span>
              <span className="block truncate text-xs text-slate-500">
                {`${formatDate(item.startDate)} - ${formatDate(item.endDate)} · ${t('trips.explore.cost', {amount: addCommas(cost)})}`}
              </span>
            </span>
          </Link>
        </div>
      ) : (
        <Link to={postPath} className="group mt-3 block" aria-label={item.nameTrip ?? item.location}>
          <div className="relative aspect-[4/3] sm:aspect-[16/10] bg-gradient-to-br from-brand-300 to-brand-700">
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent transition group-hover:from-black/80" />
            <div className="absolute inset-x-0 bottom-0 space-y-1 p-4 text-white">
              <p className="flex items-center gap-1 text-sm font-medium text-white/90">
                <IoLocationSharp size={16} className="shrink-0" />
                <span className="truncate">{item.location}</span>
              </p>
              <p className="truncate text-xl font-bold">{item.nameTrip ?? item.location}</p>
              <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/85">
                <span className="flex items-center gap-1.5">
                  <IoCalendarOutline size={14} />
                  {`${formatDate(item.startDate)} - ${formatDate(item.endDate)}`}
                </span>
                <span>{t('trips.explore.cost', {amount: addCommas(cost)})}</span>
              </p>
            </div>
          </div>
        </Link>
      )}

      <div className="flex items-center gap-1.5 px-4 py-2.5 text-[15px] text-slate-500">
        <ReactionSummary tripId={item._id} counts={counts} total={likes} />
        {comments > 0 && (
          <button type="button" onClick={() => setShowComments(true)} className="ml-auto hover:underline">
            {t('trips.postCard.comments', {count: comments})}
          </button>
        )}
      </div>

      <div className="mx-3 flex gap-1 border-t border-slate-200 py-1">
        <LikeButton
          tripId={item._id}
          liked={item.liked}
          likesCount={item.likesCount}
          reaction={item.reaction}
          variant="bar"
          onChange={state => {
            setLikes(state.likesCount);
            setCounts(state.reactions);
          }}
        />
        <button
          type="button"
          aria-expanded={showComments}
          onClick={() => setShowComments(shown => !shown)}
          className="flex min-w-0 flex-1 items-center justify-center gap-1 rounded-lg px-1 py-2 text-[13px] whitespace-nowrap sm:gap-2 sm:px-3 sm:text-sm font-semibold text-slate-600 transition hover:bg-slate-100"
        >
          <IoChatbubbleOutline size={18} />
          {t('trips.postCard.comment')}
        </button>
        <SaveButton tripId={item._id} saved={item.saved} variant="bar" />
        <button
          type="button"
          onClick={share}
          className="flex min-w-0 flex-1 items-center justify-center gap-1 rounded-lg px-1 py-2 text-[13px] whitespace-nowrap sm:gap-2 sm:px-3 sm:text-sm font-semibold text-slate-600 transition hover:bg-slate-100"
        >
          <IoShareSocialOutline size={18} />
          {t('trips.postCard.share')}
        </button>
      </div>
      {showComments && <CommentSection tripId={item._id} onCount={setComments} />}
    </article>
  );
}
