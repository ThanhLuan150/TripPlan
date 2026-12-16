import {useMemo, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {StyleSheet, Text, TextInput, TouchableOpacity, View} from 'react-native';
import DatePicker from 'react-native-date-picker';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {useQueryClient} from '@tanstack/react-query';
import {
  EXPENSE_CATEGORIES,
  ExpenseCategory,
  MAX_EXPENSE_NAME,
  MAX_SETTLEMENT_NOTE,
  Settlement,
  SplitDebt,
  SplitExpense,
  SplitOverview,
  SplitType,
  TripPerson,
  TripRole,
  tripsApi,
} from '../../api';
import {
  queryKeys,
  useSplitBalances,
  useSplitExpenses,
  useSplitSettlements,
  useTripMembers,
} from '../../hooks/queries';
import {useApiMutation} from '../../hooks/useApiMutation';
import {alert} from '../../lib/alert';
import {errorText} from '../../lib/apiClient';
import {BAR, fromDay, money, parseAmount, showDay, toDay} from '../../lib/expenses';
import {
  SplitForm,
  customRemaining,
  formOfSplit,
  personName,
  splitEqual,
  splitErrors,
  toSplitInput,
} from '../../lib/split';
import {colors, radius} from '../../lib/theme';
import ConfirmModal from '../ConfirmModal';
import DropdownInput from '../DropdownInput';
import FieldError from '../FieldError';

type Tab = 'expenses' | 'balances' | 'history';
const TABS: Tab[] = ['expenses', 'balances', 'history'];
const SPLITS: SplitType[] = ['equal', 'custom'];

const STATUS_COLOR = {settled: '#047857', owes: '#B45309', owed: '#0369A1'} as const;

interface FormProps {
  initial: SplitForm;
  people: TripPerson[];
  isEdit: boolean;
  busy: boolean;
  onSubmit: (form: SplitForm) => void;
  onCancel: () => void;
}

// Add / edit form of a group expense: what was bought, who paid, who shares it and how (equal or custom).
// The values stay as typed when saving fails.
function SplitExpenseForm({initial, people, isEdit, busy, onSubmit, onCancel}: FormProps) {
  const {t, i18n} = useTranslation();
  const [form, setForm] = useState(initial);
  const [touched, setTouched] = useState(false);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [payerOpen, setPayerOpen] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const ids = people.map(p => p.id);
  const errors = touched ? splitErrors(form, ids) : {};
  const set = <K extends keyof SplitForm>(key: K, value: SplitForm[K]) =>
    setForm(current => ({...current, [key]: value}));
  const err = (key: keyof typeof errors, max?: number) =>
    errors[key] ? t(errors[key] as string, {max}) : false;
  const catLabel = (c: ExpenseCategory) => t(`trips.expenses.categories.${c}`);
  const payer = people.find(p => p.id === form.paidBy);

  const toggle = (id: string) =>
    set(
      'participants',
      form.participants.includes(id)
        ? form.participants.filter(x => x !== id)
        : [...form.participants, id],
    );
  const equalShares = form.splitType === 'equal' ? splitEqual(parseAmount(form.amount), form.participants) : {};
  const remaining = customRemaining(form);

  const submit = () => {
    setTouched(true);
    if (Object.keys(splitErrors(form, ids)).length === 0) {onSubmit(form);}
  };

  return (
    <View style={styles.form}>
      <Text style={styles.subtitle}>
        {t(isEdit ? 'trips.split.form.editTitle' : 'trips.split.form.addTitle')}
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

      <Text style={styles.label}>{t('trips.split.form.paidBy')}</Text>
      <DropdownInput
        icon="person-outline"
        value={payer ? personName(payer) : ''}
        placeholder={t('trips.split.form.paidBy')}
        editable={false}
        open={payerOpen}
        options={people.map(personName)}
        onToggle={() => setPayerOpen(o => !o)}
        onPick={label => {
          set('paidBy', people.find(p => personName(p) === label)?.id ?? form.paidBy);
          setPayerOpen(false);
        }}
      />
      <FieldError message={err('paidBy')} />

      <Text style={styles.label}>{t('trips.split.form.splitType')}</Text>
      <View style={styles.segment}>
        {SPLITS.map(type => (
          <TouchableOpacity
            key={type}
            accessibilityRole="radio"
            accessibilityState={{checked: form.splitType === type}}
            accessibilityLabel={t(`trips.split.splitType.${type}`)}
            style={[styles.segmentItem, form.splitType === type && styles.segmentOn]}
            onPress={() => set('splitType', type)}>
            <Text style={[styles.segmentText, form.splitType === type && styles.segmentTextOn]}>
              {t(`trips.split.splitType.${type}`)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.label}>{t('trips.split.form.participants')}</Text>
      {people.map(person => {
        const checked = form.participants.includes(person.id);
        return (
          <View key={person.id} style={styles.personRow}>
            <TouchableOpacity
              accessibilityRole="checkbox"
              accessibilityState={{checked}}
              accessibilityLabel={personName(person)}
              style={styles.personToggle}
              onPress={() => toggle(person.id)}>
              <Ionicons
                name={checked ? 'checkbox' : 'square-outline'}
                size={20}
                color={checked ? colors.primaryDark : colors.muted}
              />
              <Text style={styles.personName} numberOfLines={1}>
                {personName(person)}
              </Text>
            </TouchableOpacity>
            {checked && form.splitType === 'equal' && (
              <Text style={styles.itemMeta}>{money(equalShares[person.id] ?? 0)}</Text>
            )}
            {checked && form.splitType === 'custom' && (
              <TextInput
                value={form.amounts[person.id] ?? ''}
                onChangeText={v => set('amounts', {...form.amounts, [person.id]: v})}
                keyboardType="number-pad"
                accessibilityLabel={t('trips.split.form.shareOf', {name: personName(person)})}
                style={[styles.input, styles.shareInput]}
              />
            )}
          </View>
        );
      })}
      <FieldError message={err('participants')} />
      {form.splitType === 'custom' && (
        <Text style={[styles.hintInline, remaining === 0 && styles.okText]}>
          {remaining === 0
            ? t('trips.split.form.remainingZero')
            : t(remaining > 0 ? 'trips.split.form.remainingLeft' : 'trips.split.form.remainingOver', {
                amount: money(Math.abs(remaining)),
              })}
        </Text>
      )}
      <FieldError message={err('shares')} />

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

// "Mark as paid": the amount (a whole number up to the debt) and an optional note. The money itself moves outside the app.
function SettlePanel({
  debt,
  busy,
  onConfirm,
  onCancel,
}: {
  debt: SplitDebt;
  busy: boolean;
  onConfirm: (amount: number, note: string) => void;
  onCancel: () => void;
}) {
  const {t} = useTranslation();
  const [amount, setAmount] = useState(String(debt.amount));
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const submit = () => {
    const value = parseAmount(amount);
    if (!amount.trim() || !Number.isInteger(value) || value < 1 || value > debt.amount) {
      setError(t('trips.split.settle.amountInvalid', {max: money(debt.amount)}));
      return;
    }
    if (note.trim().length > MAX_SETTLEMENT_NOTE) {
      setError(t('trips.split.settle.noteTooLong', {max: MAX_SETTLEMENT_NOTE}));
      return;
    }
    setError('');
    onConfirm(value, note.trim());
  };

  return (
    <View style={styles.form}>
      <Text style={styles.subtitle}>{t('trips.split.settle.title')}</Text>
      <Text style={styles.itemMeta}>
        {t('trips.split.settle.text', {from: personName(debt.from), to: personName(debt.to)})}
      </Text>
      <Text style={styles.label}>{t('trips.split.settle.amount')}</Text>
      <TextInput
        value={amount}
        onChangeText={setAmount}
        keyboardType="number-pad"
        accessibilityLabel={t('trips.split.settle.amount')}
        style={styles.input}
      />
      <Text style={styles.label}>
        {t('trips.split.settle.note')} ({t('trips.expenses.form.optional')})
      </Text>
      <TextInput
        value={note}
        onChangeText={setNote}
        accessibilityLabel={t('trips.split.settle.note')}
        style={styles.input}
      />
      <FieldError message={error || false} />
      <Text style={styles.hintInline}>{t('trips.split.settle.hint')}</Text>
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
          accessibilityLabel={t('trips.split.settle.confirm')}
          disabled={busy}
          style={[styles.button, busy && styles.disabled]}
          onPress={submit}>
          <Text style={styles.buttonText}>{t('trips.split.settle.confirm')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function Balances({
  overview,
  me,
  isOwner,
  onPay,
}: {
  overview: SplitOverview;
  me: string | null;
  isOwner: boolean;
  onPay: (debt: SplitDebt) => void;
}) {
  const {t} = useTranslation();
  const canSettle = (d: SplitDebt) => isOwner || d.from.id === me || d.to.id === me;
  return (
    <View>
      <Text style={styles.hintInline}>
        {t('trips.split.totals', {total: money(overview.total), settled: money(overview.settledAmount)})}
      </Text>
      {overview.members.map(row => (
        <View key={row.user.id} style={styles.item} testID={`balance-${row.user.id}`}>
          <View style={styles.itemBody}>
            <Text style={styles.itemName}>
              {personName(row.user)}
              {row.user.id === me ? ` (${t('trips.split.you')})` : ''}
            </Text>
            <Text style={styles.itemMeta}>
              {t('trips.split.columns.paid')}: {money(row.paid)} · {t('trips.split.columns.owed')}: {money(row.owed)}
            </Text>
          </View>
          <View style={styles.right}>
            <Text style={styles.itemAmount}>
              {row.net > 0 ? '+' : ''}
              {money(row.net)}
            </Text>
            <Text style={[styles.status, {color: STATUS_COLOR[row.status]}]}>
              {t(`trips.split.status.${row.status}`)}
            </Text>
          </View>
        </View>
      ))}

      <Text style={[styles.subtitle, styles.block]}>{t('trips.split.debtsTitle')}</Text>
      {overview.allSettled ? (
        <Text style={styles.okBox}>
          {t(overview.count === 0 ? 'trips.split.noExpensesYet' : 'trips.split.allSettled')}
        </Text>
      ) : (
        overview.debts.map(debt => (
          <View key={`${debt.from.id}-${debt.to.id}`} style={styles.item}>
            <Text style={[styles.itemBody, styles.itemName]}>
              {t('trips.split.owes', {from: personName(debt.from), to: personName(debt.to)})}
            </Text>
            <Text style={styles.itemAmount}>{money(debt.amount)}</Text>
            {canSettle(debt) && (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={t('trips.split.markPaidItem', {
                  from: personName(debt.from),
                  to: personName(debt.to),
                })}
                style={[styles.button, styles.cancel, styles.small]}
                onPress={() => onPay(debt)}>
                <Text style={styles.cancelText}>{t('trips.split.markPaid')}</Text>
              </TouchableOpacity>
            )}
          </View>
        ))
      )}
    </View>
  );
}

function History({
  items,
  me,
  isOwner,
  onUndo,
}: {
  items: Settlement[];
  me: string | null;
  isOwner: boolean;
  onUndo: (item: Settlement) => void;
}) {
  const {t} = useTranslation();
  if (items.length === 0) {
    return <Text style={styles.hint}>{t('trips.split.history.empty')}</Text>;
  }
  const canUndo = (s: Settlement) =>
    s.status === 'paid' && (isOwner || s.from.id === me || s.to.id === me);
  return (
    <View>
      {items.map(item => (
        <View key={item.id} style={styles.item} testID={`settlement-${item.id}`}>
          <View style={styles.itemBody}>
            <Text style={[styles.itemName, item.status === 'voided' && styles.struck]}>
              {t('trips.split.history.paid', {from: personName(item.from), to: personName(item.to)})}
            </Text>
            <Text style={styles.itemMeta}>
              {showDay(item.createdAt.slice(0, 10))}
              {item.note ? ` · ${item.note}` : ''}
              {item.status === 'voided' && item.voidedBy
                ? ` · ${t('trips.split.history.undoneBy', {name: personName(item.voidedBy)})}`
                : ''}
            </Text>
          </View>
          <View style={styles.right}>
            <Text style={styles.itemAmount}>{money(item.amount)}</Text>
            <Text style={[styles.status, {color: item.status === 'paid' ? STATUS_COLOR.settled : colors.muted}]}>
              {t(`trips.split.history.status.${item.status}`)}
            </Text>
          </View>
          {canUndo(item) && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t('trips.split.history.undoItem', {
                from: personName(item.from),
                to: personName(item.to),
              })}
              style={styles.icon}
              onPress={() => onUndo(item)}>
              <Ionicons name="arrow-undo-outline" size={18} color={colors.muted} />
            </TouchableOpacity>
          )}
        </View>
      ))}
    </View>
  );
}

// Group expenses (TRIP-003): who paid, how each expense is shared, who owes whom and the payments that settle
// it. Every member of the trip (owner, edit, view) takes part; the backend checks it on each request.
export default function GroupExpenses({tripId, role}: {tripId: string; role: TripRole}) {
  const {t} = useTranslation();
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('expenses');
  // null: closed, 'new': adding, otherwise the expense being edited
  const [editing, setEditing] = useState<SplitExpense | 'new' | null>(null);
  const [deleting, setDeleting] = useState<SplitExpense | null>(null);
  const [paying, setPaying] = useState<SplitDebt | null>(null);
  const [undoing, setUndoing] = useState<Settlement | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const members = useTripMembers(tripId, true);
  const list = useSplitExpenses(tripId);
  const overview = useSplitBalances(tripId);
  const history = useSplitSettlements(tripId);

  const me = members.data?.me ?? null;
  const isOwner = role === 'owner';
  const people: TripPerson[] = useMemo(() => {
    const data = members.data;
    if (!data?.owner) {return [];}
    return [data.owner, ...(data.members ?? [])].map(({id, fullname, username, image}) => ({
      id,
      fullname,
      username,
      image,
    }));
  }, [members.data]);

  const reload = () => {
    qc.invalidateQueries({queryKey: queryKeys.splitExpenses(tripId)});
    qc.invalidateQueries({queryKey: queryKeys.splitBalances(tripId)});
    qc.invalidateQueries({queryKey: queryKeys.splitSettlements(tripId)});
  };

  const save = useApiMutation(
    (form: SplitForm) =>
      editing && editing !== 'new'
        ? tripsApi.updateSplitExpense(tripId, editing._id, toSplitInput(form))
        : tripsApi.addSplitExpense(tripId, toSplitInput(form)),
    {
      onSuccess: () => {
        setEditing(null);
        reload();
      },
      onError: e => alert.error(t('trips.split.errors.saveFailed'), errorText(e)),
    },
  );
  const remove = useApiMutation((id: string) => tripsApi.removeSplitExpense(tripId, id), {
    onSuccess: reload,
    onError: e => alert.error(t('trips.split.errors.deleteFailed'), errorText(e)),
  });
  const settle = useApiMutation(
    (vars: {debt: SplitDebt; amount: number; note: string}) =>
      tripsApi.settleDebt(tripId, {
        from: vars.debt.from.id,
        to: vars.debt.to.id,
        amount: vars.amount,
        note: vars.note,
      }),
    {
      onSuccess: () => {
        setPaying(null);
        reload();
      },
      onError: e => alert.error(t('trips.split.errors.settleFailed'), errorText(e)),
    },
  );
  const undo = useApiMutation((id: string) => tripsApi.voidSettlement(tripId, id), {
    onSuccess: reload,
    onError: e => alert.error(t('trips.split.errors.undoFailed'), errorText(e)),
  });

  const emptyForm = (): SplitForm => ({
    name: '',
    amount: '',
    category: 'food',
    date: toDay(new Date()),
    location: '',
    note: '',
    paidBy: me ?? people[0]?.id ?? '',
    splitType: 'equal',
    participants: people.map(p => p.id),
    amounts: {},
  });
  // the author and the owner may change an expense (the backend decides)
  const canChange = (e: SplitExpense) => isOwner || e.createdBy.id === me;

  const groups = useMemo(() => {
    const byDay = new Map<string, SplitExpense[]>();
    for (const e of list.data?.expenses ?? []) {
      byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);
    }
    return [...byDay.entries()];
  }, [list.data]);

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{t('trips.split.title')}</Text>
      <Text style={styles.hintInline}>{t('trips.split.hint')}</Text>

      <View style={styles.actions}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('trips.split.add')}
          disabled={people.length === 0}
          style={[styles.button, people.length === 0 && styles.disabled]}
          onPress={() => {
            setTab('expenses');
            setEditing('new');
          }}>
          <Text style={styles.buttonText}>{t('trips.split.add')}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.segment}>
        {TABS.map(name => (
          <TouchableOpacity
            key={name}
            accessibilityRole="tab"
            accessibilityState={{selected: tab === name}}
            accessibilityLabel={t(`trips.split.tabs.${name}`)}
            style={[styles.segmentItem, tab === name && styles.segmentOn]}
            onPress={() => setTab(name)}>
            <Text style={[styles.segmentText, tab === name && styles.segmentTextOn]}>
              {t(`trips.split.tabs.${name}`)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {tab === 'expenses' && (
        <View>
          {editing && (
            <SplitExpenseForm
              key={editing === 'new' ? 'new' : editing._id}
              initial={editing === 'new' ? emptyForm() : formOfSplit(editing)}
              people={people}
              isEdit={editing !== 'new'}
              busy={save.isPending}
              onSubmit={form => save.mutate(form)}
              onCancel={() => setEditing(null)}
            />
          )}
          {list.error && <Text style={styles.error}>{t('trips.split.loadFailed')}</Text>}
          {list.data?.expenses.length === 0 && <Text style={styles.hint}>{t('trips.split.empty')}</Text>}
          {!!list.data?.expenses.length && (
            <Text style={styles.hintInline}>
              {t('trips.split.listTotal', {amount: money(list.data.total, list.data.currency)})}
            </Text>
          )}
          {groups.map(([date, items]) => (
            <View key={date} style={styles.block}>
              <View style={styles.chartHead}>
                <Text style={styles.dayTitle}>{showDay(date)}</Text>
                <Text style={styles.dayTitle}>{money(items.reduce((s, e) => s + e.amount, 0))}</Text>
              </View>
              {items.map(e => {
                const open = openId === e._id;
                return (
                  <View key={e._id} style={styles.itemColumn} testID={`split-expense-${e._id}`}>
                    <View style={styles.itemRow}>
                      <View style={[styles.dot, {backgroundColor: BAR[e.category]}]} />
                      <View style={styles.itemBody}>
                        <Text style={styles.itemName}>{e.name}</Text>
                        <Text style={styles.itemMeta}>
                          {t('trips.split.paidBy', {name: personName(e.paidBy)})} ·{' '}
                          {t(`trips.split.splitType.${e.splitType}`)} ·{' '}
                          {t('trips.split.people', {count: e.shares.length})}
                        </Text>
                      </View>
                      <Text style={styles.itemAmount}>{money(e.amount)}</Text>
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityState={{expanded: open}}
                        accessibilityLabel={`${t(open ? 'trips.split.hideDetails' : 'trips.split.showDetails')}: ${e.name}`}
                        style={styles.icon}
                        onPress={() => setOpenId(open ? null : e._id)}>
                        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
                      </TouchableOpacity>
                      {canChange(e) && (
                        <>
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
                        </>
                      )}
                    </View>
                    {open && (
                      <View style={styles.detail} testID={`split-detail-${e._id}`}>
                        <Text style={styles.itemMeta}>
                          {t(`trips.expenses.categories.${e.category}`)}
                          {e.location ? ` · ${e.location}` : ''} ·{' '}
                          {t('trips.split.addedBy', {name: personName(e.createdBy)})}
                        </Text>
                        {!!e.note && <Text style={styles.itemMeta}>{e.note}</Text>}
                        <View style={styles.chartHead}>
                          <Text style={styles.itemMeta}>{t('trips.split.detail.paid', {name: personName(e.paidBy)})}</Text>
                          <Text style={styles.itemMeta}>{money(e.amount)}</Text>
                        </View>
                        {e.shares.map(s => (
                          <View key={s.user.id} style={styles.chartHead}>
                            <Text style={styles.itemMeta}>{t('trips.split.detail.share', {name: personName(s.user)})}</Text>
                            <Text style={styles.itemMeta}>{money(s.amount)}</Text>
                          </View>
                        ))}
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      )}

      {tab === 'balances' && (
        <View>
          {overview.error && <Text style={styles.error}>{t('trips.split.loadFailed')}</Text>}
          {paying && (
            <SettlePanel
              key={`${paying.from.id}-${paying.to.id}`}
              debt={paying}
              busy={settle.isPending}
              onConfirm={(amount, note) => settle.mutate({debt: paying, amount, note})}
              onCancel={() => setPaying(null)}
            />
          )}
          {overview.data && <Balances overview={overview.data} me={me} isOwner={isOwner} onPay={setPaying} />}
        </View>
      )}

      {tab === 'history' && (
        <View>
          {history.error && <Text style={styles.error}>{t('trips.split.loadFailed')}</Text>}
          {history.data && <History items={history.data} me={me} isOwner={isOwner} onUndo={setUndoing} />}
        </View>
      )}

      <ConfirmModal
        visible={deleting !== null}
        title={t('trips.split.deleteText', {name: deleting?.name ?? ''})}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          remove.mutate(deleting!._id);
          setDeleting(null);
        }}
      />
      <ConfirmModal
        visible={undoing !== null}
        title={t('trips.split.history.undoText', {
          from: undoing ? personName(undoing.from) : '',
          to: undoing ? personName(undoing.to) : '',
          amount: undoing ? money(undoing.amount) : '',
        })}
        confirmText={t('trips.split.history.undo')}
        onCancel={() => setUndoing(null)}
        onConfirm={() => {
          undo.mutate(undoing!.id);
          setUndoing(null);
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
  hintInline: {fontSize: 12, color: colors.muted, marginTop: 2},
  hint: {fontSize: 12, color: colors.muted, marginTop: 6},
  error: {fontSize: 13, color: colors.error, marginTop: 6},
  okText: {color: '#047857'},
  okBox: {marginTop: 6, padding: 10, borderRadius: radius.sm, backgroundColor: '#ECFDF5', color: '#065F46', fontSize: 13},
  subtitle: {fontSize: 14, fontWeight: '700', color: colors.text, marginBottom: 6},
  block: {marginTop: 12},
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
  shareInput: {width: 110, paddingVertical: 6, textAlign: 'right'},
  invalid: {borderColor: colors.error},
  dateBox: {flexDirection: 'row', alignItems: 'center', gap: 8},
  dateText: {color: colors.text, fontWeight: '600'},
  segment: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    marginTop: 8,
    padding: 3,
    borderRadius: radius.pill,
    backgroundColor: '#F1F5F9',
  },
  segmentItem: {paddingVertical: 6, paddingHorizontal: 12, borderRadius: radius.pill},
  segmentOn: {backgroundColor: colors.card},
  segmentText: {fontSize: 13, color: colors.body, fontWeight: '600'},
  segmentTextOn: {color: colors.primaryDark},
  personRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 4},
  personToggle: {flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4},
  personName: {flex: 1, color: colors.text},
  actions: {flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 8},
  button: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  small: {paddingVertical: 5, paddingHorizontal: 10},
  buttonText: {color: '#fff', fontWeight: '700'},
  cancel: {backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border},
  cancelText: {color: colors.body, fontWeight: '700'},
  disabled: {opacity: 0.6},
  chartHead: {flexDirection: 'row', justifyContent: 'space-between'},
  dayTitle: {fontSize: 12, fontWeight: '700', color: colors.muted, marginBottom: 4},
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    marginTop: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
  },
  itemColumn: {padding: 10, marginBottom: 6, borderRadius: radius.sm, backgroundColor: colors.surface},
  itemRow: {flexDirection: 'row', alignItems: 'flex-start', gap: 8},
  detail: {marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.border, gap: 2},
  dot: {width: 10, height: 10, borderRadius: 5, marginTop: 5},
  itemBody: {flex: 1},
  itemName: {fontSize: 14, fontWeight: '600', color: colors.text},
  itemMeta: {fontSize: 12, color: colors.muted},
  itemAmount: {fontSize: 13, fontWeight: '700', color: colors.text},
  struck: {textDecorationLine: 'line-through', color: colors.muted},
  right: {alignItems: 'flex-end'},
  status: {fontSize: 11, fontWeight: '700'},
  icon: {padding: 4},
});
