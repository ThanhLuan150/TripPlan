import {Link} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import type {ReactNode} from 'react';
import {TYPE_ICONS} from '../typeIcons';
import {placeLink, postLink, tripLink, userLink} from '../links';
import type {GroupResult, PlaceHit, PostHit, SearchGroup, TripHit, UserHit} from '../types';

const Thumb = ({src, fallback}: {src?: string; fallback: ReactNode}) =>
  src ? (
    <img src={src} alt="" className="size-12 shrink-0 rounded-xl object-cover" />
  ) : (
    <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-slate-100 text-brand-600">{fallback}</span>
  );

const Row = ({to, children}: {to: string; children: ReactNode}) => (
  <li>
    <Link to={to} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
      {children}
    </Link>
  </li>
);

const Text = ({title, lines}: {title: string; lines: (string | undefined)[]}) => (
  <span className="min-w-0">
    <span className="block truncate text-[15px] font-semibold text-slate-900">{title}</span>
    {lines.filter(Boolean).map(line => (
      <span key={line} className="block truncate text-xs text-slate-500">
        {line}
      </span>
    ))}
  </span>
);

function TripRow({trip}: {trip: TripHit}) {
  const {t} = useTranslation();
  const Icon = TYPE_ICONS.trips;
  return (
    <Row to={tripLink(trip)}>
      <Thumb src={trip.imageUrl} fallback={<Icon size={22} />} />
      <Text
        title={trip.nameTrip}
        lines={[
          trip.location,
          trip.description,
          trip.role === 'owner' ? undefined : t(`search.role.${trip.role}`),
        ]}
      />
    </Row>
  );
}

function PostRow({post}: {post: PostHit}) {
  const {t} = useTranslation();
  const Icon = TYPE_ICONS.posts;
  return (
    <Row to={postLink(post)}>
      <Thumb src={post.image} fallback={<Icon size={22} />} />
      <Text
        title={post.nameTrip}
        lines={[
          [post.author?.fullname ?? t('search.unknownAuthor'), post.location].filter(Boolean).join(' · '),
          post.content,
        ]}
      />
    </Row>
  );
}

function UserRow({user}: {user: UserHit}) {
  const {t} = useTranslation();
  return (
    <Row to={userLink(user)}>
      {user.image ? (
        <img src={user.image} alt="" className="size-12 shrink-0 rounded-full object-cover" />
      ) : (
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-brand-100 font-semibold text-brand-700">
          {user.fullname.charAt(0).toUpperCase()}
        </span>
      )}
      <Text
        title={user.fullname}
        lines={[`@${user.username}`, user.following ? t('search.following') : t('search.points', {count: user.experience})]}
      />
    </Row>
  );
}

function PlaceRow({place}: {place: PlaceHit}) {
  const {t} = useTranslation();
  const Icon = TYPE_ICONS.places;
  return (
    <Row to={placeLink(place)}>
      <Thumb src={place.imageUrl} fallback={<Icon size={22} />} />
      <Text
        title={place.name}
        lines={[
          [t(`search.kinds.${place.kind}`, {defaultValue: t('search.kinds.place')}), place.city, place.country]
            .filter((part, index, all) => part && all.indexOf(part) === index)
            .join(' · '),
          place.tripName ? t('search.inTrip', {name: place.tripName}) : undefined,
        ]}
      />
    </Row>
  );
}

// One category of results: a heading with the total and the rows (or a "see all" link on the "all" tab).
export default function ResultGroup<G extends SearchGroup>({
  group,
  result,
  onSeeAll,
}: {
  group: G;
  result?: GroupResult<G>;
  onSeeAll?: () => void;
}) {
  const {t} = useTranslation();
  if (!result || result.total === 0) return null;
  const items = result.items as unknown[];
  return (
    <section aria-label={t(`search.types.${group}`)} className="card overflow-hidden">
      <div className="flex items-center justify-between px-4 pt-3 pb-1">
        <h2 className="text-lg font-bold text-slate-900">{t(`search.types.${group}`)}</h2>
        <span className="text-[13px] text-slate-500">{t('search.count', {count: result.total})}</span>
      </div>
      <ul>
        {group === 'trips' && (items as TripHit[]).map(item => <TripRow key={item.id} trip={item} />)}
        {group === 'posts' && (items as PostHit[]).map(item => <PostRow key={item.id} post={item} />)}
        {group === 'users' && (items as UserHit[]).map(item => <UserRow key={item.id} user={item} />)}
        {group === 'places' && (items as PlaceHit[]).map(item => <PlaceRow key={item.id} place={item} />)}
      </ul>
      {onSeeAll && result.total > result.items.length && (
        <button type="button" onClick={onSeeAll} className="w-full border-t border-slate-100 px-4 py-2.5 text-sm font-semibold text-brand-600 hover:bg-slate-50">
          {t('search.seeAll', {count: result.total})}
        </button>
      )}
    </section>
  );
}
