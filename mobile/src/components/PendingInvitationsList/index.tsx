import {useTranslation} from 'react-i18next';
import {ActivityIndicator, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {useQueryClient} from '@tanstack/react-query';
import {MyInvitation, tripsApi} from '../../api';
import {queryKeys, useMyInvitations} from '../../hooks/queries';
import {useApiMutation} from '../../hooks/useApiMutation';
import {alert} from '../../lib/alert';
import {apiBody, errorText} from '../../lib/apiClient';
import {colors, radius} from '../../lib/theme';
import EmptyState from '../EmptyState';
import ErrorText from '../ErrorText';
import {PersonAvatar, RoleBadge} from '../TripMembersModal';

// server error code -> text key
export const ANSWER_ERRORS: Record<string, string> = {
  INVITATION_EXPIRED: 'trips.invitations.errors.expired',
  INVITATION_NOT_PENDING: 'trips.invitations.errors.notPending',
  INVITATION_NOT_FOUND: 'trips.invitations.errors.notPending',
  TRIP_NOT_FOUND: 'trips.invitations.errors.tripGone',
  MEMBER_LIMIT: 'trips.invitations.errors.limit',
  ALREADY_MEMBER: 'trips.invitations.errors.notPending',
};

// Invitations to other people's trips that wait for an answer (TRIP-002): accept (become a member with the
// invited permission) or decline. The backend checks that it is the user's own, still pending and not expired.
export default function PendingInvitationsList() {
  const {t, i18n} = useTranslation();
  const qc = useQueryClient();
  const invitations = useMyInvitations();
  const refresh = () => {
    qc.invalidateQueries({queryKey: queryKeys.myInvitations});
    qc.invalidateQueries({queryKey: queryKeys.myInvitationCount});
    qc.invalidateQueries({queryKey: queryKeys.sharedWithMe});
  };
  const onError = (e: unknown) => {
    const key = ANSWER_ERRORS[apiBody<{code?: string}>(e)?.code ?? ''];
    alert.error(t('common.failed'), key ? t(key) : errorText(e));
    // it may be gone for good (expired, revoked): do not keep showing it
    refresh();
  };
  const accept = useApiMutation((item: MyInvitation) => tripsApi.acceptInvitation(item.id), {
    onSuccess: (_data, item) => {
      alert.success(t('common.success'), t('trips.invitations.accepted', {trip: item.trip.nameTrip}));
      refresh();
    },
    onError,
  });
  const decline = useApiMutation((item: MyInvitation) => tripsApi.declineInvitation(item.id), {
    onSuccess: () => {
      alert.success(t('common.success'), t('trips.invitations.declined'));
      refresh();
    },
    onError,
  });
  const busy = accept.isPending || decline.isPending;

  if (invitations.isLoading) {
    return <ActivityIndicator size={30} color={colors.primary} style={styles.loading} />;
  }
  if (invitations.isError) {
    return <ErrorText message={t('trips.invitations.error')} />;
  }
  const items = invitations.data ?? [];
  if (!items.length) {
    return <EmptyState icon="mail-open-outline" text={t('trips.invitations.emptyText')} />;
  }
  return (
    <View style={styles.list}>
      {items.map(item => {
        const inviter =
          item.inviter?.fullname || item.inviter?.username || t('profile.activity.someone');
        return (
          <View key={item.id} style={styles.card}>
            <View style={styles.head}>
              <PersonAvatar name={inviter} image={item.inviter?.image} />
              <Text style={styles.from}>{t('trips.invitations.from', {name: inviter})}</Text>
              <RoleBadge role={item.role} />
            </View>
            <Text style={styles.name} numberOfLines={2}>
              {item.trip.nameTrip}
            </Text>
            <Text style={styles.sub}>
              <Ionicons name="location-outline" size={12} /> {item.trip.location}
            </Text>
            <Text style={styles.sub}>
              {t('trips.invitations.expires', {
                date: new Date(item.expiresAt).toLocaleDateString(i18n.language),
              })}
            </Text>
            <View style={styles.actions}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={t('trips.invitations.accept')}
                disabled={busy}
                style={[styles.accept, busy && styles.disabled]}
                onPress={() => accept.mutate(item)}>
                <Text style={styles.acceptText}>{t('trips.invitations.accept')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={t('trips.invitations.decline')}
                disabled={busy}
                style={[styles.decline, busy && styles.disabled]}
                onPress={() => decline.mutate(item)}>
                <Text style={styles.declineText}>{t('trips.invitations.decline')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  loading: {marginTop: 30},
  list: {gap: 10, marginTop: 12, paddingBottom: 110},
  card: {padding: 14, borderRadius: radius.md, backgroundColor: colors.surface, gap: 4},
  head: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8},
  from: {flex: 1, color: colors.body, fontSize: 13},
  name: {color: colors.text, fontWeight: '700', fontSize: 15},
  sub: {color: colors.body, fontSize: 12},
  actions: {flexDirection: 'row', gap: 10, marginTop: 8},
  accept: {
    flex: 1,
    height: 42,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  acceptText: {color: '#fff', fontWeight: '700'},
  decline: {
    flex: 1,
    height: 42,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  declineText: {color: colors.primary, fontWeight: '700'},
  disabled: {opacity: 0.5},
});
