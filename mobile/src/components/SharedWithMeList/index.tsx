import {useTranslation} from 'react-i18next';
import {ActivityIndicator, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {useNavigation} from '@react-navigation/native';
import {useSharedWithMe} from '../../hooks/queries';
import {colors, radius} from '../../lib/theme';
import EmptyState from '../EmptyState';
import ErrorText from '../ErrorText';
import {RoleBadge} from '../TripMembersModal';

// Trips other people shared with the user (TRIP-001), each with the user's role: VIEW or EDIT.
export default function SharedWithMeList() {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  const shared = useSharedWithMe();
  if (shared.isLoading) {
    return <ActivityIndicator size={30} color={colors.primary} style={styles.loading} />;
  }
  if (shared.isError) {
    return <ErrorText message={t('trips.members.sharedError')} />;
  }
  const items = shared.data ?? [];
  if (!items.length) {
    return <EmptyState icon="people-outline" text={t('trips.members.sharedEmpty')} />;
  }
  return (
    <View style={styles.list}>
      {items.map(item => (
        <TouchableOpacity
          key={item.id}
          accessibilityRole="button"
          accessibilityLabel={item.nameTrip}
          style={styles.card}
          onPress={() => navigation.navigate('TripDetail', {id: item.id})}>
          <View style={styles.cardText}>
            <Text style={styles.name} numberOfLines={2}>
              {item.nameTrip}
            </Text>
            <Text style={styles.sub}>
              <Ionicons name="location-outline" size={12} /> {item.location}
            </Text>
            {!!item.owner && (
              <Text style={styles.sub}>
                {t('trips.members.sharedBy', {name: item.owner.fullname || item.owner.username})}
              </Text>
            )}
          </View>
          <RoleBadge role={item.role} />
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  loading: {marginTop: 30},
  list: {gap: 10, marginTop: 12, paddingBottom: 110},
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  cardText: {flex: 1},
  name: {color: colors.text, fontWeight: '700', fontSize: 15},
  sub: {color: colors.body, fontSize: 12, marginTop: 2},
});
