import {useTranslation} from 'react-i18next';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {useQuery} from '@tanstack/react-query';
import {TripDay, WeatherDay, tripsApi} from '../../api';
import {WEATHER_STALE_MS, queryKeys} from '../../hooks/queries';
import {weatherErrorKey} from '../../lib/weather';
import {colors, radius} from '../../lib/theme';
import Suggestion from './Suggestion';
import Summary from './Summary';

// The weather of each place of ONE day (each at its own position), and the AI suggestion for that day.
export default function DayDetail({tripId, day, tripDay, canEdit}: {tripId: string; day: WeatherDay; tripDay?: TripDay; canEdit: boolean}) {
  const {t} = useTranslation();
  const query = useQuery({
    queryKey: queryKeys.tripDayWeather(tripId, day.dayId),
    queryFn: () => tripsApi.dayWeather(tripId, day.dayId),
    staleTime: WEATHER_STALE_MS,
    retry: false,
  });
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{t('trips.weather.places.title')}</Text>
      {query.isLoading && <Text style={styles.muted}>{t('trips.weather.loading')}</Text>}
      {query.isError && (
        <View style={styles.errorRow}>
          <Text style={styles.error}>{t(weatherErrorKey(query.error))}</Text>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('trips.weather.retry')} onPress={() => query.refetch()}>
            <Text style={styles.retry}>{t('trips.weather.retry')}</Text>
          </TouchableOpacity>
        </View>
      )}
      {query.data && query.data.places.length === 0 && <Text style={styles.muted}>{t('trips.weather.places.empty')}</Text>}
      {query.data?.places.map(place => (
        <View key={place.challengeId} testID={`weather-place-${place.challengeId}`} style={styles.place}>
          <Text style={styles.placeName}>{place.name}</Text>
          <Summary entry={place} />
        </View>
      ))}
      {canEdit && <Suggestion tripId={tripId} day={day} tripDay={tripDay} />}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {marginTop: 8, gap: 6, padding: 10, borderRadius: radius.sm, backgroundColor: colors.surface},
  label: {fontSize: 11, fontWeight: '700', letterSpacing: 0.5, color: colors.muted, textTransform: 'uppercase'},
  muted: {color: colors.muted, fontSize: 13},
  errorRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8},
  error: {flex: 1, color: colors.error, fontSize: 13},
  retry: {color: colors.primaryDark, fontWeight: '700'},
  place: {padding: 8, borderRadius: radius.sm, backgroundColor: '#fff', gap: 3},
  placeName: {fontWeight: '600', color: colors.text},
});
