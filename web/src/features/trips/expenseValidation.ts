import {
  EXPENSE_CATEGORIES,
  MAX_EXPENSE_AMOUNT,
  MAX_EXPENSE_LOCATION,
  MAX_EXPENSE_NAME,
  MAX_EXPENSE_NOTE,
  type ExpenseCategory,
  type ExpenseInput,
} from './types';

export interface ExpenseForm {
  name: string;
  amount: string;
  category: ExpenseCategory;
  date: string;
  location: string;
  note: string;
}

export type ExpenseErrors = Partial<Record<keyof ExpenseForm, string>>;

// An amount as typed: digits only (the user may type 1.500.000 or 1,500,000), a whole number from 1.
export const parseAmount = (value: string): number => Number(value.replace(/[.,\s]/g, ''));

const validDay = (value: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return false;
  }
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day && year >= 2000 && year <= 2100;
};

// Error keys per field of the add / edit form (empty object: the form can be saved)
export const expenseErrors = (form: ExpenseForm): ExpenseErrors => {
  const errors: ExpenseErrors = {};
  const name = form.name.trim();
  if (!name) {
    errors.name = 'trips.expenses.errors.nameRequired';
  } else if (name.length > MAX_EXPENSE_NAME) {
    errors.name = 'trips.expenses.errors.nameTooLong';
  }
  const amount = parseAmount(form.amount);
  if (!form.amount.trim() || !Number.isInteger(amount) || amount < 1 || amount > MAX_EXPENSE_AMOUNT) {
    errors.amount = 'trips.expenses.errors.amountInvalid';
  }
  if (!EXPENSE_CATEGORIES.includes(form.category)) {
    errors.category = 'trips.expenses.errors.categoryInvalid';
  }
  if (!validDay(form.date)) {
    errors.date = 'trips.expenses.errors.dateInvalid';
  }
  if (form.location.trim().length > MAX_EXPENSE_LOCATION) {
    errors.location = 'trips.expenses.errors.locationTooLong';
  }
  if (form.note.trim().length > MAX_EXPENSE_NOTE) {
    errors.note = 'trips.expenses.errors.noteTooLong';
  }
  return errors;
};

export const toExpenseInput = (form: ExpenseForm): ExpenseInput => ({
  name: form.name.trim(),
  amount: parseAmount(form.amount),
  category: form.category,
  date: form.date,
  location: form.location.trim(),
  note: form.note.trim(),
});
