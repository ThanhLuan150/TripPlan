import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {useQueryClient} from '@tanstack/react-query';
import {
  InvitationStatus,
  MemberRole,
  TripInvitation,
  TripMember,
  TripRole,
  tripsApi,
} from '../../api';
import {
  queryKeys,
  useTripHistory,
  useTripInvitations,
  useTripMembers,
} from '../../hooks/queries';
import {useApiMutation} from '../../hooks/useApiMutation';
import {alert} from '../../lib/alert';
import {apiBody, errorText} from '../../lib/apiClient';
import {colors, radius, shadow} from '../../lib/theme';
import ConfirmModal from '../ConfirmModal';
import DropdownInput from '../DropdownInput';
import FormInput from '../FormInput';

// Photo of a person, or the first letter of the name when there is none.
export function PersonAvatar({name, image}: {name: string; image?: string}) {
  return image ? (
    <Image source={{uri: image}} style={styles.avatar} />
  ) : (
    <View style={[styles.avatar, styles.avatarLetter]}>
      <Text style={styles.avatarText}>{name.trim().charAt(0).toUpperCase() || '?'}</Text>
    </View>
  );
}

// A clear badge so VIEW (read only) and EDIT (can change the plan) never look alike.
export function RoleBadge({role}: {role: TripRole}) {
  const {t} = useTranslation();
  return (
    <View
      accessibilityLabel={t(`trips.members.role.${role}`)}
      style={[styles.badge, role === 'edit' && styles.badgeEdit, role === 'owner' && styles.badgeOwner]}>
      <Ionicons
        name={role === 'view' ? 'eye-outline' : 'create-outline'}
        size={12}
        color={role === 'view' ? colors.body : role === 'edit' ? '#047857' : '#92400e'}
      />
      <Text
        style={[
          styles.badgeText,
          role === 'edit' && styles.badgeTextEdit,
          role === 'owner' && styles.badgeTextOwner,
        ]}>
        {t(`trips.members.role.${role}`)}
      </Text>
    </View>
  );
}

// server error code -> text key (the backend sends a code for the cases a person can fix)
export const INVITE_ERRORS: Record<string, string> = {
  USER_NOT_FOUND: 'trips.members.errors.notFound',
  ALREADY_MEMBER: 'trips.members.errors.already',
  ALREADY_INVITED: 'trips.members.errors.alreadyInvited',
  MEMBER_LIMIT: 'trips.members.errors.limit',
  CANNOT_INVITE_OWNER: 'trips.members.errors.owner',
  IDENTIFIER_REQUIRED: 'trips.members.errors.required',
};

const ROLES: MemberRole[] = ['view', 'edit'];

// Status of an invitation: pending / accepted / declined / revoked / expired
export function InvitationStatusBadge({status}: {status: InvitationStatus}) {
  const {t} = useTranslation();
  return (
    <View
      accessibilityLabel={t(`trips.members.invitations.status.${status}`)}
      style={[styles.badge, status === 'pending' && styles.badgeEdit, status === 'declined' && styles.badgeDanger]}>
      <Text style={styles.badgeText}>
        {t(`trips.members.invitations.status.${status}`)}
      </Text>
    </View>
  );
}

interface Props {
  tripId: string;
  role: TripRole;
  visible: boolean;
  onClose: () => void;
  // a member left the trip: they cannot open it any more
  onLeft?: () => void;
}

