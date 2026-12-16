import {
  MAX_PACKING_CATEGORY_NAME,
  MAX_PACKING_HINT,
  MAX_PACKING_NAME,
  MAX_PACKING_NOTE,
  MAX_PACKING_QUANTITY,
  PACKING_CATEGORIES,
  PackingItem,
  PackingItemInput,
  PackingList,
  PackingProgress,
} from '../api';

// The add / edit form of an item, as typed.
export interface PackingForm {
  name: string;
  category: string;
  quantity: string;
  note: string;
}

export type PackingErrors = Partial<Record<'name' | 'quantity' | 'note', string>>;

export const emptyPackingForm = (category = 'other'): PackingForm => ({
  name: '',
  category,
  quantity: '1',
  note: '',
});

export const formOfItem = (item: PackingItem): PackingForm => ({
  name: item.name,
  category: item.category,
  quantity: String(item.quantity),
  note: item.note,
});

// Same rules as the backend (tripPackingService) and the web app: a name of 1 to 80 characters, a whole quantity
// from 1 to 99, a note up to 200 characters. Values are error keys (translated by the form).
export const packingErrors = (form: PackingForm): PackingErrors => {
  const errors: PackingErrors = {};
  const name = form.name.trim();
  if (!name) {
    errors.name = 'trips.packing.errors.nameRequired';
  } else if (name.length > MAX_PACKING_NAME) {
    errors.name = 'trips.packing.errors.nameLong';
  }
  const quantity = Number(form.quantity);
  if (
    form.quantity.trim() === '' ||
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > MAX_PACKING_QUANTITY
  ) {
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
export const categoryNameError = (value: string) => {
  const name = value.trim();
  return name && name.length <= MAX_PACKING_CATEGORY_NAME
    ? null
    : 'trips.packing.errors.categoryNameInvalid';
};

// Error key for what the person tells the AI, or null when it is short enough.
export const packingHintError = (value: string) =>
  value.trim().length <= MAX_PACKING_HINT ? null : 'trips.packing.errors.hintLong';

// The same arithmetic as the backend: overall and per category (the standard ones that have items, and every
// own category). Used to update the screen at once when an item is ticked, before the answer of the server.
export const progressOf = (items: PackingItem[], customIds: string[]): PackingProgress => {
  const total = items.length;
  const packed = items.filter(item => item.packed).length;
  const byCategory = [...PACKING_CATEGORIES, ...customIds]
    .map(category => {
      const inside = items.filter(item => item.category === category);
      return {
        category: category as string,
        total: inside.length,
        packed: inside.filter(item => item.packed).length,
      };
    })
    .filter(row => row.total > 0 || customIds.includes(row.category));
  return {
    total,
    packed,
    percent: total ? Math.round((packed * 100) / total) : 0,
    complete: total > 0 && packed === total,
    byCategory,
  };
};

// The list with one item marked / unmarked and the progress recounted.
export const withPacked = (list: PackingList, itemId: string, packed: boolean): PackingList => {
  const items = list.items.map(item =>
    item.id === itemId
      ? {...item, packed, packedAt: packed ? new Date().toISOString() : null}
      : item,
  );
  return {
    ...list,
    items,
    progress: progressOf(
      items,
      list.customCategories.map(category => category.id),
    ),
  };
};

// Why no AI suggestions came back (the list is untouched in every case). The AI errors come first: an AI outage
// is a 503 too.
export const packingAiErrorKey = (error: unknown) => {
  const response = (error as {response?: {status?: number; data?: {code?: string}}})?.response;
  if (response?.data?.code === 'AI_INVALID_RESPONSE' || response?.status === 502) {
    return 'trips.packing.ai.invalid';
  }
  return response?.data?.code?.startsWith('AI_')
    ? 'trips.packing.ai.unavailable'
    : 'trips.packing.ai.failed';
};

const ERROR_KEYS: Record<string, string> = {
  ITEM_EXISTS: 'trips.packing.errors.duplicate',
  LIMIT: 'trips.packing.errors.limit',
  CATEGORY_EXISTS: 'trips.packing.errors.categoryExists',
};

// A reason the backend gave that the app explains in its own words (a repeated item, a full list...), or null.
export const packingErrorKey = (error: unknown): string | null => {
  const code = (error as {response?: {data?: {code?: string}}})?.response?.data?.code;
  return (code && ERROR_KEYS[code]) || null;
};
