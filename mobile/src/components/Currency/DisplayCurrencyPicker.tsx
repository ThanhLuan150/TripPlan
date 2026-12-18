import {useTranslation} from 'react-i18next';
import {StyleSheet, Text, View} from 'react-native';
import {colors} from '../../lib/theme';
import CurrencySelect from './CurrencySelect';

// "Show amounts in: [USD]": the currency a trip's money is SHOWN in (a display choice, nothing recorded changes)
export default function DisplayCurrencyPicker({value, onChange}: {value: string; onChange: (code: string) => void}) {
  const {t} = useTranslation();
  return (
    <View style={styles.box} testID="display-currency">
      <Text style={styles.label}>{t('currency.display.label')}</Text>
      <CurrencySelect label={t('currency.display.label')} value={value} onChange={onChange} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {marginTop: 10},
  label: {fontSize: 13, color: colors.label, marginBottom: 4},
});
