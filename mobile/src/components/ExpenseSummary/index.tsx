import {useTranslation} from 'react-i18next';
import {StyleSheet, Text, View} from 'react-native';
import {ExpenseSummary} from '../../api';
import {BAR, BUDGET_KEYS, money} from '../../lib/expenses';
import {addCommas} from '../../lib/money';
import {colors, radius} from '../../lib/theme';

// One bar: `value` as a share of `max`
function Bar({value, max, color, label}: {value: number; max: number; color: string; label: string}) {
  const width = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <View accessibilityRole="image" accessibilityLabel={label} style={styles.track}>
      <View style={[styles.fill, {width: `${width}%`, backgroundColor: color}]} />
    </View>
  );
}

// Spending against the AI budget: totals, what is left, a warning and two charts. Read only.
export default function ExpenseSummaryView({summary, compact = false}: {summary: ExpenseSummary; compact?: boolean}) {
  const {t} = useTranslation();
  const {budget, remaining, status} = summary;
  const maxCategory = Math.max(0, ...summary.byCategory.map(c => c.spent));
  const maxCompared = Math.max(1, ...summary.comparison.map(c => Math.max(c.budget ?? 0, c.spent)));
  const barColor = status === 'over' ? colors.error : status === 'near' ? colors.warning : colors.primary;

  return (
    <View>
      <View style={styles.stat}>
        <Text style={styles.statLabel}>{t('trips.expenses.summary.spent')}</Text>
        <Text style={styles.statValue}>{money(summary.total, summary.currency)}</Text>
      </View>
      <View style={styles.stat}>
        <Text style={styles.statLabel}>
          {t('trips.expenses.summary.budget')} · {t('trips.budgetBadge')}
        </Text>
        <Text style={styles.statValue}>{budget ? money(budget.total, summary.currency) : '—'}</Text>
      </View>
      <View style={styles.stat}>
        <Text style={styles.statLabel}>
          {t(remaining !== null && remaining < 0 ? 'trips.expenses.summary.over' : 'trips.expenses.summary.remaining')}
        </Text>
        <Text style={[styles.statValue, status === 'over' && {color: colors.error}]}>
          {remaining === null ? '—' : money(Math.abs(remaining), summary.currency)}
        </Text>
      </View>

      {budget ? (
        <View style={styles.block}>
          <Bar value={summary.total} max={budget.total || 1} color={barColor} label={t('trips.expenses.summary.usedPercent', {percent: summary.percentUsed ?? 0})} />
          <Text style={styles.hint}>{t('trips.expenses.summary.usedPercent', {percent: summary.percentUsed ?? 0})}</Text>
        </View>
      ) : (
        <Text style={styles.hint}>{t('trips.expenses.summary.noBudget')}</Text>
      )}
      {status === 'over' && remaining !== null && (
        <Text accessibilityRole="alert" style={[styles.warning, styles.warningOver]}>
          {t('trips.expenses.summary.overWarning', {amount: money(-remaining, summary.currency)})}
        </Text>
      )}
      {status === 'near' && (
        <Text accessibilityRole="alert" style={[styles.warning, styles.warningNear]}>
          {t('trips.expenses.summary.nearWarning', {percent: summary.percentUsed ?? 0})}
        </Text>
      )}
      <Text style={styles.hint}>{t('trips.expenses.summary.neverOverwrites')}</Text>

      {!compact && summary.total > 0 && (
        <View style={styles.block}>
          <Text style={styles.subtitle}>{t('trips.expenses.charts.byCategory')}</Text>
          {summary.byCategory
            .filter(c => c.spent > 0)
            .map(c => (
              <View key={c.key} style={styles.chartRow}>
                <View style={styles.chartHead}>
                  <Text style={styles.chartLabel}>{t(`trips.expenses.categories.${c.key}`)}</Text>
                  <Text style={styles.chartLabel}>
                    {money(c.spent)} · {Math.round((c.spent / summary.total) * 100)}%
                  </Text>
                </View>
                <Bar value={c.spent} max={maxCategory} color={BAR[c.key]} label={`${t(`trips.expenses.categories.${c.key}`)}: ${money(c.spent)}`} />
              </View>
            ))}
        </View>
      )}
      {!compact && summary.total > 0 && budget && (
        <View style={styles.block}>
          <Text style={styles.subtitle}>{t('trips.expenses.charts.compare')}</Text>
          {summary.comparison.map(c => (
            <View key={c.key} style={styles.chartRow}>
              <View style={styles.chartHead}>
                <Text style={styles.chartLabel}>{t(BUDGET_KEYS[c.key])}</Text>
                <Text style={[styles.chartLabel, c.over && styles.overText]}>
                  {addCommas(c.spent)} / {addCommas(c.budget ?? 0)}
                </Text>
              </View>
              <Bar value={c.budget ?? 0} max={maxCompared} color="#CBD5E1" label={`${t('trips.expenses.charts.planned')}: ${money(c.budget ?? 0)}`} />
              <Bar value={c.spent} max={maxCompared} color={c.over ? colors.error : colors.primary} label={`${t('trips.expenses.charts.actual')}: ${money(c.spent)}`} />
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  hint: {fontSize: 12, color: colors.muted, marginTop: 6},
  subtitle: {fontSize: 14, fontWeight: '700', color: colors.text, marginBottom: 6},
  block: {marginTop: 12},
  stat: {
    marginTop: 6,
    padding: 10,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
  },
  statLabel: {fontSize: 12, color: colors.muted},
  statValue: {fontSize: 16, fontWeight: '700', color: colors.text, marginTop: 2},
  track: {height: 8, borderRadius: 4, backgroundColor: '#F1F5F9', overflow: 'hidden', marginTop: 4},
  fill: {height: 8, borderRadius: 4},
  warning: {marginTop: 8, padding: 10, borderRadius: radius.sm, fontSize: 13, fontWeight: '600'},
  warningOver: {backgroundColor: '#FFF1F2', color: '#BE123C'},
  warningNear: {backgroundColor: '#FFFBEB', color: '#B45309'},
  chartRow: {marginBottom: 8},
  chartHead: {flexDirection: 'row', justifyContent: 'space-between'},
  chartLabel: {fontSize: 12, color: colors.body},
  overText: {color: colors.error, fontWeight: '700'},
});
