import {useTranslation} from 'react-i18next';
import {StyleSheet, Text, View} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {WeatherDay} from '../../api';
import {conditionIcon, formatTemp} from '../../lib/weather';
import {colors} from '../../lib/theme';

// Weather indicator on a day of the itinerary: the condition and the highest temperature, and a warning mark when the
// day is unfavourable. Shows nothing when the provider has no forecast for the day.
export default function WeatherBadge({day}: {day?: WeatherDay}) {
  const {t} = useTranslation();
  if (!day || day.status !== 'forecast' || !day.forecast) {return null;}
  const label = t(`trips.weather.condition.${day.forecast.condition}`);
  const warned = day.warning;
  const tint = warned ? (warned.level === 'severe' ? colors.error : '#B45309') : '#0369A1';
  return (
    <View
      testID={`weather-badge-${day.dayId}`}
      accessibilityLabel={t('trips.weather.badge', {condition: label, temp: formatTemp(day.forecast.tempMax)})}
      style={[styles.badge, warned ? (warned.level === 'severe' ? styles.severe : styles.caution) : styles.fine]}>
      <Ionicons name={conditionIcon(day.forecast.condition)} size={14} color={tint} />
      <Text style={[styles.text, {color: tint}]}>{formatTemp(day.forecast.tempMax)}</Text>
      {warned && <Ionicons name="warning" size={13} color={tint} />}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {flexDirection: 'row', alignItems: 'center', gap: 3, alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 12, marginTop: 4},
  fine: {backgroundColor: '#E0F2FE'},
  caution: {backgroundColor: '#FEF3C7'},
  severe: {backgroundColor: '#FFE4E6'},
  text: {fontSize: 12, fontWeight: '700'},
});
