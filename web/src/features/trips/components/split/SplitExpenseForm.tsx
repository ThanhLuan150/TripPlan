import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import DatePicker from '@/components/ui/DatePicker';
import DropdownSelect from '@/components/ui/DropdownSelect';
import FieldError from '@/components/ui/FieldError';
import {money} from '../../expenseFormat';
import {parseAmount} from '../../expenseValidation';
import {customRemaining, personName, splitEqual, splitErrors, type SplitForm} from '../../splitValidation';
import {EXPENSE_CATEGORIES, MAX_EXPENSE_NAME, type ExpenseCategory, type SplitType, type TripPerson} from '../../types';

const SPLITS: SplitType[] = ['equal', 'custom'];

// Add / edit form of a group expense: what was bought, who paid, who shares it and how (equal or custom).
// The values stay as typed when saving fails.
export default function SplitExpenseForm({
  initial,
  people,
  busy,
  editing,
  onSubmit,
  onCancel,
}: {
  initial: SplitForm;
  // the owner and the members of the trip
  people: TripPerson[];
  busy: boolean;
  editing: boolean;
  onSubmit: (form: SplitForm) => void;
  onCancel: () => void;
}) {
  const {t} = useTranslation();
  const [form, setForm] = useState(initial);
  const [touched, setTouched] = useState(false);
  const ids = people.map(person => person.id);
  const errors = touched ? splitErrors(form, ids) : {};
  const set = <K extends keyof SplitForm>(key: K, value: SplitForm[K]) => setForm(current => ({...current, [key]: value}));
  const err = (key: keyof typeof errors) => {
    const message = errors[key];
    return message ? String(t(message, {max: MAX_EXPENSE_NAME})) : undefined;
  };

  const toggle = (id: string) =>
    set('participants', form.participants.includes(id) ? form.participants.filter(x => x !== id) : [...form.participants, id]);
  const amount = parseAmount(form.amount);
  const equalShares = form.splitType === 'equal' ? splitEqual(amount, form.participants) : {};
  const remaining = customRemaining(form);

  return (
    <form
      noValidate
      aria-label={t(editing ? 'trips.split.form.editTitle' : 'trips.split.form.addTitle')}
      className="space-y-3 rounded-xl border border-brand-200 bg-brand-50/40 p-3"
      onSubmit={event => {
        event.preventDefault();
        setTouched(true);
        if (Object.keys(splitErrors(form, ids)).length === 0) {
          onSubmit(form);
        }
      }}>
      <h3 className="text-sm font-semibold text-slate-900">
        {t(editing ? 'trips.split.form.editTitle' : 'trips.split.form.addTitle')}
      </h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="text-sm text-slate-700">
          <label htmlFor="split-name">{t('trips.expenses.form.name')}</label>
          <input
            id="split-name"
            value={form.name}
            maxLength={MAX_EXPENSE_NAME + 20}
            aria-invalid={errors.name ? true : undefined}
            onChange={event => set('name', event.target.value)}
            className="field mt-1 block w-full"
          />
          <FieldError role="alert">{err('name')}</FieldError>
        </div>
        <div className="text-sm text-slate-700">
          <label htmlFor="split-amount">{t('trips.expenses.form.amount')}</label>
          <input
            id="split-amount"
            inputMode="numeric"
            value={form.amount}
            aria-invalid={errors.amount ? true : undefined}
            onChange={event => set('amount', event.target.value)}
            className="field mt-1 block w-full"
          />
          <FieldError role="alert">{err('amount')}</FieldError>
        </div>
        <div className="text-sm text-slate-700">
          <span>{t('trips.expenses.form.category')}</span>
          <DropdownSelect
            label={t('trips.expenses.form.category')}
            value={form.category}
            options={EXPENSE_CATEGORIES.map(value => ({value, label: t(`trips.expenses.categories.${value}`)}))}
            onChange={value => set('category', value as ExpenseCategory)}
            className="mt-1"
          />
        </div>
        <div className="text-sm text-slate-700">
          <span id="split-date-label">{t('trips.expenses.form.date')}</span>
          <div className="mt-1">
            <DatePicker
              name="splitDate"
              labelledBy="split-date-label"
              value={form.date}
              invalid={!!errors.date}
              onChange={value => set('date', value)}
            />
          </div>
          <FieldError role="alert">{err('date')}</FieldError>
        </div>
        <div className="text-sm text-slate-700 sm:col-span-2">
          <span>{t('trips.split.form.paidBy')}</span>
          <DropdownSelect
            label={t('trips.split.form.paidBy')}
            value={form.paidBy}
            options={people.map(person => ({value: person.id, label: personName(person)}))}
            onChange={value => set('paidBy', value)}
            className="mt-1"
          />
          <FieldError role="alert">{err('paidBy')}</FieldError>
        </div>
      </div>

      <fieldset className="text-sm text-slate-700">
        <legend className="font-medium">{t('trips.split.form.splitType')}</legend>
        <div className="mt-1 inline-flex rounded-full bg-slate-100 p-1" role="radiogroup" aria-label={t('trips.split.form.splitType')}>
          {SPLITS.map(type => (
            <button
              key={type}
              type="button"
              role="radio"
              aria-checked={form.splitType === type}
              onClick={() => set('splitType', type)}
              className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
                form.splitType === type ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600'
              }`}>
              {t(`trips.split.splitType.${type}`)}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="text-sm text-slate-700">
        <legend className="font-medium">{t('trips.split.form.participants')}</legend>
        <ul className="mt-1 space-y-1.5">
          {people.map(person => {
            const checked = form.participants.includes(person.id);
            return (
              <li key={person.id} className="flex items-center gap-2 rounded-lg bg-white px-3 py-1.5">
                <label className="flex min-w-0 flex-1 items-center gap-2">
                  <input type="checkbox" checked={checked} onChange={() => toggle(person.id)} />
                  <span className="truncate">{personName(person)}</span>
                </label>
                {checked && form.splitType === 'equal' && (
                  <span className="text-xs whitespace-nowrap text-slate-500">{money(equalShares[person.id] ?? 0)}</span>
                )}
                {checked && form.splitType === 'custom' && (
                  <input
                    inputMode="numeric"
                    aria-label={t('trips.split.form.shareOf', {name: personName(person)})}
                    value={form.amounts[person.id] ?? ''}
                    onChange={event => set('amounts', {...form.amounts, [person.id]: event.target.value})}
                    className="field w-32 py-1 text-right text-sm"
                  />
                )}
              </li>
            );
          })}
        </ul>
        <FieldError role="alert">{err('participants')}</FieldError>
        {form.splitType === 'custom' && (
          <p className={`mt-1 text-xs ${remaining === 0 ? 'text-emerald-700' : 'text-slate-500'}`} data-testid="split-remaining">
            {remaining === 0
              ? t('trips.split.form.remainingZero')
              : t(remaining > 0 ? 'trips.split.form.remainingLeft' : 'trips.split.form.remainingOver', {amount: money(Math.abs(remaining))})}
          </p>
        )}
        <FieldError role="alert">{err('shares')}</FieldError>
      </fieldset>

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
