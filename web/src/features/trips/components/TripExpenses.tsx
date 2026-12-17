import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {useMemo, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {Link} from 'react-router-dom';
import {routes} from '@/app/routes';
import {
  IoAddOutline,
  IoCreateOutline,
  IoDownloadOutline,
  IoReceiptOutline,
  IoSwapHorizontalOutline,
  IoTrashOutline,
} from 'react-icons/io5';
import ConfirmModal from '@/components/ui/ConfirmModal';
import DatePicker from '@/components/ui/DatePicker';
import DropdownSelect from '@/components/ui/DropdownSelect';
import FieldError from '@/components/ui/FieldError';
import Toast from '@/components/ui/Toast';
import {connectionErrorKey} from '@/lib/apiClient';
import {formatDate, toInputDate} from '@/lib/date';
import {safeFileName, saveBlob} from '@/lib/download';
import {currencyApi} from '@/features/currency/api/currencyApi';
import CurrencyConverter from '@/features/currency/components/CurrencyConverter';
import CurrencySelect from '@/features/currency/components/CurrencySelect';
import DisplayCurrencyPicker from '@/features/currency/components/DisplayCurrencyPicker';
import RateNote from '@/features/currency/components/RateNote';
import {currencyErrorKey, formatMoney, parseMoney, rateLine, roundMoney} from '@/features/currency/format';
import {useDisplayCurrency, useExchangeRate} from '@/features/currency/hooks';
import {LEDGER_CURRENCY} from '@/features/currency/types';
import {tripsApi} from '../api/tripsApi';
import {BAR, money, paidOf} from '../expenseFormat';
import ExpenseSummaryCard from './ExpenseSummaryCard';
import {expenseErrors, toExpenseInput, type ExpenseForm} from '../expenseValidation';
import {
  EXPENSE_CATEGORIES,
  MAX_EXPENSE_LOCATION,
  MAX_EXPENSE_NAME,
  MAX_EXPENSE_NOTE,
  type Expense,
  type ExpenseCategory,
} from '../types';

// a new expense starts in the default currency of the trip
const emptyForm = (currency = LEDGER_CURRENCY): ExpenseForm => ({
  name: '',
  amount: '',
  currency,
  category: 'food',
  date: toInputDate(new Date()),
  location: '',
  note: '',
});
// editing shows what was PAID (original amount and currency), not the VND value
const formOf = (expense: Expense): ExpenseForm => ({
  name: expense.name,
  amount: String(paidOf(expense).amount),
  currency: paidOf(expense).currency,
  category: expense.category,
  date: expense.date,
  location: expense.location,
  note: expense.note,
});

// Add / edit form of one expense. The values stay as typed when saving fails.
function ExpenseFormPanel({
  initial,
  busy,
  onSubmit,
  onCancel,
}: {
  initial: ExpenseForm;
  busy: boolean;
  onSubmit: (form: ExpenseForm) => void;
  onCancel: () => void;
}) {
  const {t} = useTranslation();
  const [form, setForm] = useState(initial);
  const [touched, setTouched] = useState(false);
  const errors = touched ? expenseErrors(form) : {};
  const set = <K extends keyof ExpenseForm>(key: K, value: ExpenseForm[K]) => setForm(current => ({...current, [key]: value}));
  const err = (key: keyof ExpenseForm) => {
    const message = errors[key];
    return message ? String(t(message, {max: MAX_EXPENSE_NAME})) : undefined;
  };
  const categoryOptions = EXPENSE_CATEGORIES.map(value => ({
    value,
    label: t(`trips.expenses.categories.${value}`),
  }));
  const currency = form.currency ?? LEDGER_CURRENCY;
  const foreign = currency !== LEDGER_CURRENCY;
  // what the amount is worth in VND today (the rate is fixed with the expense when it is saved)
  const rate = useExchangeRate(currency, LEDGER_CURRENCY, foreign);
  const typed = parseMoney(form.amount, currency);
  const preview =
    foreign && rate.data && Number.isFinite(typed) && typed > 0
      ? Math.max(1, roundMoney(typed * rate.data.rate, LEDGER_CURRENCY))
      : null;

  return (
    <form
      noValidate
      aria-label={t(initial.name ? 'trips.expenses.form.editTitle' : 'trips.expenses.form.addTitle')}
      className="space-y-3 rounded-xl border border-brand-200 bg-brand-50/40 p-3"
      onSubmit={event => {
        event.preventDefault();
        setTouched(true);
        if (Object.keys(expenseErrors(form)).length === 0) {
          onSubmit(form);
        }
      }}>
      <h3 className="text-sm font-semibold text-slate-900">
        {t(initial.name ? 'trips.expenses.form.editTitle' : 'trips.expenses.form.addTitle')}
      </h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="text-sm text-slate-700">
          <label htmlFor="expense-name">{t('trips.expenses.form.name')}</label>
          <input
            id="expense-name"
            value={form.name}
            maxLength={MAX_EXPENSE_NAME + 20}
            aria-invalid={errors.name ? true : undefined}
            onChange={event => set('name', event.target.value)}
            className="field mt-1 block w-full"
          />
          <FieldError role="alert">{err('name')}</FieldError>
        </div>
        <div className="text-sm text-slate-700">
          <label htmlFor="expense-amount">{t('trips.expenses.form.amount')}</label>
          <input
            id="expense-amount"
            inputMode={foreign ? 'decimal' : 'numeric'}
            value={form.amount}
            aria-invalid={errors.amount ? true : undefined}
            onChange={event => set('amount', event.target.value)}
            className="field mt-1 block w-full"
          />
          <FieldError role="alert">{err('amount')}</FieldError>
        </div>
        <div className="text-sm text-slate-700">
          <span>{t('trips.expenses.form.currency')}</span>
          <CurrencySelect
            label={t('trips.expenses.form.currency')}
            value={currency}
            onChange={code => set('currency', code)}
            className="mt-1"
          />
        </div>
        {foreign && (
          <div className="space-y-1 sm:col-span-2" data-testid="expense-rate-preview">
            {rate.isError ? (
              <p role="alert" className="text-xs font-medium text-rose-600">
                {t(currencyErrorKey(rate.error))}
              </p>
            ) : rate.data ? (
              <>
                {preview !== null && (
                  <p className="text-sm font-semibold text-slate-800" data-testid="expense-ledger-preview">
                    {t('trips.expenses.form.worth', {
                      amount: formatMoney(preview, LEDGER_CURRENCY),
                    })}
                  </p>
                )}
                <RateNote rate={rate.data} />
                <p className="text-xs text-slate-500">{t('trips.expenses.form.rateFixed')}</p>
              </>
            ) : (
              <p className="text-xs text-slate-500">{t('currency.loading')}</p>
            )}
          </div>
        )}
        <div className="text-sm text-slate-700">
          <span id="expense-category-label">{t('trips.expenses.form.category')}</span>
          <DropdownSelect
            label={t('trips.expenses.form.category')}
            value={form.category}
            options={categoryOptions}
            onChange={value => set('category', value as ExpenseCategory)}
            className="mt-1"
          />
        </div>
        <div className="text-sm text-slate-700">
          <span id="expense-date-label">{t('trips.expenses.form.date')}</span>
          <div className="mt-1">
            <DatePicker
              name="expenseDate"
              labelledBy="expense-date-label"
              value={form.date}
              invalid={!!errors.date}
              onChange={value => set('date', value)}
            />
          </div>
          <FieldError role="alert">{err('date')}</FieldError>
        </div>
        <div className="text-sm text-slate-700">
          <label htmlFor="expense-location">
            {t('trips.expenses.form.location')} <span className="text-xs text-slate-400">({t('trips.expenses.form.optional')})</span>
          </label>
          <input
            id="expense-location"
            value={form.location}
            maxLength={MAX_EXPENSE_LOCATION + 20}
            aria-invalid={errors.location ? true : undefined}
            onChange={event => set('location', event.target.value)}
            className="field mt-1 block w-full"
          />
          <FieldError role="alert">{errors.location ? String(t(errors.location, {max: MAX_EXPENSE_LOCATION})) : undefined}</FieldError>
        </div>
        <div className="text-sm text-slate-700">
          <label htmlFor="expense-note">
            {t('trips.expenses.form.note')} <span className="text-xs text-slate-400">({t('trips.expenses.form.optional')})</span>
          </label>
          <input
            id="expense-note"
            value={form.note}
            maxLength={MAX_EXPENSE_NOTE + 20}
            aria-invalid={errors.note ? true : undefined}
            onChange={event => set('note', event.target.value)}
            className="field mt-1 block w-full"
          />
          <FieldError role="alert">{errors.note ? String(t(errors.note, {max: MAX_EXPENSE_NOTE})) : undefined}</FieldError>
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" className="btn btn-outline px-4 py-2 text-sm" onClick={onCancel}>
          {t('common.cancel')}
        </button>
        <button type="submit" className="btn btn-primary px-4 py-2 text-sm" disabled={busy}>
          {busy ? t('trips.expenses.form.saving') : t('trips.expenses.form.save')}
        </button>
      </div>
    </form>
  );
}

// The money of one expense: what was paid first, then what it is worth (VND at the rate of the day it was recorded), or the
// amount in the currency the list is shown in with the original under it.
function ExpenseAmount({expense, shown}: {expense: Expense; shown?: string}) {
  const paid = paidOf(expense);
  const foreign = paid.currency !== LEDGER_CURRENCY;
  const line = foreign ? rateLine(paid.currency, LEDGER_CURRENCY, paid.rate) : '';
  return (
    <span className="text-right whitespace-nowrap" data-testid={`expense-amount-${expense._id}`}>
      {shown && expense.displayAmount !== undefined ? (
        <>
          <span className="block text-sm font-semibold text-slate-900">{money(expense.displayAmount, shown)}</span>
          {paid.currency !== shown && (
            <span className="block text-xs text-slate-500" data-testid="expense-original">
              {money(paid.amount, paid.currency)}
            </span>
          )}
        </>
      ) : (
        <>
          <span className="block text-sm font-semibold text-slate-900">{money(paid.amount, paid.currency)}</span>
          {foreign && (
            <span className="block text-xs text-slate-500" data-testid="expense-ledger" title={line}>
              ≈ {money(expense.amount)}
            </span>
          )}
        </>
      )}
      {foreign && (
        <span className="block text-[11px] text-slate-400" data-testid="expense-rate">
          {line}
        </span>
      )}
    </span>
  );
}

// The expense tracker of a trip: add, edit, delete, filter by day and category, compare with the AI
// budget and export the report. Only the owner reaches this page; the backend enforces it on every request.
export default function TripExpenses({tripId, tripName}: {tripId: string; tripName?: string}) {
  const {t, i18n} = useTranslation();
  const queryClient = useQueryClient();
  const [day, setDay] = useState('');
  const [category, setCategory] = useState('');
  // null: form closed, 'new': adding, otherwise the expense being edited
  const [editing, setEditing] = useState<Expense | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Expense | null>(null);
  const [exporting, setExporting] = useState(false);
  const [converter, setConverter] = useState(false);
  // the currency the money is SHOWN in (VND = as recorded); a display choice, nothing recorded changes
  const [display, setDisplay] = useDisplayCurrency(tripId);

  const filter = {
    ...(day && {from: day, to: day}),
    ...(category && {category: category as ExpenseCategory}),
    ...(display !== LEDGER_CURRENCY && {currency: display}),
  };
  const list = useQuery({
    queryKey: ['tripExpenses', tripId, filter],
    queryFn: () => tripsApi.expenses(tripId, filter),
  });
  const summary = useQuery({
    queryKey: ['tripExpenseSummary', tripId, display],
    queryFn: () => (display === LEDGER_CURRENCY ? tripsApi.expenseSummary(tripId) : tripsApi.expenseSummary(tripId, display)),
  });
  const tripCurrency = list.data?.tripCurrency ?? LEDGER_CURRENCY;
  const shown = list.data?.display?.currency;

  const reload = () => {
    queryClient.invalidateQueries({queryKey: ['tripExpenses', tripId]});
    queryClient.invalidateQueries({queryKey: ['tripExpenseSummary', tripId]});
  };
  const fail = (fallbackKey: string) => (error: unknown) =>
    Toast.show({
      type: 'error',
      text1: t('common.failed'),
      text2: t(connectionErrorKey(error) ?? fallbackKey),
    });

  const save = useMutation({
    mutationFn: (form: ExpenseForm) =>
      editing && editing !== 'new'
        ? tripsApi.updateExpense(tripId, editing._id, toExpenseInput(form))
        : tripsApi.addExpense(tripId, toExpenseInput(form)),
    onSuccess: () => {
      setEditing(null);
      reload();
    },
    onError: fail('trips.expenses.errors.saveFailed'),
  });
  // the default currency of the trip (owner): new expenses start with it; recorded expenses never change
  const setTripCurrency = useMutation({
    mutationFn: (code: string) => currencyApi.setTripCurrency(tripId, code),
    onSuccess: () => queryClient.invalidateQueries({queryKey: ['tripExpenses', tripId]}),
    onError: fail('currency.trip.failed'),
  });
  const remove = useMutation({
    mutationFn: (id: string) => tripsApi.removeExpense(tripId, id),
    onSuccess: reload,
    onError: fail('trips.expenses.errors.deleteFailed'),
  });

  // the button is disabled while exporting, so it cannot start twice
  const exportPdf = async () => {
    setExporting(true);
    try {
      const blob = await tripsApi.exportExpensesPdf(tripId, i18n.resolvedLanguage ?? 'vi');
      saveBlob(blob, `${safeFileName(tripName, 'trip')}-${t('trips.expenses.fileSuffix')}.pdf`);
    } catch (error) {
      fail('trips.expenses.errors.exportFailed')(error);
    } finally {
      setExporting(false);
    }
  };

  // expenses of the list grouped by day, newest day first (the server already sorts them)
  const items = list.data?.expenses;
  const groups = useMemo(() => {
    const byDay = new Map<string, Expense[]>();
    for (const expense of items ?? []) {
      byDay.set(expense.date, [...(byDay.get(expense.date) ?? []), expense]);
    }
    return [...byDay.entries()];
  }, [items]);

  const dayOptions = [
    {value: '', label: t('trips.expenses.filters.allDays')},
    ...(summary.data?.byDay ?? []).map(d => ({value: d.date, label: formatDate(d.date)})).reverse(),
  ];
  const categoryOptions = [
    {value: '', label: t('trips.expenses.filters.allCategories')},
    ...EXPENSE_CATEGORIES.map(value => ({
      value,
      label: t(`trips.expenses.categories.${value}`),
    })),
  ];
  const filtered = day !== '' || category !== '';

  return (
    <section className="card space-y-4 p-4" aria-labelledby="trip-expenses-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="trip-expenses-title" className="flex items-center gap-2 font-semibold text-slate-900">
          <IoReceiptOutline size={18} />
          {t('trips.expenses.title')}
        </h2>
        <div className="flex gap-2">
          <button
            type="button"
            className="btn btn-outline flex items-center gap-1 px-3 py-2 text-sm"
            disabled={exporting}
            onClick={exportPdf}>
            <IoDownloadOutline size={16} />
            {t(exporting ? 'trips.expenses.exporting' : 'trips.expenses.exportPdf')}
          </button>
          <button type="button" className="btn btn-primary flex items-center gap-1 px-3 py-2 text-sm" onClick={() => setEditing('new')}>
            <IoAddOutline size={16} />
            {t('trips.expenses.add')}
          </button>
        </div>
      </div>
      <p className="text-xs text-slate-500">{t('trips.expenses.hint')}</p>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2" data-testid="currency-bar">
        <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
          <span>{t('currency.trip.label')}</span>
          <CurrencySelect
            label={t('currency.trip.label')}
            value={tripCurrency}
            onChange={code => setTripCurrency.mutate(code)}
            className="w-28"
          />
        </div>
        <DisplayCurrencyPicker value={display} onChange={setDisplay} />
        <button
          type="button"
          aria-expanded={converter}
          className="btn btn-outline flex items-center gap-1 px-3 py-1.5 text-sm"
          onClick={() => setConverter(!converter)}>
          <IoSwapHorizontalOutline size={16} />
          {t('currency.converter.title')}
        </button>
      </div>
      {converter && (
        <div className="rounded-xl border border-slate-200 p-3">
          <CurrencyConverter initialFrom={tripCurrency === LEDGER_CURRENCY ? 'USD' : tripCurrency} initialTo={LEDGER_CURRENCY} />
        </div>
      )}
      {list.data?.display && (
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600" data-testid="display-note">
          {t('currency.display.note', {currency: list.data.display.currency})}{' '}
          <RateNote rate={list.data.display.rate} className="mt-1" />
        </p>
      )}
      {list.isError && display !== LEDGER_CURRENCY && (
        <p role="alert" className="text-xs font-medium text-rose-600">
          {t(currencyErrorKey(list.error))}
        </p>
      )}

      {summary.isError ? (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
          <span>{t('trips.expenses.loadFailed')}</span>
          <button type="button" className="font-semibold underline" onClick={() => summary.refetch()}>
            {t('trips.expenses.retry')}
          </button>
        </div>
      ) : summary.data ? (
        <>
          <ExpenseSummaryCard summary={summary.data} compact />
          <Link to={routes.BudgetOverviewScreen(tripId)} className="inline-block text-sm font-semibold text-brand-700 underline">
            {t('trips.expenses.overviewLink')}
          </Link>
        </>
      ) : (
        <div className="h-20 animate-pulse rounded-xl bg-slate-100" />
      )}

      {editing && (
        <ExpenseFormPanel
          key={editing === 'new' ? 'new' : editing._id}
          initial={editing === 'new' ? emptyForm(tripCurrency) : formOf(editing)}
          busy={save.isPending}
          onSubmit={form => save.mutate(form)}
          onCancel={() => setEditing(null)}
        />
      )}

      <div className="flex flex-wrap items-center gap-2">
        <DropdownSelect
          label={t('trips.expenses.filters.day')}
          value={day}
          options={dayOptions}
          onChange={setDay}
          className="w-44 text-sm"
        />
        <DropdownSelect
          label={t('trips.expenses.filters.category')}
          value={category}
          options={categoryOptions}
          onChange={setCategory}
          className="w-48 text-sm"
        />
        {filtered && (
          <button
            type="button"
            className="text-sm font-semibold text-brand-700 underline"
            onClick={() => {
              setDay('');
              setCategory('');
            }}>
            {t('trips.expenses.filters.clear')}
          </button>
        )}
        {list.data && filtered && (
          <span className="ml-auto text-sm text-slate-600" data-testid="expense-filtered-total">
            {t('trips.expenses.filters.total', {
              amount: list.data.display
                ? money(list.data.display.total, list.data.display.currency)
                : money(list.data.total, list.data.currency),
            })}
          </span>
        )}
      </div>

      {list.isLoading && <div className="h-12 animate-pulse rounded-xl bg-slate-100" />}
      {list.isError && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
          <span>{t('trips.expenses.loadFailed')}</span>
          <button type="button" className="font-semibold underline" onClick={() => list.refetch()}>
            {t('trips.expenses.retry')}
          </button>
        </div>
      )}
      {items?.length === 0 && (
        <p className="text-sm text-slate-500">{t(filtered ? 'trips.expenses.emptyFiltered' : 'trips.expenses.empty')}</p>
      )}

      <div className="space-y-3">
        {groups.map(([date, items]) => (
          <div key={date} data-testid={`expense-day-${date}`}>
            <div className="mb-1 flex justify-between text-xs font-semibold text-slate-500">
              <span>{formatDate(date)}</span>
              <span>
                {shown
                  ? money(
                      roundMoney(
                        items.reduce((sum, e) => sum + (e.displayAmount ?? 0), 0),
                        shown,
                      ),
                      shown,
                    )
                  : money(items.reduce((sum, e) => sum + e.amount, 0))}
              </span>
            </div>
            <ul className="space-y-2">
              {items.map(expense => (
                <li key={expense._id} className="flex items-start gap-2 rounded-xl bg-slate-50 p-3">
                  <span className={`mt-1.5 size-2.5 shrink-0 rounded-full ${BAR[expense.category]}`} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium break-words text-slate-900">{expense.name}</p>
                    <p className="text-xs text-slate-500">
                      {t(`trips.expenses.categories.${expense.category}`)}
                      {expense.location && ` · ${expense.location}`}
                    </p>
                    {expense.note && <p className="mt-0.5 text-xs break-words text-slate-500">{expense.note}</p>}
                  </div>
                  <ExpenseAmount expense={expense} shown={shown} />
                  <button
                    type="button"
                    aria-label={`${t('trips.expenses.edit')}: ${expense.name}`}
                    title={t('trips.expenses.edit')}
                    onClick={() => setEditing(expense)}
                    className="grid size-8 place-items-center rounded-full text-slate-500 transition hover:bg-slate-200">
                    <IoCreateOutline size={17} />
                  </button>
                  <button
                    type="button"
                    aria-label={`${t('trips.expenses.remove')}: ${expense.name}`}
                    title={t('trips.expenses.remove')}
                    onClick={() => setDeleting(expense)}
                    className="grid size-8 place-items-center rounded-full text-rose-500 transition hover:bg-rose-100">
                    <IoTrashOutline size={17} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <ConfirmModal
        visible={deleting !== null}
        danger
        title={t('trips.expenses.deleteTitle')}
        confirmText={t('common.delete')}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) {
            remove.mutate(deleting._id);
          }
          setDeleting(null);
        }}>
        <p className="text-center text-sm text-slate-600">{t('trips.expenses.deleteText', {name: deleting?.name ?? ''})}</p>
      </ConfirmModal>
    </section>
  );
}
