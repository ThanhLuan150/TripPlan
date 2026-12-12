import {useEffect, useState} from 'react';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {useTranslation} from 'react-i18next';
import {
  IoClose,
  IoCreateOutline,
  IoEyeOutline,
  IoPeopleOutline,
  IoPersonRemoveOutline,
  IoTimeOutline,
} from 'react-icons/io5';
import ConfirmModal from '@/components/ui/ConfirmModal';
import DropdownSelect from '@/components/ui/DropdownSelect';
import Spinner from '@/components/ui/Spinner';
import Toast from '@/components/ui/Toast';
import {apiBody, connectionErrorKey} from '@/lib/apiClient';
import {tripsApi} from '../api/tripsApi';
import type {InvitationStatus, MemberRole, TripInvitation, TripMember, TripRole} from '../types';

// The role of a person on a trip: a clear badge so VIEW (read only) and EDIT (can change the plan) never look alike.
export function RoleBadge({role}: {role: TripRole}) {
  const {t} = useTranslation();
  const style =
    role === 'owner'
      ? 'bg-amber-100 text-amber-800'
      : role === 'edit'
        ? 'bg-emerald-100 text-emerald-700'
        : 'bg-slate-100 text-slate-600';
  const Icon = role === 'view' ? IoEyeOutline : IoCreateOutline;
  return (
    <span
      data-role={role}
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${style}`}>
      <Icon size={12} />
      {t(`trips.members.role.${role}`)}
    </span>
  );
}

// server error code -> text key (the backend always sends a code for the cases a person can fix)
const INVITE_ERRORS: Record<string, string> = {
  USER_NOT_FOUND: 'trips.members.errors.notFound',
  ALREADY_MEMBER: 'trips.members.errors.already',
  ALREADY_INVITED: 'trips.members.errors.alreadyInvited',
  MEMBER_LIMIT: 'trips.members.errors.limit',
  CANNOT_INVITE_OWNER: 'trips.members.errors.owner',
  IDENTIFIER_REQUIRED: 'trips.members.errors.required',
};

const initials = (name: string) => (name.trim()[0] ?? '?').toUpperCase();

export function Avatar({name, image}: {name: string; image: string}) {
  return image ? (
    <img src={image} alt="" className="size-9 shrink-0 rounded-full object-cover" />
  ) : (
    <span
      aria-hidden
      className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700">
      {initials(name)}
    </span>
  );
}

// Status of an invitation: pending / accepted / declined / revoked / expired
export function InvitationStatusBadge({status}: {status: InvitationStatus}) {
  const {t} = useTranslation();
  const style = {
    pending: 'bg-sky-100 text-sky-700',
    accepted: 'bg-emerald-100 text-emerald-700',
    declined: 'bg-rose-100 text-rose-700',
    revoked: 'bg-slate-100 text-slate-600',
    expired: 'bg-amber-100 text-amber-800',
  }[status];
  return (
    <span
      data-status={status}
      className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-semibold ${style}`}>
      {t(`trips.members.invitations.status.${status}`)}
    </span>
  );
}

