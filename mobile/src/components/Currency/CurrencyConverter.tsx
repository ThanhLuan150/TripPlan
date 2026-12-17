import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {StyleSheet, Text, TextInput, TouchableOpacity, View} from 'react-native';
import {useExchangeRate} from '../../hooks/queries';
import {
  MAX_CONVERT_AMOUNT,
  currencyErrorKey,
  formatMoney,
  parseMoney,
  roundMoney,
} from '../../lib/currency';
import {colors, radius} from '../../lib/theme';
import FieldError from '../FieldError';
import CurrencySelect from './CurrencySelect';
import RateNote from './RateNote';

// Currency converter: an amount, two currencies, the converted amount and the rate with its time. The rate comes from the
// backend; the result is the amount x that rate rounded to the smallest unit of the target currency (the server's rule).
// Nothing is saved: it is a calculator.
export default function CurrencyConverter({initialFrom = 'USD', initialTo = 'VND'}: {initialFrom?: string; initialTo?: string}) {
  const {t} = useTranslation();
  const [amount, setAmount] = useState('1');
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [touched, setTouched] = useState(false);

  const value = parseMoney(amount, from);
  const invalid = !Number.isFinite(value) || value < 0 || value > MAX_CONVERT_AMOUNT;
  const rate = useExchangeRate(from, to);
  const same = from === to;
  const factor = same ? 1 : rate.data?.rate;
  const result = !invalid && factor !== undefined ? roundMoney(value * factor, to) : null;

  return (
    <View style={styles.box} testID="currency-converter">
      <Text style={styles.title}>{t('currency.converter.title')}</Text>
      <Text style={styles.label}>{t('currency.converter.amount')}</Text>
      <TextInput
        value={amount}
        keyboardType="decimal-pad"
        accessibilityLabel={t('currency.converter.amount')}
        onChangeText={v => {
          setAmount(v);
          setTouched(true);
        }}
        style={[styles.input, touched && invalid && styles.invalid]}
      />
      <FieldError message={touched && invalid ? t('currency.converter.invalidAmount') : false} />
      <Text style={styles.label}>{t('currency.converter.from')}</Text>
      <CurrencySelect label={t('currency.converter.from')} value={from} onChange={setFrom} />
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={t('currency.converter.swap')}
        style={styles.swap}
        onPress={() => {
          setFrom(to);
          setTo(from);
        }}>
        <Text style={styles.swapText}>⇅ {t('currency.converter.swap')}</Text>
      </TouchableOpacity>
      <Text style={styles.label}>{t('currency.converter.to')}</Text>
      <CurrencySelect label={t('currency.converter.to')} value={to} onChange={setTo} />
      <Text style={styles.label}>{t('currency.converter.result')}</Text>
      <Text style={styles.result} testID="convert-result" accessibilityLiveRegion="polite">
        {result !== null ? formatMoney(result, to) : rate.isLoading ? t('currency.loading') : '—'}
      </Text>
      {rate.isError && (
        <View accessibilityRole="alert" style={styles.error}>
          <Text style={styles.errorText}>{t(currencyErrorKey(rate.error))}</Text>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('currency.retry')} onPress={() => rate.refetch()}>
            <Text style={styles.link}>{t('currency.retry')}</Text>
          </TouchableOpacity>
        </View>
      )}
      {rate.data && !same && <RateNote rate={rate.data} />}
      {same && <Text style={styles.hint}>{t('currency.converter.sameCurrency')}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {marginTop: 12, padding: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface},
  title: {fontSize: 14, fontWeight: '700', color: colors.text},
  label: {fontSize: 13, color: colors.label, marginTop: 8, marginBottom: 4},
  input: {padding: 10, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, color: colors.text},
  invalid: {borderColor: colors.error},
  swap: {alignSelf: 'center', marginTop: 8, padding: 6},
  swapText: {fontSize: 13, color: colors.primaryDark, fontWeight: '700'},
  result: {fontSize: 18, fontWeight: '700', color: colors.text},
  hint: {fontSize: 12, color: colors.muted, marginTop: 6},
  error: {marginTop: 8, padding: 10, borderRadius: radius.sm, backgroundColor: '#FFF1F2'},
  errorText: {fontSize: 13, color: '#BE123C'},
  link: {fontSize: 13, color: colors.primaryDark, fontWeight: '700', textDecorationLine: 'underline', marginTop: 4},
});
