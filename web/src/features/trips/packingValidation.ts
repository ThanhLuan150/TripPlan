import {
  MAX_PACKING_CATEGORY_NAME,
  MAX_PACKING_HINT,
  MAX_PACKING_NAME,
  MAX_PACKING_NOTE,
  MAX_PACKING_QUANTITY,
  type PackingItem,
  type PackingItemInput,
} from './types';

// The add / edit form of an item, as typed.
export interface PackingForm {
  name: string;
  category: string;
  quantity: string;
  note: string;
}

export type PackingErrors = Partial<Record<'name' | 'quantity' | 'note', string>>;

export const emptyPackingForm = (category = 'other'): PackingForm => ({name: '', category, quantity: '1', note: ''});

export const formOfItem = (item: PackingItem): PackingForm => ({
  name: item.name,
  category: item.category,
  quantity: String(item.quantity),
  note: item.note,
});

// Same rules as the backend (tripPackingService): a name of 1 to 80 characters, a whole quantity from 1 to 99, a note up
// to 200 characters. Values are error keys (translated by the form).
export const packingErrors = (form: PackingForm): PackingErrors => {
  const errors: PackingErrors = {};
  const name = form.name.trim();
  if (!name) {
    errors.name = 'trips.packing.errors.nameRequired';
  } else if (name.length > MAX_PACKING_NAME) {
    errors.name = 'trips.packing.errors.nameLong';
  }
  const quantity = Number(form.quantity);
  if (form.quantity.trim() === '' || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_PACKING_QUANTITY) {
    errors.quantity = 'trips.packing.errors.quantityInvalid';
  }
  if (form.note.trim().length > MAX_PACKING_NOTE) {
    errors.note = 'trips.packing.errors.noteLong';
  }
  return errors;
};

export const toPackingInput = (form: PackingForm): PackingItemInput => ({
  name: form.name.trim().replace(/\s+/g, ' '),
  category: form.category,
  quantity: Number(form.quantity),
  note: form.note.trim(),
});

// Error key for the name of an own category, or null when it is 1 to 40 characters.
export const categoryNameError = (value: string): 'trips.packing.errors.categoryNameInvalid' | null => {
  const name = value.trim();
  return name && name.length <= MAX_PACKING_CATEGORY_NAME ? null : 'trips.packing.errors.categoryNameInvalid';
};

// Error key for what the person tells the AI, or null when it is short enough.
export const packingHintError = (value: string): 'trips.packing.errors.hintLong' | null =>
  value.trim().length <= MAX_PACKING_HINT ? null : 'trips.packing.errors.hintLong';

// "T-Shirt" and "t-shirt" are the same thing, accents aside (what the backend counts as a repeated item)
export const normalizeName = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
