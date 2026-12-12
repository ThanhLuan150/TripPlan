import {useState} from 'react';
import {Link, useNavigate, useSearchParams} from 'react-router-dom';
import {useQuery} from '@tanstack/react-query';
import {useTranslation} from 'react-i18next';
import {
  IoAdd,
  IoCalendarOutline,
  IoAlertCircleOutline,
  IoCopyOutline,
  IoHeart,
  IoHeartOutline,
  IoLocationSharp,
  IoMapOutline,
  IoRefresh,
  IoTrashOutline,
} from 'react-icons/io5';
import {routes} from '@/app/routes';
import ConfirmModal from '@/components/ui/ConfirmModal';
import Toast from '@/components/ui/Toast';
import {formatShortDate} from '@/lib/date';
import {images} from '../data/provinceImages';
import {useDeleteTrip, useDuplicateTrip, useFavoriteTrips, useToggleFavorite, useTrips} from '../hooks/useTrips';
import SharedWithMeList from '../components/SharedWithMeList';
import PendingInvitations from '../components/PendingInvitations';
import {INVITATION_COUNT_KEY} from '../invitationKeys';
import {tripsApi} from '../api/tripsApi';
import type {Trip} from '../types';

// Saved plans ("AddNewTrip" on mobile).
export default function TripListPage() {
  const {t} = useTranslation();
  const navigate = useNavigate();
  const [itemDelete, setItemDelete] = useState<Trip | null>(null);
  const {data: result, isFetching, isLoading, refetch} = useTrips();
  const deleteTrip = useDeleteTrip();
  const duplicateTrip = useDuplicateTrip();
  const favorites = useFavoriteTrips();
  const toggleFavorite = useToggleFavorite();
  const [params] = useSearchParams();
  const [tab, setTab] = useState<'all' | 'favorites' | 'shared' | 'invitations'>(
    params.get('tab') === 'invitations' ? 'invitations' : 'all',
  );
  // badge on the invitations tab (TRIP-002)
  const invitationCount = useQuery({queryKey: INVITATION_COUNT_KEY, queryFn: tripsApi.myInvitationCount}).data ?? 0;

  // Inverted FlatList on mobile: newest plan first
  const allTrips = (result ?? [])
    .filter(item => item.status === 'active')
    .slice()
    .reverse();
  const favoriteIds = new Set((favorites.data ?? []).map(item => item._id));
  const showFavorites = tab === 'favorites';
  // Favorites come from the server, newest favorite first (deleted trips are already left out)
  const trips = showFavorites ? (favorites.data ?? []).filter(item => item.status === 'active') : allTrips;
  const loading = showFavorites ? favorites.isLoading : isLoading;
  const loaded = showFavorites ? favorites.data !== undefined : result !== undefined;
  const failed = showFavorites && favorites.isError;
  const fetching = showFavorites ? favorites.isFetching : isFetching;
  const reload = () => (showFavorites ? favorites.refetch() : refetch());
  const setFavorite = (trip: Trip, favorite: boolean) =>
    toggleFavorite.mutate(
      {trip, favorite},
      {
        onError: () =>
          Toast.show({
            type: 'error',
            text1: t('common.failed'),
            text2: t('trips.list.favoriteFailed'),
          }),
      },
    );
  const duplicate = (trip: Trip) =>
    duplicateTrip.mutate(trip._id, {
      onSuccess: copy =>
        Toast.show({
          type: 'success',
          text1: t('trips.list.duplicateSuccess'),
          text2: t('trips.list.duplicateSuccessText', {name: copy.nameTrip}),
        }),
      onError: () =>
        Toast.show({
          type: 'error',
          text1: t('common.failed'),
          text2: t('trips.list.duplicateFailed'),
        }),
    });
  const open = (id: string) => navigate(routes.DetailTripScreen(id));

  return (
    <div className="space-y-6 px-4 pt-2 pb-6 md:px-6">
      <Link
        to={routes.TripPlanChoose}
        className="group flex items-center gap-4 rounded-2xl border-2 border-dashed border-brand-300 bg-brand-50/60 p-5 transition hover:border-brand-500 hover:bg-brand-50">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-brand-500 text-white shadow-lift transition group-hover:scale-105">
          <IoAdd size={28} />
        </span>
        <div>
          <p className="font-semibold text-slate-900">{t('trips.list.add')}</p>
          <p className="text-sm text-slate-500">{t('trips.list.addHint')}</p>
        </div>
      </Link>

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-slate-900">
          {t('trips.list.title')}
          {loaded && !failed && <span className="ml-1.5 font-medium text-slate-400">({trips.length})</span>}
        </h2>
        <button
          type="button"
          className="btn btn-ghost px-3 py-2 text-brand-600"
          onClick={() => reload()}
          disabled={fetching}>
          <IoRefresh size={18} className={fetching ? 'animate-spin' : ''} />
          {t('common.refresh')}
        </button>
      </div>

      <div role="tablist" className="flex gap-2">
        {(['all', 'favorites', 'shared', 'invitations'] as const).map(key => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
              tab === key ? 'bg-brand-500 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}>
            {t(
              key === 'all'
                ? 'trips.list.tabAll'
                : key === 'favorites'
                  ? 'trips.list.tabFavorites'
                  : key === 'shared'
                    ? 'trips.list.tabShared'
                    : 'trips.list.tabInvitations',
            )}
            {key === 'invitations' && invitationCount > 0 && (
              <span
                aria-label={String(invitationCount)}
                className="ml-1.5 inline-grid min-w-5 place-items-center rounded-full bg-rose-500 px-1.5 text-xs text-white">
                {invitationCount}
              </span>
            )}
          </button>
        ))}
      </div>

      {tab === 'shared' && <SharedWithMeList />}
      {tab === 'invitations' && <PendingInvitations />}

      {tab !== 'shared' && tab !== 'invitations' && loading && (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map(i => (
            <li key={i} className="card animate-pulse overflow-hidden">
              <div className="h-32 bg-slate-200" />
              <div className="space-y-2 p-4">
                <div className="h-4 w-2/3 rounded bg-slate-200" />
                <div className="h-3 w-1/3 rounded bg-slate-100" />
              </div>
            </li>
          ))}
        </ul>
      )}

      {tab !== 'shared' && tab !== 'invitations' && failed && (
        <div role="alert" className="card flex flex-col items-center gap-3 p-10 text-center">
          <IoAlertCircleOutline size={40} className="text-rose-400" />
          <p className="font-medium text-slate-700">{t('trips.list.favoritesError')}</p>
          <button type="button" className="btn btn-ghost text-brand-600" onClick={() => reload()}>
            {t('common.retry')}
          </button>
        </div>
      )}

      {tab !== 'shared' && tab !== 'invitations' && loaded && !failed && trips.length === 0 && (
        <div className="card flex flex-col items-center gap-2 p-10 text-center">
          {showFavorites ? (
            <IoHeartOutline size={40} className="text-slate-300" />
          ) : (
            <IoMapOutline size={40} className="text-slate-300" />
          )}
          <p className="font-medium text-slate-700">
            {t(showFavorites ? 'trips.list.favoritesEmptyTitle' : 'trips.list.emptyTitle')}
          </p>
          <p className="text-sm text-slate-500">
            {t(showFavorites ? 'trips.list.favoritesEmptyText' : 'trips.list.emptyText')}
          </p>
        </div>
      )}

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tab !== 'shared' && tab !== 'invitations' &&
          !failed &&
          trips.map((item, index) => (
            <li key={item._id ?? item.nameTrip + index}>
              <div
                role="link"
                tabIndex={0}
                onClick={() => open(item._id)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    open(item._id);
                  }
                }}
                className="card group relative cursor-pointer overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg">
                <div className="relative h-32 bg-gradient-to-br from-brand-300 to-brand-700">
                  {images[item.location] && (
                    <img
                      src={images[item.location]}
                      alt=""
                      loading="lazy"
                      onError={e => (e.currentTarget.style.display = 'none')}
                      className="absolute inset-0 size-full object-cover transition duration-500 group-hover:scale-105"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                  <span className="absolute bottom-3 left-3 flex max-w-[80%] items-center gap-1 text-sm font-semibold text-white">
                    <IoLocationSharp size={16} className="shrink-0" />
                    <span className="truncate">{item.location}</span>
                  </span>
                </div>
                <button
                  type="button"
                  aria-label={t(favoriteIds.has(item._id) ? 'trips.list.unfavoriteLabel' : 'trips.list.favoriteLabel', {
                    name: item.nameTrip,
                  })}
                  aria-pressed={favoriteIds.has(item._id)}
                  title={t(favoriteIds.has(item._id) ? 'trips.list.unfavorite' : 'trips.list.favorite')}
                  onClick={e => {
                    e.stopPropagation();
                    setFavorite(item, !favoriteIds.has(item._id));
                  }}
                  className="absolute top-2 left-2 grid size-9 place-items-center rounded-full bg-white/90 text-slate-600 backdrop-blur transition hover:bg-white hover:text-rose-500">
                  {favoriteIds.has(item._id) ? (
                    <IoHeart size={18} className="text-rose-500" />
                  ) : (
                    <IoHeartOutline size={18} />
                  )}
                </button>
                <button
                  type="button"
                  aria-label={t('trips.list.duplicateLabel', {
                    name: item.nameTrip,
                  })}
                  title={t('trips.list.duplicate')}
                  disabled={duplicateTrip.isPending}
                  onClick={e => {
                    e.stopPropagation();
                    duplicate(item);
                  }}
                  className="absolute top-2 right-12 grid size-9 place-items-center rounded-full bg-white/90 text-slate-600 backdrop-blur transition hover:bg-white hover:text-brand-600 disabled:opacity-60">
                  <IoCopyOutline size={18} />
                </button>
                <button
                  type="button"
                  aria-label={t('trips.list.deleteLabel', {
                    name: item.nameTrip,
                  })}
                  title={t('trips.list.delete')}
                  onClick={e => {
                    e.stopPropagation();
                    setItemDelete(item);
                  }}
                  className="absolute top-2 right-2 grid size-9 place-items-center rounded-full bg-white/90 text-slate-600 backdrop-blur transition hover:bg-white hover:text-rose-600">
                  <IoTrashOutline size={18} />
                </button>
                <div className="p-4">
                  <p className="line-clamp-2 font-semibold text-slate-900">{item.nameTrip}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
                    <IoCalendarOutline size={15} />
                    {`${formatShortDate(item.startDate)} - ${formatShortDate(item.endDate)}`}
                  </p>
                </div>
              </div>
            </li>
          ))}
      </ul>

      <ConfirmModal
        visible={itemDelete !== null}
        title={t('trips.list.deleteTitle')}
        confirmText={t('common.delete')}
        danger
        onCancel={() => setItemDelete(null)}
        onConfirm={() => {
          if (itemDelete) {
            deleteTrip.mutate(itemDelete._id, {
              onError: () =>
                Toast.show({
                  type: 'error',
                  text1: t('common.failed'),
                  text2: t('trips.list.deleteFailed'),
                }),
            });
          }
          setItemDelete(null);
        }}>
        <p className="text-center text-sm text-slate-600">
          {t('trips.list.deleteConfirm', {name: itemDelete?.nameTrip ?? ''})}
        </p>
      </ConfirmModal>
    </div>
  );
}
