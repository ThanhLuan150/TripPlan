import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {useTranslation} from 'react-i18next';
import {IoAlertCircleOutline, IoCalendarOutline, IoCheckmark, IoClose, IoLocationSharp, IoMailOpenOutline} from 'react-icons/io5';
import Toast from '@/components/ui/Toast';
import {apiBody, connectionErrorKey} from '@/lib/apiClient';
import {formatShortDate} from '@/lib/date';
import {tripsApi} from '../api/tripsApi';
import type {MyInvitation} from '../types';
import {INVITATION_COUNT_KEY, INVITATIONS_KEY} from '../invitationKeys';
import {Avatar, RoleBadge} from './TripMembersDialog';


// server error code -> text key
const ANSWER_ERRORS: Record<string, string> = {
  INVITATION_EXPIRED: 'trips.invitations.errors.expired',
  INVITATION_NOT_PENDING: 'trips.invitations.errors.notPending',
  INVITATION_NOT_FOUND: 'trips.invitations.errors.notPending',
  TRIP_NOT_FOUND: 'trips.invitations.errors.tripGone',
  MEMBER_LIMIT: 'trips.invitations.errors.limit',
  ALREADY_MEMBER: 'trips.invitations.errors.notPending',
};

// Invitations to other people's trips that wait for an answer (TRIP-002): accept (become a member with the invited
// permission) or decline. The backend checks that the invitation is yours, still pending and not expired.
export default function PendingInvitations() {
  const {t, i18n} = useTranslation();
  const queryClient = useQueryClient();
  const invitations = useQuery({queryKey: INVITATIONS_KEY, queryFn: tripsApi.myInvitations, refetchOnMount: 'always'});

  const refresh = () => {
    queryClient.invalidateQueries({queryKey: INVITATIONS_KEY});
    queryClient.invalidateQueries({queryKey: INVITATION_COUNT_KEY});
    queryClient.invalidateQueries({queryKey: ['sharedWithMe']});
  };
  const onError = (e: unknown) => {
    Toast.show({
      type: 'error',
      text1: t('common.failed'),
      text2: t(
        ANSWER_ERRORS[apiBody<{code?: string}>(e)?.code ?? ''] ??
          connectionErrorKey(e) ??
          'trips.invitations.errors.generic',
      ),
    });
    // the invitation may be gone for good (expired, revoked): the list must not keep showing it
    refresh();
  };
  const accept = useMutation({
    mutationFn: (item: MyInvitation) => tripsApi.acceptInvitation(item.id),
    onSuccess: (_data, item) => {
      Toast.show({
        type: 'success',
        text1: t('common.success'),
        text2: t('trips.invitations.accepted', {trip: item.trip.nameTrip}),
      });
      refresh();
    },
    onError,
  });
  const decline = useMutation({
    mutationFn: (item: MyInvitation) => tripsApi.declineInvitation(item.id),
    onSuccess: () => {
      Toast.show({type: 'success', text1: t('common.success'), text2: t('trips.invitations.declined')});
      refresh();
    },
    onError,
  });
  const busy = accept.isPending || decline.isPending;

  if (invitations.isLoading) {
    return <div className="card h-28 animate-pulse bg-slate-100" />;
  }
  if (invitations.isError) {
    return (
      <div role="alert" className="card flex flex-col items-center gap-3 p-10 text-center">
        <IoAlertCircleOutline size={40} className="text-rose-400" />
        <p className="font-medium text-slate-700">{t('trips.invitations.error')}</p>
        <button type="button" className="btn btn-ghost text-brand-600" onClick={() => invitations.refetch()}>
          {t('common.retry')}
        </button>
      </div>
    );
  }
  const items = invitations.data ?? [];
  if (!items.length) {
    return (
      <div className="card flex flex-col items-center gap-2 p-10 text-center">
        <IoMailOpenOutline size={40} className="text-slate-300" />
        <p className="font-medium text-slate-700">{t('trips.invitations.emptyTitle')}</p>
        <p className="text-sm text-slate-500">{t('trips.invitations.emptyText')}</p>
      </div>
    );
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2" aria-label={t('trips.invitations.title')}>
      {items.map(item => {
        const inviter = item.inviter?.fullname || item.inviter?.username || t('profile.activity.someone');
        return (
          <li key={item.id} data-invitation={item.id} className="card space-y-3 p-4">
            <div className="flex items-center gap-3">
              <Avatar name={inviter} image={item.inviter?.image ?? ''} />
              <p className="min-w-0 flex-1 truncate text-sm text-slate-700">
                {t('trips.invitations.from', {name: inviter})}
              </p>
              <RoleBadge role={item.role} />
            </div>
            <div>
              <p className="line-clamp-2 font-semibold text-slate-900">{item.trip.nameTrip}</p>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
                <IoLocationSharp size={15} />
                <span className="truncate">{item.trip.location}</span>
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
                <IoCalendarOutline size={15} />
                {`${formatShortDate(item.trip.startDate)} - ${formatShortDate(item.trip.endDate)}`}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {t('trips.invitations.expires', {date: new Date(item.expiresAt).toLocaleDateString(i18n.resolvedLanguage)})}
              </p>
            </div>
            <div className="flex gap-2">
              <button type="button" className="btn btn-primary flex-1" disabled={busy} onClick={() => accept.mutate(item)}>
                <IoCheckmark size={18} />
                {t('trips.invitations.accept')}
              </button>
              <button type="button" className="btn btn-outline flex-1" disabled={busy} onClick={() => decline.mutate(item)}>
                <IoClose size={18} />
                {t('trips.invitations.decline')}
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
