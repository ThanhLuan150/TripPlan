import {useTranslation} from 'react-i18next';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {Trip} from '../../api';
import {formatDate} from '../../lib/date';
import {colors, radius, shadow} from '../../lib/theme';

interface Props {
  trips: Trip[];
  onOpen: (id: string) => void;
  onCreate: () => void;
}

// "Your trips" on the home screen: the plans to continue, or an invitation to create the first one.
export default function MyTripsPreview({trips, onOpen, onCreate}: Props) {
  const {t, i18n} = useTranslation();
  if (!trips.length) {
    return (
      <TouchableOpacity
        style={[styles.empty, shadow]}
        activeOpacity={0.85}
        onPress={onCreate}>
        <View style={styles.plus}>
          <Ionicons name="add" size={24} color={colors.primaryDark} />
        </View>
        <View style={styles.texts}>
          <Text style={styles.title}>{t('home.myTripsEmptyTitle')}</Text>
          <Text style={styles.hint}>{t('home.myTripsEmptyText')}</Text>
        </View>
      </TouchableOpacity>
    );
  }
  return (
    <View style={styles.list}>
      {trips.map(trip => (
        <TouchableOpacity
          key={trip._id}
          style={[styles.card, shadow]}
          activeOpacity={0.85}
          onPress={() => onOpen(trip._id)}>
          <Text numberOfLines={1} style={styles.title}>
            {trip.nameTrip}
          </Text>
          <View style={styles.place}>
            <Ionicons name="location-outline" size={15} color={colors.primary} />
            <Text numberOfLines={1} style={styles.hint}>
              {trip.location}
            </Text>
          </View>
          <Text style={styles.dates}>
            {formatDate(trip.startDate, i18n.language)} –{' '}
            {formatDate(trip.endDate, i18n.language)}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {gap: 10},
  card: {
    backgroundColor: '#fff',
    borderRadius: radius.lg,
    padding: 14,
    gap: 4,
    marginBottom: 4,
  },
  empty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#fff',
    borderRadius: radius.lg,
    padding: 16,
    marginBottom: 4,
  },
  plus: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.tint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: {flex: 1},
  title: {color: colors.text, fontSize: 15, fontWeight: '700'},
  place: {flexDirection: 'row', alignItems: 'center', gap: 4},
  hint: {color: colors.muted, fontSize: 13, flexShrink: 1},
  dates: {color: colors.faint, fontSize: 12},
});
