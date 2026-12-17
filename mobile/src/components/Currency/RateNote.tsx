import {useTranslation} from 'react-i18next';
import {StyleSheet, Text, View} from 'react-native';
import {ExchangeRate} from '../../api';
import {formatRateTime, rateLine} from '../../lib/currency';
import {colors} from '../../lib/theme';

// "1 USD = 26.000 VND · Rates updated 17/12/2026 07:02 · Source: ExchangeRate-API": the rate used, when the PROVIDER
// computed it and who gave it. A stale rate (the provider did not answer) says so.
export default function RateNote({rate}: {rate: ExchangeRate}) {
  const {t, i18n} = useTranslation();
  const time = formatRateTime(rate.updatedAt, i18n.language);
  return (
    <View style={styles.box} testID="rate-note">
      <Text style={styles.line} testID="rate-line">
        {rateLine(rate.from, rate.to, rate.rate)}
      </Text>
      {!!time && (
        <Text style={styles.hint} testID="rate-updated">
          {t('currency.updated', {time})}
        </Text>
      )}
      {!!rate.provider && <Text style={styles.hint}>{t('currency.source', {provider: rate.provider.name})}</Text>}
      {rate.stale && (
        <Text accessibilityRole="alert" style={styles.stale} testID="rate-stale">
          {t('currency.stale')}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {marginTop: 6},
  line: {fontSize: 12, fontWeight: '700', color: colors.body},
  hint: {fontSize: 12, color: colors.muted},
  stale: {fontSize: 12, color: '#B45309', marginTop: 2},
});
