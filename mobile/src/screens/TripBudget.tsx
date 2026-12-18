import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {useNavigation, useRoute} from '@react-navigation/native';
import {BackPill, ErrorText} from '../components';
import DisplayCurrencyPicker from '../components/Currency/DisplayCurrencyPicker';
import ExpenseSummaryView from '../components/ExpenseSummary';
import {PleaseWait} from '../components/GenerateStatus';
import {useTrip, useTripExpenseSummary} from '../hooks/queries';
import {alert} from '../lib/alert';
import {useDisplayCurrency} from '../lib/displayCurrency';
import {exportExpensesPdf} from '../lib/exportPdf';
import {errorText} from '../lib/apiClient';
import {colors, radius} from '../lib/theme';

// Budget overview of one trip: spending against the AI budget, charts and the PDF report.
// Read only: expenses are added and edited on the trip screen.
export default function TripBudget() {
  const {t, i18n} = useTranslation();
  const {id} = useRoute<any>().params as {id: string};
  const navigation = useNavigation<any>();
  const trip = useTrip(id);
  // TRIP-006: the report can also be shown in another currency (a display choice)
  const [shown, setShown] = useDisplayCurrency(id);
  const summary = useTripExpenseSummary(id, shown);
  const [exporting, setExporting] = useState(false);
  const name = trip.data?.nameTrip ?? trip.data?.location;

  const exportPdf = async () => {
    setExporting(true);
    try {
      await exportExpensesPdf(id, i18n.language, name);
    } catch {
      alert.error(t('common.failed'), t('trips.expenses.errors.exportFailed'));
    } finally {
      setExporting(false);
    }
  };

  if (summary.isLoading) {return <PleaseWait />;}
  if (summary.error) {return <ErrorText message={errorText(summary.error)} />;}

  return (
    <View style={styles.container}>
      <BackPill onPress={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{t('trips.expenses.overview.title')}</Text>
        {!!name && <Text style={styles.subtitle}>{name}</Text>}
        <DisplayCurrencyPicker value={shown} onChange={setShown} />
        {summary.data && <ExpenseSummaryView summary={summary.data} />}
        {summary.data?.count === 0 && <Text style={styles.empty}>{t('trips.expenses.empty')}</Text>}
        <View style={styles.actions}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('trips.expenses.exportPdf')}
            disabled={exporting}
            style={[styles.button, styles.outline, exporting && styles.disabled]}
            onPress={exportPdf}>
            <Text style={styles.outlineText}>
              {t(exporting ? 'trips.expenses.exporting' : 'trips.expenses.exportPdf')}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('trips.expenses.overview.manage')}
            style={styles.button}
            onPress={() => navigation.goBack()}>
            <Text style={styles.buttonText}>{t('trips.expenses.overview.manage')}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: colors.bg},
  content: {padding: 16, paddingTop: 72, paddingBottom: 40},
  title: {fontSize: 20, fontWeight: '700', color: colors.text},
  subtitle: {fontSize: 13, color: colors.muted, marginBottom: 8},
  empty: {fontSize: 13, color: colors.muted, marginTop: 10},
  actions: {flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 16},
  button: {paddingVertical: 10, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: colors.primary},
  buttonText: {color: '#fff', fontWeight: '700'},
  outline: {backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border},
  outlineText: {color: colors.body, fontWeight: '700'},
  disabled: {opacity: 0.6},
});
