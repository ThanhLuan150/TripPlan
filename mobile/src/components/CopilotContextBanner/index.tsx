import {useTranslation} from 'react-i18next';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {CopilotTripContext} from '../../api';
import {formatDate} from '../../lib/date';
import {colors} from '../../lib/theme';

interface Props {
  context: CopilotTripContext;
  // the day the next question is about (null = the whole trip)
  date: string | null;
}

// What the assistant works from: the trip, its dates, how much of it is known, the day in focus, and what is
// NOT known (no live data). The place links to its destination page.
export default function CopilotContextBanner({context, date}: Props) {
  const {t, i18n} = useTranslation();
  const navigation = useNavigation<any>();
  const {trip, itinerary} = context;
  const activities = itinerary.days.reduce((sum, day) => sum + day.activities.length, 0);
  const day = date ? itinerary.days.find(item => item.date === date) : undefined;

  return (
    <View style={styles.box} accessibilityLabel={t('copilot.context.title')} testID="copilot-context">
      <View style={styles.row}>
        <TouchableOpacity
          accessibilityRole="link"
          onPress={() => navigation.navigate('TripDetail', {id: trip.id})}
          style={styles.flex}>
          <Text numberOfLines={1} style={styles.name}>
            {trip.name}
          </Text>
        </TouchableOpacity>
        {!!trip.location && (
          <TouchableOpacity
            accessibilityRole="link"
            accessibilityLabel={t('copilot.reference.openDestination', {name: trip.location})}
            style={styles.place}
            onPress={() => navigation.navigate('DestinationReviews', {destination: trip.location})}>
            <Ionicons name="location-outline" size={13} color={colors.primaryDark} />
            <Text numberOfLines={1} style={styles.placeText}>
              {trip.location}
            </Text>
          </TouchableOpacity>
        )}
      </View>
      <Text style={styles.line}>
        {!!trip.startDate && !!trip.endDate
          ? `${formatDate(trip.startDate, i18n.language)} - ${formatDate(trip.endDate, i18n.language)} · `
          : ''}
        {t('copilot.context.counts', {days: itinerary.days.length, activities})}
      </Text>
      <Text style={styles.line}>
        {t('copilot.context.focus')}{' '}
        <Text style={styles.focus}>
          {day
            ? t('copilot.context.day', {number: day.number, date: formatDate(day.date as string, i18n.language)})
            : t('copilot.wholeTrip')}
        </Text>
      </Text>
      {itinerary.omittedDays > 0 && (
        <Text style={styles.warn}>{t('copilot.context.omitted', {count: itinerary.omittedDays})}</Text>
      )}
      <Text style={styles.note}>{t('copilot.context.noLiveData')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    marginHorizontal: 16,
    marginTop: 6,
    padding: 10,
    gap: 2,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#B8EFEA',
    backgroundColor: colors.tint,
  },
  row: {flexDirection: 'row', alignItems: 'center', gap: 8},
  flex: {flex: 1},
  name: {color: colors.text, fontSize: 14, fontWeight: '700'},
  place: {flexDirection: 'row', alignItems: 'center', gap: 3, maxWidth: '45%'},
  placeText: {color: colors.primaryDark, fontSize: 12, fontWeight: '600'},
  line: {color: colors.body, fontSize: 12},
  focus: {fontWeight: '700', color: colors.primaryDeep},
  warn: {color: '#92400E', fontSize: 11},
  note: {color: colors.muted, fontSize: 11},
});
