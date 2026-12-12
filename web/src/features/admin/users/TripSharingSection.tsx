import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {IoCloseCircleOutline, IoPersonRemoveOutline} from 'react-icons/io5';
import {InvitationStatusBadge, RoleBadge} from '@/features/trips/components/TripMembersDialog';
import type {TripInvitation, TripMember} from '@/features/trips/types';
import AdminConfirmDialog from '../components/AdminConfirmDialog';
import AdminRowAction from '../components/AdminRowAction';
import {useAdminFormat} from '../hooks/useAdminFormat';
import {useAdminToast} from '../hooks/useAdminToast';
import {
  useAdminTripHistory,
  useAdminTripInvitations,
  useAdminTripMembers,
  useRemoveTripMember,
  useRevokeTripInvitation,
} from '../hooks/useAdminData';

// Admin view of the people on a trip (TRIP-001): the owner, the members with their role (VIEW / EDIT),
// the latest changes, and removing a member (never the owner).
export default function TripSharingSection({tripId, canRemove}: {tripId: string; canRemove: boolean}) {
  const {t} = useTranslation();
  const format = useAdminFormat();
  const toast = useAdminToast();
  const members = useAdminTripMembers(tripId);
  const history = useAdminTripHistory(tripId);
  const invitations = useAdminTripInvitations(tripId);
  const remove = useRemoveTripMember();
  const revoke = useRevokeTripInvitation();
  const [toRevoke, setToRevoke] = useState<TripInvitation | null>(null);
  const [toRemove, setToRemove] = useState<TripMember | null>(null);
  const data = members.data;

  return (
    <section aria-label={t('admin.trips.sharing.title')} className="space-y-2">
      <h3 className="text-sm font-semibold text-slate-900">{t('admin.trips.sharing.title')}</h3>
      {members.isLoading && <p className="text-sm text-slate-500">{t('admin.trips.sharing.loading')}</p>}
      {members.isError && (
        <p role="alert" className="text-sm text-rose-700">
          {t('admin.trips.sharing.loadFailed')}
        </p>
      )}
      {data?.owner && (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          <li className="flex items-center gap-3 px-4 py-2.5">
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900">
              {data.owner.fullname || data.owner.username}{' '}
              <span className="text-xs text-slate-500">@{data.owner.username}</span>
            </span>
            <RoleBadge role="owner" />
          </li>
          {data.members.map(member => (
            <li key={member.id} className="flex items-center gap-3 px-4 py-2.5">
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900">
                {member.fullname || member.username} <span className="text-xs text-slate-500">@{member.username}</span>
              </span>
              <RoleBadge role={member.role} />
              {canRemove && (
                <AdminRowAction
                  danger
                  icon={IoPersonRemoveOutline}
                  label={t('admin.trips.sharing.removeItem', {
                    name: member.fullname || member.username,
                  })}
                  onClick={() => setToRemove(member)}
                />
              )}
            </li>
          ))}
          {!data.members.length && (
            <li className="px-4 py-2.5 text-sm text-slate-500">{t('admin.trips.sharing.none')}</li>
          )}
        </ul>
      )}
      {invitations.data && (
        <div className="space-y-1">
          <h4 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            {t('admin.trips.sharing.invitations')}
          </h4>
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {invitations.data.items.map(item => (
              <li key={item.id} className="flex items-center gap-3 px-4 py-2.5">
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900">
                  {item.invitee.fullname || item.invitee.username}{' '}
                  <span className="text-xs text-slate-500">@{item.invitee.username}</span>
                </span>
                <RoleBadge role={item.role} />
                <InvitationStatusBadge status={item.status} />
                {canRemove && item.status === 'pending' && (
                  <AdminRowAction
                    danger
                    icon={IoCloseCircleOutline}
                    label={t('admin.trips.sharing.revokeItem', {
                      name: item.invitee.fullname || item.invitee.username,
                    })}
                    onClick={() => setToRevoke(item)}
                  />
                )}
              </li>
            ))}
            {!invitations.data.items.length && (
              <li className="px-4 py-2.5 text-sm text-slate-500">{t('admin.trips.sharing.noInvitations')}</li>
            )}
          </ul>
        </div>
      )}
      {!!history.data?.items?.length && (
        <details className="rounded-lg border border-slate-200 px-4 py-2">
          <summary className="cursor-pointer text-sm font-medium text-slate-700">
            {t('admin.trips.sharing.history', {count: history.data!.total})}
          </summary>
          <ul className="mt-2 space-y-1.5 text-sm text-slate-600">
            {history.data!.items.map(item => (
              <li key={item.id}>
                <span className="font-medium text-slate-800">
                  {item.actor?.fullname || t('trips.members.history.unknownActor')}
                </span>{' '}
                {t(`trips.members.history.action.${item.action}`)}
                {item.summary ? ` · ${item.summary}` : ''}{' '}
                <span className="text-xs text-slate-400">{format.dateTime(item.createdAt)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      <AdminConfirmDialog
        open={!!toRemove}
        title={t('admin.trips.sharing.removeTitle')}
        description={t('admin.trips.sharing.removeText', {
          name: toRemove?.fullname || toRemove?.username,
        })}
        confirmLabel={t('admin.trips.sharing.remove')}
        onCancel={() => setToRemove(null)}
        onConfirm={() => {
          const member = toRemove!;
          setToRemove(null);
          remove.mutate(
            {id: tripId, userId: member.id},
            {
              onSuccess: () =>
                toast.done(
                  t('admin.trips.sharing.removed', {
                    name: member.fullname || member.username,
                  }),
                ),
              onError: error => toast.failed(error),
            },
          );
        }}
      />
      <AdminConfirmDialog
        open={!!toRevoke}
        title={t('admin.trips.sharing.revokeTitle')}
        description={t('admin.trips.sharing.revokeText', {
          name: toRevoke?.invitee.fullname || toRevoke?.invitee.username,
        })}
        confirmLabel={t('admin.trips.sharing.revoke')}
        onCancel={() => setToRevoke(null)}
        onConfirm={() => {
          const item = toRevoke!;
          setToRevoke(null);
          revoke.mutate(
            {id: tripId, invitationId: item.id},
            {
              onSuccess: () =>
                toast.done(
                  t('admin.trips.sharing.revoked', {
                    name: item.invitee.fullname || item.invitee.username,
                  }),
                ),
              onError: error => toast.failed(error),
            },
          );
        }}
      />
    </section>
  );
}
