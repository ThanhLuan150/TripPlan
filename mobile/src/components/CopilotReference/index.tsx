import {useTranslation} from 'react-i18next';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {CopilotReference as Reference} from '../../api';
import {colors} from '../../lib/theme';

interface Props {
  tripId: string;
  reference: Reference;
}

// A day or a place of the itinerary an answer relies on. Tap: the trip opens on that day; a place also has a
// button to the page of its destination.
export default function CopilotReference({tripId, reference}: Props) {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  const dayId = reference.type === 'day' ? reference.id : reference.dayId;
  const isDay = reference.type === 'day';
  const label = isDay
    ? t('copilot.reference.day', {number: reference.day, title: reference.label})
    : reference.label;

  return (
    <View style={styles.row} testID="copilot-reference">
      <TouchableOpacity
        accessibilityRole="link"
        accessibilityLabel={t(isDay ? 'copilot.reference.openDay' : 'copilot.reference.openActivity', {
          name: reference.label,
          day: reference.day,
        })}
        style={styles.chip}
        onPress={() => navigation.navigate('TripDetail', dayId ? {id: tripId, dayId} : {id: tripId})}>
        <Ionicons name={isDay ? 'calendar-outline' : 'pin-outline'} size={13} color={colors.primaryDeep} />
        <Text numberOfLines={1} style={styles.label}>
          {label}
        </Text>
        {!isDay && <Text style={styles.day}>{t('copilot.reference.dayShort', {number: reference.day})}</Text>}
      </TouchableOpacity>
      {!isDay && !!reference.destination && (
        <TouchableOpacity
          accessibilityRole="link"
          accessibilityLabel={t('copilot.reference.openDestination', {name: reference.destination})}
          hitSlop={6}
          style={styles.place}
          onPress={() => navigation.navigate('DestinationReviews', {destination: reference.destination})}>
          <Ionicons name="location-outline" size={15} color={colors.muted} />
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {flexDirection: 'row', alignItems: 'center', maxWidth: '100%'},
  chip: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#B8EFEA',
    backgroundColor: colors.tint,
  },
  label: {flexShrink: 1, color: colors.primaryDeep, fontSize: 12, fontWeight: '600'},
  day: {color: colors.primaryDark, fontSize: 11},
  place: {marginLeft: 2, padding: 4},
});
