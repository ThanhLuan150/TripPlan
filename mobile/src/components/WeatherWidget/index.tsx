import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {Linking, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {TripDay} from '../../api';
import {useTripWeather} from '../../hooks/queries';
import {formatYmd, weatherErrorKey} from '../../lib/weather';
import {colors, radius} from '../../lib/theme';
import DayDetail from './DayDetail';
import Summary from './Summary';

// TRIP-005: the weather of the destination for each day of the trip, with the dates the weather provider really
// forecasts (a trip further away than that shows "no forecast yet" instead of made-up weather), a warning for the
// days with unfavourable weather, the weather at each place of a day, and the AI suggestion for a day.
export default function WeatherWidget({tripId, days, canEdit}: {tripId: string; days: TripDay[]; canEdit: boolean}) {
  const {t} = useTranslation();
  const {data, isLoading, isError, error, refetch, isFetching} = useTripWeather(tripId);
  const [openDay, setOpenDay] = useState<string | null>(null);

  const header = (
    <View style={styles.head}>
      <View style={styles.titleBox}>
        <Text style={styles.title}>{t('trips.weather.title')}</Text>
        {!!data?.location?.name && <Text style={styles.place}>{data.location.name}</Text>}
      </View>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('trips.weather.refresh')} disabled={isFetching} onPress={() => refetch()}>
        <Ionicons name="refresh-outline" size={20} color={colors.muted} />
      </TouchableOpacity>
    </View>
  );

  if (isLoading) {
    return (
      <View style={styles.card}>
        {header}
        <Text style={styles.muted}>{t('trips.weather.loading')}</Text>
      </View>
    );
  }
  if (isError || !data) {
    return (
      <View style={styles.card}>
        {header}
        <View style={styles.errorBox}>
          <Text style={styles.error}>{t(weatherErrorKey(error))}</Text>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('trips.weather.retry')} onPress={() => refetch()}>
            <Text style={styles.retry}>{t('trips.weather.retry')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }
  if (!data.available || !data.range) {
    return (
      <View style={styles.card}>
        {header}
        <Text style={styles.muted}>{t('trips.weather.noLocation')}</Text>
      </View>
    );
  }

  const withForecast = data.days.filter(day => day.status === 'forecast').length;
  return (
    <View style={styles.card}>
      {header}
      {/* the real forecast range: the provider does not know the weather further ahead */}
      <View style={styles.range}>
        <Text style={styles.rangeTitle}>{t('trips.weather.range', {from: formatYmd(data.range.from), to: formatYmd(data.range.to)})}</Text>
        <Text style={styles.rangeHint}>{t('trips.weather.rangeHint', {count: data.maxDays})}</Text>
      </View>
      {data.warningDays > 0 && (
        <View accessibilityRole="alert" style={styles.warning}>
          <Ionicons name="warning" size={18} color="#D97706" />
          <View style={styles.flex}>
            <Text style={styles.warningTitle}>{t('trips.weather.warnings', {count: data.warningDays})}</Text>
            <Text style={styles.warningHint}>{t('trips.weather.warningsHint')}</Text>
          </View>
        </View>
      )}
      {withForecast === 0 && data.days.length > 0 && <Text style={styles.muted}>{t('trips.weather.noneInRange')}</Text>}

      {data.days.map(day => {
        const open = openDay === day.dayId;
        const canOpen = day.status === 'forecast';
        return (
          <View key={day.dayId} testID={`weather-day-${day.dayId}`} style={[styles.day, !!day.warning && styles.dayWarned]}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t('trips.weather.day', {day: day.day})}
              accessibilityState={{disabled: !canOpen, expanded: canOpen ? open : undefined}}
              disabled={!canOpen}
              style={styles.dayHead}
              onPress={() => setOpenDay(open ? null : day.dayId)}>
              <View style={styles.dayLabel}>
                <Text style={styles.dayName}>{t('trips.weather.day', {day: day.day})}</Text>
                <Text style={styles.muted}>{formatYmd(day.date)}</Text>
              </View>
              <View style={styles.flex}>
                <Summary entry={day} />
              </View>
              {canOpen && <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.faint} />}
            </TouchableOpacity>
            {open && canOpen && <DayDetail tripId={tripId} day={day} tripDay={days.find(d => d._id === day.dayId)} canEdit={canEdit} />}
          </View>
        );
      })}

      <TouchableOpacity accessibilityRole="link" onPress={() => Linking.openURL(data.provider.url).catch(() => undefined)}>
        <Text style={styles.source}>
          {t('trips.weather.source', {provider: data.provider.name})}
          {data.fetchedAt ? ` · ${t('trips.weather.updated', {time: new Date(data.fetchedAt).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})})}` : ''}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {marginTop: 8, padding: 14, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, gap: 8},
  head: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8},
  titleBox: {flex: 1},
  title: {fontSize: 16, fontWeight: '700', color: colors.text},
  place: {fontSize: 12, color: colors.muted},
  flex: {flex: 1},
  muted: {color: colors.muted, fontSize: 12},
  errorBox: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: 10, borderRadius: radius.sm, backgroundColor: '#FFF1F2'},
  error: {flex: 1, color: colors.error, fontSize: 13},
  retry: {color: colors.primaryDark, fontWeight: '700'},
  range: {padding: 10, borderRadius: radius.sm, backgroundColor: '#F0F9FF'},
  rangeTitle: {fontSize: 12, fontWeight: '700', color: '#0C4A6E'},
  rangeHint: {fontSize: 12, color: '#0C4A6E', marginTop: 2},
  warning: {flexDirection: 'row', gap: 8, padding: 10, borderRadius: radius.sm, backgroundColor: '#FFFBEB'},
  warningTitle: {fontWeight: '700', color: '#78350F'},
  warningHint: {fontSize: 12, color: '#78350F'},
  day: {borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, padding: 10},
  dayWarned: {borderColor: '#FDE68A'},
  dayHead: {flexDirection: 'row', alignItems: 'center', gap: 10},
  dayLabel: {width: 78},
  dayName: {fontWeight: '700', color: colors.text},
  source: {fontSize: 11, color: colors.faint, textDecorationLine: 'underline'},
});
