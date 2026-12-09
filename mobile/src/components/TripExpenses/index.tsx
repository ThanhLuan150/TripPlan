import {useMemo, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {StyleSheet, Text, TextInput, TouchableOpacity, View} from 'react-native';
import DatePicker from 'react-native-date-picker';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {useQueryClient} from '@tanstack/react-query';
import {
  EXPENSE_CATEGORIES,
  Expense,
  ExpenseCategory,
  ExpenseFilter,
  MAX_EXPENSE_LOCATION,
  MAX_EXPENSE_NAME,
  MAX_EXPENSE_NOTE,
  tripsApi,
} from '../../api';
import {queryKeys, useTripExpenseSummary, useTripExpenses} from '../../hooks/queries';
import {useApiMutation} from '../../hooks/useApiMutation';
import {alert} from '../../lib/alert';
import {errorText} from '../../lib/apiClient';
import {
  BAR,
  ExpenseForm,
  expenseErrors,
  fromDay,
  money,
  showDay,
  toDay,
  toExpenseInput,
} from '../../lib/expenses';
import {exportExpensesPdf} from '../../lib/exportPdf';
import {colors, radius} from '../../lib/theme';
import ConfirmModal from '../ConfirmModal';
import ExpenseSummaryView from '../ExpenseSummary';
import DropdownInput from '../DropdownInput';
import FieldError from '../FieldError';

const emptyForm = (): ExpenseForm => ({
  name: '',
  amount: '',
  category: 'food',
  date: toDay(new Date()),
  location: '',
  note: '',
});
const formOf = (e: Expense): ExpenseForm => ({
  name: e.name,
  amount: String(e.amount),
  category: e.category,
  date: e.date,
  location: e.location,
  note: e.note,
});

interface FormProps {
  initial: ExpenseForm;
  isEdit: boolean;
  busy: boolean;
  onSubmit: (form: ExpenseForm) => void;
  onCancel: () => void;
}

// Add / edit form of one expense. The values stay as typed when saving fails.
function ExpenseFormPanel({initial, isEdit, busy, onSubmit, onCancel}: FormProps) {
  const {t, i18n} = useTranslation();
  const [form, setForm] = useState(initial);
  const [touched, setTouched] = useState(false);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const errors = touched ? expenseErrors(form) : {};
  const set = <K extends keyof ExpenseForm>(key: K, value: ExpenseForm[K]) =>
    setForm(current => ({...current, [key]: value}));
  const err = (key: keyof ExpenseForm, max?: number) =>
    errors[key] ? t(errors[key] as string, {max}) : false;
  const catLabel = (c: ExpenseCategory) => t(`trips.expenses.categories.${c}`);

  const submit = () => {
    setTouched(true);
    if (Object.keys(expenseErrors(form)).length === 0) {onSubmit(form);}
  };

  return (
    <View style={styles.form}>
      <Text style={styles.subtitle}>
        {t(isEdit ? 'trips.expenses.form.editTitle' : 'trips.expenses.form.addTitle')}
      </Text>
      <Text style={styles.label}>{t('trips.expenses.form.name')}</Text>
      <TextInput
        value={form.name}
        onChangeText={v => set('name', v)}
        accessibilityLabel={t('trips.expenses.form.name')}
        maxLength={MAX_EXPENSE_NAME + 20}
        style={[styles.input, !!errors.name && styles.invalid]}
      />
      <FieldError message={err('name', MAX_EXPENSE_NAME)} />

      <Text style={styles.label}>{t('trips.expenses.form.amount')}</Text>
      <TextInput
        value={form.amount}
        onChangeText={v => set('amount', v)}
        keyboardType="number-pad"
        accessibilityLabel={t('trips.expenses.form.amount')}
        style={[styles.input, !!errors.amount && styles.invalid]}
      />
      <FieldError message={err('amount')} />

      <Text style={styles.label}>{t('trips.expenses.form.category')}</Text>
      <DropdownInput
        icon="pricetag-outline"
        value={catLabel(form.category)}
        placeholder={t('trips.expenses.form.category')}
        editable={false}
        open={categoryOpen}
        options={EXPENSE_CATEGORIES.map(catLabel)}
        onToggle={() => setCategoryOpen(o => !o)}
        onPick={label => {
          set('category', EXPENSE_CATEGORIES.find(c => catLabel(c) === label) ?? 'other');
          setCategoryOpen(false);
        }}
      />

      <Text style={styles.label}>{t('trips.expenses.form.date')}</Text>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={t('trips.expenses.form.date')}
        style={[styles.input, styles.dateBox, !!errors.date && styles.invalid]}
        onPress={() => setDateOpen(true)}>
        <Ionicons name="calendar-outline" size={18} color={colors.primaryDark} />
        <Text style={styles.dateText}>{showDay(form.date)}</Text>
      </TouchableOpacity>
      <FieldError message={err('date')} />
      <DatePicker
        modal
        mode="date"
        open={dateOpen}
        date={fromDay(form.date)}
        title={t('trips.expenses.form.date')}
        confirmText={t('common.confirm')}
        cancelText={t('common.cancel')}
        locale={i18n.language.split('-')[0]}
        onConfirm={d => {
          setDateOpen(false);
          set('date', toDay(d));
        }}
        onCancel={() => setDateOpen(false)}
      />

      <Text style={styles.label}>
        {t('trips.expenses.form.location')} ({t('trips.expenses.form.optional')})
      </Text>
      <TextInput
        value={form.location}
        onChangeText={v => set('location', v)}
        accessibilityLabel={t('trips.expenses.form.location')}
        maxLength={MAX_EXPENSE_LOCATION + 20}
        style={[styles.input, !!errors.location && styles.invalid]}
      />
      <FieldError message={err('location', MAX_EXPENSE_LOCATION)} />

      <Text style={styles.label}>
        {t('trips.expenses.form.note')} ({t('trips.expenses.form.optional')})
      </Text>
      <TextInput
        value={form.note}
        onChangeText={v => set('note', v)}
        accessibilityLabel={t('trips.expenses.form.note')}
        maxLength={MAX_EXPENSE_NOTE + 20}
        style={[styles.input, !!errors.note && styles.invalid]}
      />
      <FieldError message={err('note', MAX_EXPENSE_NOTE)} />

      <View style={styles.actions}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('common.cancel')}
          style={[styles.button, styles.cancel]}
          onPress={onCancel}>
          <Text style={styles.cancelText}>{t('common.cancel')}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('trips.expenses.form.save')}
          disabled={busy}
          style={[styles.button, busy && styles.disabled]}
          onPress={submit}>
          <Text style={styles.buttonText}>{t('trips.expenses.form.save')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// The expense tracker of a trip: add, edit, delete, filter by day and category, compare with the
// AI budget and export the report. Only the owner reaches this screen; the backend enforces it.
export default function TripExpenses({
  tripId,
  tripName,
  onOpenOverview,
}: {
  tripId: string;
  tripName?: string;
  // opens the budget overview screen (charts and comparison)
  onOpenOverview?: () => void;
}) {
  const {t, i18n} = useTranslation();
  const qc = useQueryClient();
  const [day, setDay] = useState('');
  const [category, setCategory] = useState<ExpenseCategory | ''>('');
  const [dayOpen, setDayOpen] = useState(false);
  const [categoryOpen, setCategoryOpen] = useState(false);
  // null: closed, 'new': adding, otherwise the expense being edited
  const [editing, setEditing] = useState<Expense | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Expense | null>(null);
  const [exporting, setExporting] = useState(false);

  const filter: ExpenseFilter = {
    ...(day && {from: day, to: day}),
    ...(category && {category}),
  };
  const list = useTripExpenses(tripId, filter);
  const summary = useTripExpenseSummary(tripId);
  const reload = () => {
    qc.invalidateQueries({queryKey: queryKeys.tripExpenses(tripId)});
    qc.invalidateQueries({queryKey: queryKeys.tripExpenseSummary(tripId)});
  };

  const save = useApiMutation(
    (form: ExpenseForm) =>
      editing && editing !== 'new'
        ? tripsApi.updateExpense(tripId, editing._id, toExpenseInput(form))
        : tripsApi.addExpense(tripId, toExpenseInput(form)),
    {
      onSuccess: () => {
        setEditing(null);
        reload();
      },
      onError: e => alert.error(t('trips.expenses.errors.saveFailed'), errorText(e)),
    },
  );
  const remove = useApiMutation((id: string) => tripsApi.removeExpense(tripId, id), {
    onSuccess: reload,
    onError: e => alert.error(t('trips.expenses.errors.deleteFailed'), errorText(e)),
  });

  const exportPdf = async () => {
    if (exporting) {return;}
    setExporting(true);
    try {
      await exportExpensesPdf(tripId, i18n.language, tripName);
    } catch {
      alert.error(t('common.failed'), t('trips.expenses.errors.exportFailed'));
    } finally {
      setExporting(false);
    }
  };

  const groups = useMemo(() => {
    const byDay = new Map<string, Expense[]>();
    for (const e of list.data?.expenses ?? []) {
      byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);
    }
    return [...byDay.entries()];
  }, [list.data]);

  const allDays = t('trips.expenses.filters.allDays');
  const allCategories = t('trips.expenses.filters.allCategories');
  const dayLabels = [allDays, ...(summary.data?.byDay ?? []).map(d => showDay(d.date)).reverse()];
  const catLabel = (c: ExpenseCategory) => t(`trips.expenses.categories.${c}`);
  const filtered = day !== '' || category !== '';

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{t('trips.expenses.title')}</Text>
      <View style={styles.hintRow}>
        <Ionicons name="lock-closed-outline" size={13} color={colors.muted} />
        <Text style={styles.hintInline}>{t('trips.expenses.hint')}</Text>
      </View>

      <View style={styles.actions}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('trips.expenses.exportPdf')}
          disabled={exporting}
          style={[styles.button, styles.cancel, exporting && styles.disabled]}
          onPress={exportPdf}>
          <Text style={styles.cancelText}>
            {t(exporting ? 'trips.expenses.exporting' : 'trips.expenses.exportPdf')}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('trips.expenses.add')}
          style={styles.button}
          onPress={() => setEditing('new')}>
          <Text style={styles.buttonText}>{t('trips.expenses.add')}</Text>
        </TouchableOpacity>
      </View>

      {summary.error ? (
        <Text style={styles.error}>{t('trips.expenses.loadFailed')}</Text>
      ) : (
        summary.data && (
          <>
            <ExpenseSummaryView summary={summary.data} compact />
            {onOpenOverview && (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={t('trips.expenses.overviewLink')}
                onPress={onOpenOverview}>
                <Text style={styles.link}>{t('trips.expenses.overviewLink')}</Text>
              </TouchableOpacity>
            )}
          </>
        )
      )}

      {editing && (
        <ExpenseFormPanel
          key={editing === 'new' ? 'new' : editing._id}
          initial={editing === 'new' ? emptyForm() : formOf(editing)}
          isEdit={editing !== 'new'}
          busy={save.isPending}
          onSubmit={form => save.mutate(form)}
          onCancel={() => setEditing(null)}
        />
      )}

      <View style={styles.block}>
        <DropdownInput
          icon="calendar-outline"
          value={day ? showDay(day) : allDays}
          placeholder={t('trips.expenses.filters.day')}
          editable={false}
          open={dayOpen}
          options={dayLabels}
          onToggle={() => setDayOpen(o => !o)}
          onPick={label => {
            const found = (summary.data?.byDay ?? []).find(d => showDay(d.date) === label);
            setDay(found?.date ?? '');
            setDayOpen(false);
          }}
        />
        <View style={styles.gap} />
        <DropdownInput
          icon="pricetag-outline"
          value={category ? catLabel(category) : allCategories}
          placeholder={t('trips.expenses.filters.category')}
          editable={false}
          open={categoryOpen}
          options={[allCategories, ...EXPENSE_CATEGORIES.map(catLabel)]}
          onToggle={() => setCategoryOpen(o => !o)}
          onPick={label => {
            setCategory(EXPENSE_CATEGORIES.find(c => catLabel(c) === label) ?? '');
            setCategoryOpen(false);
          }}
        />
        {filtered && (
          <View style={styles.filterRow}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t('trips.expenses.filters.clear')}
              onPress={() => {
                setDay('');
                setCategory('');
              }}>
              <Text style={styles.link}>{t('trips.expenses.filters.clear')}</Text>
            </TouchableOpacity>
            {list.data && (
              <Text style={styles.hintInline}>
                {t('trips.expenses.filters.total', {amount: money(list.data.total, list.data.currency)})}
              </Text>
            )}
          </View>
        )}
      </View>

      {list.error && <Text style={styles.error}>{t('trips.expenses.loadFailed')}</Text>}
      {list.data?.expenses.length === 0 && (
        <Text style={styles.hint}>
          {t(filtered ? 'trips.expenses.emptyFiltered' : 'trips.expenses.empty')}
        </Text>
      )}

      {groups.map(([date, items]) => (
        <View key={date} style={styles.block}>
          <View style={styles.chartHead}>
            <Text style={styles.dayTitle}>{showDay(date)}</Text>
            <Text style={styles.dayTitle}>{money(items.reduce((s, e) => s + e.amount, 0))}</Text>
          </View>
          {items.map(e => (
            <View key={e._id} style={styles.item}>
              <View style={[styles.dot, {backgroundColor: BAR[e.category]}]} />
              <View style={styles.itemBody}>
                <Text style={styles.itemName}>{e.name}</Text>
                <Text style={styles.itemMeta}>
                  {catLabel(e.category)}
                  {e.location ? ` · ${e.location}` : ''}
                </Text>
                {!!e.note && <Text style={styles.itemMeta}>{e.note}</Text>}
              </View>
              <Text style={styles.itemAmount}>{money(e.amount)}</Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`${t('trips.expenses.edit')}: ${e.name}`}
                style={styles.icon}
                onPress={() => setEditing(e)}>
                <Ionicons name="create-outline" size={18} color={colors.muted} />
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`${t('trips.expenses.remove')}: ${e.name}`}
                style={styles.icon}
                onPress={() => setDeleting(e)}>
                <Ionicons name="trash-outline" size={18} color={colors.error} />
              </TouchableOpacity>
            </View>
          ))}
        </View>
      ))}

      <ConfirmModal
        visible={deleting !== null}
        title={t('trips.expenses.deleteText', {name: deleting?.name ?? ''})}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) {remove.mutate(deleting._id);}
          setDeleting(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 8,
    padding: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  title: {fontSize: 16, fontWeight: '700', color: colors.text},
  hintRow: {flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2, marginBottom: 8},
  hintInline: {fontSize: 12, color: colors.muted},
  hint: {fontSize: 12, color: colors.muted, marginTop: 6},
  error: {fontSize: 13, color: colors.error, marginTop: 6},
  subtitle: {fontSize: 14, fontWeight: '700', color: colors.text, marginBottom: 6},
  block: {marginTop: 12},
  gap: {height: 8},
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
  form: {
    marginTop: 12,
    padding: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.tint,
  },
  label: {fontSize: 13, color: colors.label, marginTop: 8, marginBottom: 4},
  input: {
    padding: 10,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    color: colors.text,
  },
  invalid: {borderColor: colors.error},
  dateBox: {flexDirection: 'row', alignItems: 'center', gap: 8},
  dateText: {color: colors.text, fontWeight: '600'},
  actions: {flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 8},
  button: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  buttonText: {color: '#fff', fontWeight: '700'},
  cancel: {backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border},
  cancelText: {color: colors.body, fontWeight: '700'},
  disabled: {opacity: 0.6},
  filterRow: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8},
  link: {fontSize: 13, color: colors.primaryDark, fontWeight: '700', textDecorationLine: 'underline'},
  dayTitle: {fontSize: 12, fontWeight: '700', color: colors.muted, marginBottom: 4},
  item: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 10,
    marginBottom: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
  },
  dot: {width: 10, height: 10, borderRadius: 5, marginTop: 5},
  itemBody: {flex: 1},
  itemName: {fontSize: 14, fontWeight: '600', color: colors.text},
  itemMeta: {fontSize: 12, color: colors.muted},
  itemAmount: {fontSize: 13, fontWeight: '700', color: colors.text},
  icon: {padding: 4},
});
