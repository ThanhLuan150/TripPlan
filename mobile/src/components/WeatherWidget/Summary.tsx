import {useTranslation} from 'react-i18next';
import {StyleSheet, Text, View} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {WeatherEntry} from '../../api';
import {conditionIcon, formatTempRange, formatYmd, statusKey} from '../../lib/weather';
import {colors} from '../../lib/theme';

// What the forecast says about one date (a day of the trip or one place), or why there is none.
export default function Summary({entry}: {entry: WeatherEntry}) {
  const {t} = useTranslation();
  const {forecast, warning} = entry;
  if (entry.status !== 'forecast' || !forecast) {
    return <Text style={styles.muted}>{t(statusKey(entry), {date: formatYmd(entry.availableFrom)})}</Text>;
  }
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Ionicons name={conditionIcon(forecast.condition)} size={18} color="#0284C7" />
        <Text style={styles.condition}>{t(`trips.weather.condition.${forecast.condition}`)}</Text>
        <Text style={styles.text}>{formatTempRange(forecast)}</Text>
      </View>
      <View style={styles.row}>
        {/* the chance of rain only when the provider gives it */}
        {forecast.precipProbability !== null && <Text style={styles.text}>{t('trips.weather.rain', {percent: Math.round(forecast.precipProbability)})}</Text>}
        {forecast.precipSum !== null && forecast.precipSum > 0 && <Text style={styles.text}>{t('trips.weather.rainAmount', {amount: forecast.precipSum})}</Text>}
        {forecast.windMax !== null && <Text style={styles.text}>{t('trips.weather.wind', {speed: Math.round(forecast.windMax)})}</Text>}
      </View>
      {warning && (
        <View style={[styles.warning, warning.level === 'severe' && styles.severe]}>
          <Ionicons name="warning" size={13} color={warning.level === 'severe' ? colors.error : '#B45309'} />
          <Text style={[styles.warningText, warning.level === 'severe' && {color: colors.error}]}>
            {warning.reasons.map(reason => t(`trips.weather.reason.${reason}`)).join(', ')}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {gap: 3},
  row: {flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 10},
  condition: {fontWeight: '700', color: colors.text},
  text: {color: colors.body, fontSize: 13},
  muted: {color: colors.muted, fontSize: 12},
  warning: {flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 12, backgroundColor: '#FEF3C7'},
  severe: {backgroundColor: '#FFE4E6'},
  warningText: {color: '#B45309', fontSize: 12, fontWeight: '700'},
});
