import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import DropdownSelect, {type DropdownOption} from '@/components/ui/DropdownSelect';
import FieldError from '@/components/ui/FieldError';
import {packingErrors, type PackingForm} from '../../packingValidation';
import {MAX_PACKING_NAME, MAX_PACKING_NOTE, MAX_PACKING_QUANTITY} from '../../types';

// Add / edit form of one item: name, how many, category and an optional note. The values stay as typed when saving fails.
export default function PackingItemForm({
  initial,
  categories,
  busy,
  editing,
  onSubmit,
  onCancel,
}: {
  initial: PackingForm;
  // the standard categories and the person's own, as dropdown options
  categories: DropdownOption[];
  busy: boolean;
  editing: boolean;
  onSubmit: (form: PackingForm) => void;
  onCancel: () => void;
}) {
  const {t} = useTranslation();
  const [form, setForm] = useState(initial);
  const [touched, setTouched] = useState(false);
  const errors = touched ? packingErrors(form) : {};
  const set = <K extends keyof PackingForm>(key: K, value: PackingForm[K]) => setForm(current => ({...current, [key]: value}));
  const err = (key: keyof typeof errors) => {
    const message = errors[key];
    return message ? String(t(message, {max: key === 'name' ? MAX_PACKING_NAME : key === 'note' ? MAX_PACKING_NOTE : MAX_PACKING_QUANTITY})) : undefined;
  };
  const title = t(editing ? 'trips.packing.form.editTitle' : 'trips.packing.form.addTitle');

  return (
    <form
      noValidate
      aria-label={title}
      className="space-y-3 rounded-xl border border-brand-200 bg-brand-50/40 p-3"
      onSubmit={event => {
        event.preventDefault();
        setTouched(true);
        if (Object.keys(packingErrors(form)).length === 0) {
          onSubmit(form);
        }
      }}>
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <div className="grid gap-3 sm:grid-cols-[1fr_7rem]">
        <div className="text-sm text-slate-700">
          <label htmlFor="packing-name">{t('trips.packing.form.name')}</label>
          <input
            id="packing-name"
            value={form.name}
            maxLength={MAX_PACKING_NAME + 20}
            aria-invalid={errors.name ? true : undefined}
            onChange={event => set('name', event.target.value)}
            className="field mt-1 block w-full"
          />
          <FieldError role="alert">{err('name')}</FieldError>
        </div>
        <div className="text-sm text-slate-700">
          <label htmlFor="packing-quantity">{t('trips.packing.form.quantity')}</label>
          <input
            id="packing-quantity"
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_PACKING_QUANTITY}
            value={form.quantity}
            aria-invalid={errors.quantity ? true : undefined}
            onChange={event => set('quantity', event.target.value)}
            className="field mt-1 block w-full"
          />
          <FieldError role="alert">{err('quantity')}</FieldError>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="text-sm text-slate-700">
          <span id="packing-category-label">{t('trips.packing.form.category')}</span>
          <DropdownSelect
            className="mt-1"
            label={t('trips.packing.form.category')}
            value={form.category}
            options={categories}
            onChange={value => set('category', value)}
          />
        </div>
        <div className="text-sm text-slate-700">
          <label htmlFor="packing-note">{t('trips.packing.form.note')}</label>
          <input
            id="packing-note"
            value={form.note}
            maxLength={MAX_PACKING_NOTE + 20}
            aria-invalid={errors.note ? true : undefined}
            onChange={event => set('note', event.target.value)}
            className="field mt-1 block w-full"
          />
          <FieldError role="alert">{err('note')}</FieldError>
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" className="btn btn-outline px-4 py-2 text-sm" onClick={onCancel}>
          {t('trips.packing.form.cancel')}
        </button>
        <button type="submit" className="btn btn-primary px-4 py-2 text-sm" disabled={busy}>
          {busy ? t('trips.packing.form.saving') : t('trips.packing.form.save')}
        </button>
      </div>
    </form>
  );
}