function History({tripId}: {tripId: string}) {
  const {t, i18n} = useTranslation();
  const [page, setPage] = useState(1);
  const history = useTripHistory(tripId, page, true);
  const data = history.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  if (history.isLoading) {
    return <ActivityIndicator color={colors.primary} style={styles.loading} />;
  }
  if (history.isError) {
    return <Text style={styles.hint}>{t('trips.members.history.loadFailed')}</Text>;
  }
  if (!data?.items.length) {
    return <Text style={styles.hint}>{t('trips.members.history.empty')}</Text>;
  }
  return (
    <View style={styles.list}>
      {data.items.map(item => (
        <View key={item.id} style={styles.row}>
          <View style={styles.rowText}>
            <Text style={styles.name}>
              {item.actor?.fullname || t('trips.members.history.unknownActor')}{' '}
              <Text style={styles.action}>
                {t(`trips.members.history.action.${item.action}`)}
              </Text>
            </Text>
            {!!item.summary && <Text style={styles.sub}>{item.summary}</Text>}
            <Text style={styles.time}>
              {new Date(item.createdAt).toLocaleString(i18n.language)}
            </Text>
          </View>
        </View>
      ))}
      {pages > 1 && (
        <View style={styles.pager}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('trips.members.history.prev')}
            disabled={page <= 1}
            onPress={() => setPage(page - 1)}>
            <Text style={[styles.link, page <= 1 && styles.disabled]}>
              {t('trips.members.history.prev')}
            </Text>
          </TouchableOpacity>
          <Text style={styles.sub}>
            {t('trips.members.history.page', {page, pages})}
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('trips.members.history.next')}
            disabled={page >= pages}
            onPress={() => setPage(page + 1)}>
            <Text style={[styles.link, page >= pages && styles.disabled]}>
              {t('trips.members.history.next')}
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

// People of a trip (TRIP-001). The owner invites people, changes VIEW / EDIT, revokes access and reads the
// change history; a member sees who is on the trip and may leave it. The backend checks every one again.
export default function TripMembersModal({
  tripId,
  role,
  visible,
  onClose,
  onLeft,
}: Props) {
  const {t, i18n} = useTranslation();
  const qc = useQueryClient();
  const isOwner = role === 'owner';
  const [tab, setTab] = useState<'members' | 'history'>('members');
  const [identifier, setIdentifier] = useState('');
  const [inviteRole, setInviteRole] = useState<MemberRole>('view');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [rolePicker, setRolePicker] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState<TripMember | null>(null);
  const [revoking, setRevoking] = useState<TripInvitation | null>(null);
  const [leaving, setLeaving] = useState(false);
  const members = useTripMembers(tripId, visible);
  const data = members.data;
  const invitations = useTripInvitations(tripId, visible && isOwner);

  const refresh = () => {
    qc.invalidateQueries({queryKey: queryKeys.tripMembers(tripId)});
    qc.invalidateQueries({queryKey: queryKeys.tripInvitations(tripId)});
    qc.invalidateQueries({queryKey: ['tripHistory', tripId]});
  };
  const label = (value: MemberRole) => t(`trips.members.role.${value}`);
  const roleOf = (text: string): MemberRole =>
    ROLES.find(r => label(r) === text) ?? 'view';

  const invite = useApiMutation(
    () => tripsApi.inviteMember(tripId, identifier.trim(), inviteRole),
    {
      onSuccess: () => {
        setIdentifier('');
        setError('');
        alert.success(t('common.success'), t('trips.members.invited'));
        refresh();
      },
      onError: e =>
        setError(
          t(
            INVITE_ERRORS[apiBody<{code?: string}>(e)?.code ?? ''] ??
              'trips.members.errors.invite',
          ),
        ),
    },
  );
  const changeRole = useApiMutation(
    ({userId, next}: {userId: string; next: MemberRole}) =>
      tripsApi.changeMemberRole(tripId, userId, next),
    {
      onSuccess: refresh,
      onError: e => alert.error(t('trips.members.errors.role'), errorText(e)),
    },
  );
  const revoke = useApiMutation(
    (invitationId: string) => tripsApi.revokeInvitation(tripId, invitationId),
    {
      onSuccess: () => {
        alert.success(t('common.success'), t('trips.members.invitations.revoked'));
        refresh();
      },
      onError: e => {
        alert.error(t('trips.members.errors.revoke'), errorText(e));
        // already answered meanwhile: show what really happened
        refresh();
      },
    },
  );
  const remove = useApiMutation(
    (userId: string) => tripsApi.removeMember(tripId, userId),
    {
      onSuccess: (_data, userId) => {
        refresh();
        if (!isOwner && userId === members.data?.me) {
          qc.invalidateQueries({queryKey: queryKeys.sharedWithMe});
          onLeft?.();
        }
      },
      onError: e => alert.error(t('trips.members.errors.remove'), errorText(e)),
    },
  );

  const submit = () => {
    if (!identifier.trim()) {
      setError(t('trips.members.errors.required'));
      return;
    }
    setError('');
    invite.mutate();
  };

  return (
    <Modal animationType="fade" transparent visible={visible} onRequestClose={onClose}>
      <Pressable onPress={onClose} style={styles.backdrop} />
      <View style={styles.center} pointerEvents="box-none">
        <View style={[styles.card, shadow]}>
          <Text style={styles.title}>{t('trips.members.title')}</Text>
          <View style={styles.yourRole}>
            <Text style={styles.hint}>{t('trips.members.yourRole')}</Text>
            <RoleBadge role={role} />
          </View>

          {isOwner && (
            <View style={styles.tabs}>
              {(['members', 'history'] as const).map(key => (
                <TouchableOpacity
                  key={key}
                  accessibilityRole="tab"
                  accessibilityState={{selected: tab === key}}
                  style={[styles.tab, tab === key && styles.tabOn]}
                  onPress={() => setTab(key)}>
                  <Text style={[styles.tabText, tab === key && styles.tabTextOn]}>
                    {t(`trips.members.tab.${key}`)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">
            {tab === 'history' && isOwner ? (
              <History tripId={tripId} />
            ) : (
              <View style={styles.list}>
                {isOwner && (
                  <View style={styles.invite}>
                    <Text style={styles.name}>{t('trips.members.inviteTitle')}</Text>
                    <FormInput
                      label={t('trips.members.identifier')}
                      value={identifier}
                      placeholder={t('trips.members.identifierPlaceholder')}
                      maxLength={120}
                      error={error}
                      onChangeText={text => {
                        setIdentifier(text);
                        setError('');
                      }}
                    />
                    <DropdownInput
                      value={label(inviteRole)}
                      placeholder={t('trips.members.inviteRole')}
                      open={inviteOpen}
                      editable={false}
                      icon="shield-checkmark-outline"
                      options={ROLES.map(label)}
                      onToggle={() => setInviteOpen(!inviteOpen)}
                      onPick={text => {
                        setInviteRole(roleOf(text));
                        setInviteOpen(false);
                      }}
                    />
                    <Text style={styles.hint}>
                      {t(`trips.members.roleHint.${inviteRole}`)}
                    </Text>
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={t('trips.members.invite')}
                      disabled={invite.isPending}
                      style={[styles.primary, invite.isPending && styles.disabled]}
                      onPress={submit}>
                      <Text style={styles.primaryText}>
                        {t(invite.isPending ? 'trips.members.inviting' : 'trips.members.invite')}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}

                {members.isLoading && (
                  <ActivityIndicator color={colors.primary} style={styles.loading} />
                )}
                {members.isError && (
                  <Text style={styles.hint}>{t('trips.members.loadFailed')}</Text>
                )}
                {data && (
                  <>
                    <View style={styles.row}>
                      <PersonAvatar
                        name={data.owner.fullname || data.owner.username}
                        image={data.owner.image}
                      />
                      <View style={styles.rowText}>
                        <Text style={styles.name}>
                          {data.owner.fullname || data.owner.username}
                        </Text>
                        <Text style={styles.sub}>
                          @{data.owner.username} · {t('trips.members.creator')}
                        </Text>
                      </View>
                      <RoleBadge role="owner" />
                    </View>
                    {data.members.map(member => (
                      <View key={member.id}>
                        <View style={styles.row}>
                          <PersonAvatar
                            name={member.fullname || member.username}
                            image={member.image}
                          />
                          <View style={styles.rowText}>
                            <Text style={styles.name}>
                              {member.fullname || member.username}
                            </Text>
                            <Text style={styles.sub}>
                              @{member.username}
                              {member.addedAt
                                ? ` · ${t('trips.members.joined', {date: new Date(member.addedAt).toLocaleDateString(i18n.language)})}`
                                : ''}
                            </Text>
                          </View>
                          {isOwner ? (
                            <>
                              <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel={t('trips.members.changeRole', {
                                  name: member.fullname || member.username,
                                })}
                                onPress={() =>
                                  setRolePicker(rolePicker === member.id ? null : member.id)
                                }>
                                <RoleBadge role={member.role} />
                              </TouchableOpacity>
                              <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel={t('trips.members.removeLabel', {
                                  name: member.fullname || member.username,
                                })}
                                onPress={() => setRemoving(member)}>
                                <Ionicons
                                  name="person-remove-outline"
                                  size={20}
                                  color={colors.danger}
                                />
                              </TouchableOpacity>
                            </>
                          ) : (
                            <RoleBadge role={member.role} />
                          )}
                        </View>
                        {isOwner && rolePicker === member.id && (
                          <DropdownInput
                            value={label(member.role)}
                            placeholder={t('trips.members.inviteRole')}
                            open
                            editable={false}
                            icon="shield-checkmark-outline"
                            options={ROLES.map(label)}
                            onToggle={() => setRolePicker(null)}
                            onPick={text => {
                              const next = roleOf(text);
                              setRolePicker(null);
                              if (next !== member.role) {
                                changeRole.mutate({userId: member.id, next});
                              }
                            }}
                          />
                        )}
                      </View>
                    ))}
                    {!data.members.length && (
                      <Text style={styles.hint}>{t('trips.members.empty')}</Text>
                    )}
                  </>
                )}

                {isOwner && (
                  <View style={styles.list}>
                    <Text style={styles.name}>{t('trips.members.invitations.title')}</Text>
                    {invitations.isLoading && (
                      <ActivityIndicator color={colors.primary} style={styles.loading} />
                    )}
                    {invitations.isError && (
                      <Text style={styles.hint}>
                        {t('trips.members.invitations.loadFailed')}
                      </Text>
                    )}
                    {invitations.data?.map(item => {
                      const name = item.invitee.fullname || item.invitee.username;
                      return (
                        <View key={item.id} style={styles.row}>
                          <PersonAvatar name={name} image={item.invitee.image} />
                          <View style={styles.rowText}>
                            <Text style={styles.name}>{name}</Text>
                            <Text style={styles.sub}>
                              @{item.invitee.username}
                              {item.status === 'pending'
                                ? ` · ${t('trips.members.invitations.expires', {date: new Date(item.expiresAt).toLocaleDateString(i18n.language)})}`
                                : ''}
                            </Text>
                          </View>
                          <RoleBadge role={item.role} />
                          <InvitationStatusBadge status={item.status} />
                          {item.status === 'pending' && (
                            <TouchableOpacity
                              accessibilityRole="button"
                              accessibilityLabel={t('trips.members.invitations.revokeLabel', {name})}
                              onPress={() => setRevoking(item)}>
                              <Ionicons name="close-circle-outline" size={22} color={colors.danger} />
                            </TouchableOpacity>
                          )}
                        </View>
                      );
                    })}
                    {invitations.data && !invitations.data.length && (
                      <Text style={styles.hint}>{t('trips.members.invitations.empty')}</Text>
                    )}
                  </View>
                )}

                {!isOwner && !!data && (
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={t('trips.members.leave')}
                    style={styles.leave}
                    onPress={() => setLeaving(true)}>
                    <Text style={styles.leaveText}>{t('trips.members.leave')}</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </ScrollView>

          <TouchableOpacity style={styles.close} onPress={onClose}>
            <Text style={styles.closeText}>{t('common.close')}</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ConfirmModal
        visible={removing !== null}
        title={t('trips.members.removeTitle', {
          name: removing?.fullname || removing?.username || '',
        })}
        confirmText={t('trips.members.remove')}
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (removing) {
            remove.mutate(removing.id);
          }
          setRemoving(null);
        }}>
        <Text style={styles.hint}>{t('trips.members.removeText')}</Text>
      </ConfirmModal>
      <ConfirmModal
        visible={revoking !== null}
        title={t('trips.members.invitations.revokeTitle', {
          name: revoking?.invitee.fullname || revoking?.invitee.username || '',
        })}
        confirmText={t('trips.members.invitations.revoke')}
        onCancel={() => setRevoking(null)}
        onConfirm={() => {
          if (revoking) {
            revoke.mutate(revoking.id);
          }
          setRevoking(null);
        }}>
        <Text style={styles.hint}>{t('trips.members.invitations.revokeText')}</Text>
      </ConfirmModal>
      <ConfirmModal
        visible={leaving}
        title={t('trips.members.leaveTitle')}
        confirmText={t('trips.members.leave')}
        onCancel={() => setLeaving(false)}
        onConfirm={() => {
          setLeaving(false);
          // the server only lets a member remove themself
          if (data?.me) {
            remove.mutate(data.me);
          }
        }}>
        <Text style={styles.hint}>{t('trips.members.leaveText')}</Text>
      </ConfirmModal>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15,23,42,0.5)',
  },
  center: {flex: 1, justifyContent: 'center', padding: 20},
  card: {
    backgroundColor: '#fff',
    padding: 20,
    borderRadius: radius.lg,
    gap: 10,
    maxHeight: '90%',
  },
  title: {color: colors.text, fontWeight: '700', fontSize: 18, textAlign: 'center'},
  yourRole: {flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center'},
  tabs: {flexDirection: 'row', gap: 8, justifyContent: 'center'},
  tab: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: colors.tint,
  },
  tabOn: {backgroundColor: colors.primary},
  tabText: {color: colors.primaryDark, fontWeight: '700'},
  tabTextOn: {color: '#fff'},
  scroll: {flexGrow: 0},
  list: {gap: 10},
  invite: {gap: 8, padding: 10, borderRadius: radius.md, backgroundColor: colors.surface},
  row: {flexDirection: 'row', alignItems: 'center', gap: 10},
  rowText: {flex: 1},
  avatar: {width: 36, height: 36, borderRadius: 18},
  avatarLetter: {backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center'},
  avatarText: {color: colors.primaryDark, fontWeight: '700'},
  name: {color: colors.text, fontWeight: '700'},
  action: {color: colors.body, fontWeight: '400'},
  sub: {color: colors.body, fontSize: 12},
  time: {color: colors.faint, fontSize: 11, marginTop: 2},
  hint: {color: colors.body, fontSize: 13},
  loading: {marginVertical: 16},
  pager: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  link: {color: colors.primary, fontWeight: '700'},
  disabled: {opacity: 0.5},
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#f1f5f9',
  },
  badgeEdit: {backgroundColor: '#d1fae5'},
  badgeOwner: {backgroundColor: '#fef3c7'},
  badgeDanger: {backgroundColor: '#ffe4e6'},
  badgeText: {fontSize: 12, fontWeight: '700', color: colors.body},
  badgeTextEdit: {color: '#047857'},
  badgeTextOwner: {color: '#92400e'},
  primary: {
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: {color: '#fff', fontWeight: '700'},
  leave: {
    height: 44,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: '#e11d48',
    alignItems: 'center',
    justifyContent: 'center',
  },
  leaveText: {color: '#e11d48', fontWeight: '700'},
  close: {
    height: 46,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: {color: colors.primary, fontWeight: '700'},
});
