import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {Text, TextInput, TouchableOpacity, View} from 'react-native';
import {MAX_PACKING_NAME, MAX_PACKING_NOTE, MAX_PACKING_QUANTITY} from '../../api';
import {PackingForm, packingErrors} from '../../lib/packing';
import DropdownInput from '../DropdownInput';
import FieldError from '../FieldError';
import {styles} from './styles';

export interface CategoryOption {
  value: string;
  label: string;
}

interface Props {
  initial: PackingForm;
  // the standard categories and the person's own
  categories: CategoryOption[];
  isEdit: boolean;
  busy: boolean;
  onSubmit: (form: PackingForm) => void;
  onCancel: () => void;
}

// Add / edit form of one item: name, how many, category and an optional note. The values stay as typed when
// saving fails.
export default function ItemForm({initial, categories, isEdit, busy, onSubmit, onCancel}: Props) {
  const {t} = useTranslation();
  const [form, setForm] = useState(initial);
  const [touched, setTouched] = useState(false);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const errors = touched ? packingErrors(form) : {};
  const set = <K extends keyof PackingForm>(key: K, value: PackingForm[K]) =>
    setForm(current => ({...current, [key]: value}));
  const err = (key: keyof typeof errors, max: number) =>
    errors[key] ? t(errors[key] as string, {max}) : false;
  const current = categories.find(option => option.value === form.category);

  const submit = () => {
    setTouched(true);
    if (Object.keys(packingErrors(form)).length === 0) {
      onSubmit(form);
    }
  };

  return (
    <View style={styles.form}>
      <Text style={styles.subtitle}>
        {t(isEdit ? 'trips.packing.form.editTitle' : 'trips.packing.form.addTitle')}
      </Text>

      <Text style={styles.label}>{t('trips.packing.form.name')}</Text>
      <TextInput
        value={form.name}
        onChangeText={v => set('name', v)}
        accessibilityLabel={t('trips.packing.form.name')}
        maxLength={MAX_PACKING_NAME + 20}
        style={[styles.input, !!errors.name && styles.invalid]}
      />
      <FieldError message={err('name', MAX_PACKING_NAME)} />

      <Text style={styles.label}>{t('trips.packing.form.quantity')}</Text>
      <TextInput
        value={form.quantity}
        onChangeText={v => set('quantity', v)}
        keyboardType="number-pad"
        accessibilityLabel={t('trips.packing.form.quantity')}
        style={[styles.input, !!errors.quantity && styles.invalid]}
      />
      <FieldError message={err('quantity', MAX_PACKING_QUANTITY)} />

      <Text style={styles.label}>{t('trips.packing.form.category')}</Text>
      <DropdownInput
        icon="pricetag-outline"
        value={current?.label ?? ''}
        placeholder={t('trips.packing.form.category')}
        editable={false}
        open={categoryOpen}
        options={categories.map(option => option.label)}
        onToggle={() => setCategoryOpen(open => !open)}
        onPick={label => {
          set('category', categories.find(option => option.label === label)!.value);
          setCategoryOpen(false);
        }}
      />

      <Text style={styles.label}>{t('trips.packing.form.note')}</Text>
      <TextInput
        value={form.note}
        onChangeText={v => set('note', v)}
        accessibilityLabel={t('trips.packing.form.note')}
        maxLength={MAX_PACKING_NOTE + 20}
        style={[styles.input, !!errors.note && styles.invalid]}
      />
      <FieldError message={err('note', MAX_PACKING_NOTE)} />

      <View style={styles.actions}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('trips.packing.form.cancel')}
          style={[styles.button, styles.cancel]}
          onPress={onCancel}>
          <Text style={styles.cancelText}>{t('trips.packing.form.cancel')}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('trips.packing.form.save')}
          disabled={busy}
          style={[styles.button, busy && styles.disabled]}
          onPress={submit}>
          <Text style={styles.buttonText}>
            {t(busy ? 'trips.packing.form.saving' : 'trips.packing.form.save')}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