// Invitations sent for this trip with their status (owner only); a pending one can be revoked.
function Invitations({
  invitations,
  onRevoke,
}: {
  invitations: {isLoading: boolean; isError: boolean; data?: TripInvitation[]; refetch: () => unknown};
  onRevoke: (item: TripInvitation) => void;
}) {
  const {t, i18n} = useTranslation();
  const items = invitations.data ?? [];
  return (
    <section aria-label={t('trips.members.invitations.title')} className="space-y-2">
      <h3 className="text-sm font-semibold text-slate-900">{t('trips.members.invitations.title')}</h3>
      {invitations.isLoading && (
        <div className="grid place-items-center py-4">
          <Spinner size={22} />
        </div>
      )}
      {invitations.isError && (
        <div className="space-y-2 text-center">
          <p className="text-sm text-slate-600">{t('trips.members.invitations.loadFailed')}</p>
          <button type="button" className="btn btn-outline" onClick={() => invitations.refetch()}>
            {t('common.retry')}
          </button>
        </div>
      )}
      {!invitations.isLoading && !invitations.isError && !items.length && (
        <p className="text-sm text-slate-500">{t('trips.members.invitations.empty')}</p>
      )}
      {!!items.length && (
        <ul className="divide-y divide-slate-100">
          {items.map(item => {
            const name = item.invitee.fullname || item.invitee.username;
            return (
              <li key={item.id} data-invitation={item.id} className="flex items-center gap-3 py-2.5">
                <Avatar name={name} image={item.invitee.image} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-900">{name}</p>
                  <p className="truncate text-xs text-slate-500">
                    @{item.invitee.username}
                    {item.status === 'pending' &&
                      ` · ${t('trips.members.invitations.expires', {
                        date: new Date(item.expiresAt).toLocaleDateString(i18n.resolvedLanguage),
                      })}`}
                  </p>
                </div>
                <RoleBadge role={item.role} />
                <InvitationStatusBadge status={item.status} />
                {item.status === 'pending' && (
                  <button
                    type="button"
                    aria-label={t('trips.members.invitations.revokeLabel', {name})}
                    title={t('trips.members.invitations.revoke')}
                    onClick={() => onRevoke(item)}
                    className="grid size-9 shrink-0 place-items-center rounded-full text-slate-400 transition hover:bg-rose-50 hover:text-rose-600">
                    <IoClose size={18} />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function History({tripId}: {tripId: string}) {
  const {t, i18n} = useTranslation();
  const [page, setPage] = useState(1);
  const history = useQuery({
    queryKey: ['tripHistory', tripId, page],
    queryFn: () => tripsApi.history(tripId, page),
  });
  const data = history.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  if (history.isLoading) {
    return (
      <div className="grid place-items-center py-8">
        <Spinner size={28} />
      </div>
    );
  }
  if (history.isError) {
    return (
      <div className="space-y-3 py-4 text-center">
        <p className="text-sm text-slate-600">{t('trips.members.history.loadFailed')}</p>
        <button type="button" className="btn btn-outline" onClick={() => history.refetch()}>
          {t('common.retry')}
        </button>
      </div>
    );
  }
  if (!data?.items.length) {
    return <p className="py-6 text-center text-sm text-slate-500">{t('trips.members.history.empty')}</p>;
  }
  return (
    <div className="space-y-3">
      <ul className="divide-y divide-slate-100" aria-label={t('trips.members.history.title')}>
        {data.items.map(item => {
          const name = item.actor?.fullname || t('trips.members.history.unknownActor');
          return (
            <li key={item.id} className="flex items-start gap-3 py-2.5">
              <Avatar name={name} image={item.actor?.image ?? ''} />
              <div className="min-w-0 flex-1">
                <p className="text-sm text-slate-800">
                  <span className="font-semibold">{name}</span> {t(`trips.members.history.action.${item.action}`)}
                </p>
                {item.summary && (
                  <p className="truncate text-xs text-slate-500" title={item.summary}>
                    {item.summary}
                  </p>
                )}
                <p className="mt-0.5 text-xs text-slate-400">
                  {new Date(item.createdAt).toLocaleString(i18n.resolvedLanguage)}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
      {pages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <button
            type="button"
            className="btn btn-ghost px-3 py-1.5"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}>
            {t('trips.members.history.prev')}
          </button>
          <span className="text-slate-500">{t('trips.members.history.page', {page, pages})}</span>
          <button
            type="button"
            className="btn btn-ghost px-3 py-1.5"
            disabled={page >= pages}
            onClick={() => setPage(page + 1)}>
            {t('trips.members.history.next')}
          </button>
        </div>
      )}
    </div>
  );
}

// People of a trip (TRIP-001). The owner invites people, changes VIEW / EDIT and revokes access and reads the change
// history; a member sees who is on the trip and may leave it. The backend checks every one of these again.
export default function TripMembersDialog({
  tripId,
  role,
  onClose,
  onLeft,
}: {
  tripId: string;
  role: TripRole;
  onClose: () => void;
  // a member left the trip: they cannot open it any more
  onLeft?: () => void;
}) {
  const {t, i18n} = useTranslation();
  const queryClient = useQueryClient();
  const isOwner = role === 'owner';
  const [tab, setTab] = useState<'members' | 'history'>('members');
  const [identifier, setIdentifier] = useState('');
  const [inviteRole, setInviteRole] = useState<MemberRole>('view');
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState<TripMember | null>(null);
  const [revoking, setRevoking] = useState<TripInvitation | null>(null);
  const [leaving, setLeaving] = useState(false);
  const queryKey = ['tripMembers', tripId];

  const members = useQuery({
    queryKey,
    queryFn: () => tripsApi.members(tripId),
  });
  const invitations = useQuery({
    queryKey: ['tripInvitations', tripId],
    queryFn: () => tripsApi.invitations(tripId),
    enabled: isOwner,
  });
  const refresh = () => {
    queryClient.invalidateQueries({queryKey});
    queryClient.invalidateQueries({queryKey: ['tripInvitations', tripId]});
    queryClient.invalidateQueries({queryKey: ['tripHistory', tripId]});
  };
  const fail = (key: string) => (e: unknown) =>
    Toast.show({
      type: 'error',
      text1: t('common.failed'),
      text2: t(connectionErrorKey(e) ?? key),
    });

  const invite = useMutation({
    mutationFn: () => tripsApi.inviteMember(tripId, identifier.trim(), inviteRole),
    onSuccess: () => {
      setIdentifier('');
      setError('');
      Toast.show({
        type: 'success',
        text1: t('common.success'),
        text2: t('trips.members.invited'),
      });
      refresh();
    },
    onError: e =>
      setError(
        t(
          INVITE_ERRORS[apiBody<{code?: string}>(e)?.code ?? ''] ??
            connectionErrorKey(e) ??
            'trips.members.errors.invite',
        ),
      ),
  });
  const changeRole = useMutation({
    mutationFn: ({userId, next}: {userId: string; next: MemberRole}) => tripsApi.changeMemberRole(tripId, userId, next),
    onSuccess: refresh,
    onError: fail('trips.members.errors.role'),
  });
  const revoke = useMutation({
    mutationFn: (invitationId: string) => tripsApi.revokeInvitation(tripId, invitationId),
    onSuccess: () => {
      Toast.show({type: 'success', text1: t('common.success'), text2: t('trips.members.invitations.revoked')});
      refresh();
    },
    onError: e => {
      fail('trips.members.errors.revoke')(e);
      // already answered meanwhile: show what really happened
      refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (userId: string) => tripsApi.removeMember(tripId, userId),
    onSuccess: (_data, userId) => {
      refresh();
      if (userId === members.data?.me && !isOwner) {
        queryClient.invalidateQueries({queryKey: ['sharedWithMe']});
        onLeft?.();
      }
    },
    onError: fail('trips.members.errors.remove'),
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !removing && !leaving && !revoking && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, removing, leaving, revoking]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim()) {
      setError(t('trips.members.errors.required'));
      return;
    }
    setError('');
    invite.mutate();
  };

  const roleOptions = (['view', 'edit'] as const).map(value => ({
    value,
    label: t(`trips.members.role.${value}`),
  }));
  const data = members.data;

  return (
    <div
      className="fixed inset-0 z-[900] grid place-items-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t('trips.members.title')}>
      <div className="absolute inset-0 animate-fade-in bg-slate-900/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative max-h-[90vh] w-full max-w-lg animate-pop-in overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
        <button
          type="button"
          aria-label={t('common.close')}
          onClick={onClose}
          className="absolute top-3 right-3 grid size-9 place-items-center rounded-full text-slate-500 hover:bg-slate-100">
          <IoClose size={20} />
        </button>
        <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
          <IoPeopleOutline size={20} className="text-brand-600" />
          {t('trips.members.title')}
        </h2>
        <p className="mt-1 flex items-center gap-2 text-xs text-slate-500">
          {t('trips.members.yourRole')} <RoleBadge role={role} />
        </p>

        {isOwner && (
          <div role="tablist" className="mt-4 flex gap-2">
            {(['members', 'history'] as const).map(key => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                  tab === key ? 'bg-brand-500 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}>
                {key === 'history' && <IoTimeOutline size={15} />}
                {t(`trips.members.tab.${key}`)}
              </button>
            ))}
          </div>
        )}

        {tab === 'history' && isOwner ? (
          <div className="mt-4">
            <History tripId={tripId} />
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {isOwner && (
              <form onSubmit={submit} className="space-y-2 rounded-2xl bg-slate-50 p-3" noValidate>
                <p className="text-sm font-semibold text-slate-900">{t('trips.members.inviteTitle')}</p>
                <input
                  value={identifier}
                  onChange={e => {
                    setIdentifier(e.target.value);
                    setError('');
                  }}
                  maxLength={120}
                  autoComplete="off"
                  aria-label={t('trips.members.identifier')}
                  aria-invalid={!!error}
                  placeholder={t('trips.members.identifierPlaceholder')}
                  className="field w-full"
                />
                <div className="flex items-start gap-2">
                  <DropdownSelect
                    className="min-w-0 flex-1"
                    label={t('trips.members.inviteRole')}
                    value={inviteRole}
                    options={roleOptions}
                    onChange={value => setInviteRole(value as MemberRole)}
                  />
                  <button type="submit" className="btn btn-primary shrink-0" disabled={invite.isPending}>
                    {t(invite.isPending ? 'trips.members.inviting' : 'trips.members.invite')}
                  </button>
                </div>
                <p className="text-xs text-slate-500">{t(`trips.members.roleHint.${inviteRole}`)}</p>
                {error && (
                  <p role="alert" className="text-sm text-rose-600">
                    {error}
                  </p>
                )}
              </form>
            )}

            {members.isLoading && (
              <div className="grid place-items-center py-8">
                <Spinner size={28} />
              </div>
            )}
            {members.isError && (
              <div className="space-y-3 text-center">
                <p className="text-sm text-slate-600">{t('trips.members.loadFailed')}</p>
                <button type="button" className="btn btn-outline" onClick={() => members.refetch()}>
                  {t('common.retry')}
                </button>
              </div>
            )}

            {data && (
              <ul className="divide-y divide-slate-100" aria-label={t('trips.members.list')}>
                <li className="flex items-center gap-3 py-2.5">
                  <Avatar name={data.owner.fullname} image={data.owner.image} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {data.owner.fullname || data.owner.username}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      @{data.owner.username} · {t('trips.members.creator')}
                    </p>
                  </div>
                  <RoleBadge role="owner" />
                </li>
                {data.members.map(member => (
                  <li key={member.id} className="flex items-center gap-3 py-2.5" data-member={member.id}>
                    <Avatar name={member.fullname} image={member.image} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {member.fullname || member.username}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        @{member.username}
                        {member.addedAt &&
                          ` · ${t('trips.members.joined', {date: new Date(member.addedAt).toLocaleDateString(i18n.resolvedLanguage)})}`}
                      </p>
                    </div>
                    {isOwner ? (
                      <>
                        <DropdownSelect
                          className="w-28 shrink-0"
                          menuClassName="right-0 w-36"
                          label={t('trips.members.changeRole', {
                            name: member.fullname || member.username,
                          })}
                          value={member.role}
                          options={roleOptions}
                          onChange={value =>
                            value !== member.role &&
                            changeRole.mutate({
                              userId: member.id,
                              next: value as MemberRole,
                            })
                          }
                        />
                        <button
                          type="button"
                          aria-label={t('trips.members.removeLabel', {
                            name: member.fullname || member.username,
                          })}
                          title={t('trips.members.remove')}
                          onClick={() => setRemoving(member)}
                          className="grid size-9 shrink-0 place-items-center rounded-full text-slate-400 transition hover:bg-rose-50 hover:text-rose-600">
                          <IoPersonRemoveOutline size={18} />
                        </button>
                      </>
                    ) : (
                      <RoleBadge role={member.role} />
                    )}
                  </li>
                ))}
                {!data.members.length && (
                  <li className="py-4 text-center text-sm text-slate-500">{t('trips.members.empty')}</li>
                )}
              </ul>
            )}

            {isOwner && <Invitations invitations={invitations} onRevoke={setRevoking} />}

            {!isOwner && data && (
              <button type="button" className="btn btn-outline w-full text-rose-600" onClick={() => setLeaving(true)}>
                {t('trips.members.leave')}
              </button>
            )}
          </div>
        )}
      </div>

      <ConfirmModal
        visible={removing !== null}
        title={t('trips.members.removeTitle', {
          name: removing?.fullname || removing?.username || '',
        })}
        confirmText={t('trips.members.remove')}
        danger
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (removing) {
            remove.mutate(removing.id);
          }
          setRemoving(null);
        }}>
        <p className="text-sm text-slate-600">{t('trips.members.removeText')}</p>
      </ConfirmModal>
      <ConfirmModal
        visible={revoking !== null}
        title={t('trips.members.invitations.revokeTitle', {
          name: revoking?.invitee.fullname || revoking?.invitee.username || '',
        })}
        confirmText={t('trips.members.invitations.revoke')}
        danger
        onCancel={() => setRevoking(null)}
        onConfirm={() => {
          if (revoking) {
            revoke.mutate(revoking.id);
          }
          setRevoking(null);
        }}>
        <p className="text-sm text-slate-600">{t('trips.members.invitations.revokeText')}</p>
      </ConfirmModal>
      <ConfirmModal
        visible={leaving}
        title={t('trips.members.leaveTitle')}
        confirmText={t('trips.members.leave')}
        danger
        onCancel={() => setLeaving(false)}
        onConfirm={() => {
          setLeaving(false);
          // the server only lets a member remove themself
          if (data?.me) {
            remove.mutate(data.me);
          }
        }}>
        <p className="text-sm text-slate-600">{t('trips.members.leaveText')}</p>
      </ConfirmModal>
    </div>
  );
}
