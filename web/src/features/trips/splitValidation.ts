import {expenseErrors, parseAmount, type ExpenseErrors, type ExpenseForm} from './expenseValidation';
import type {SplitExpense, SplitExpenseInput, SplitType} from './types';

// The form of a group expense: an ordinary expense plus who paid and who shares it.
export interface SplitForm extends ExpenseForm {
  paidBy: string;
  splitType: SplitType;
  // the ids of the people who share the expense
  participants: string[];
  // custom split: what each person owes, as typed (by id)
  amounts: Record<string, string>;
}

export type SplitErrors = ExpenseErrors & {participants?: string; shares?: string; paidBy?: string};

// The same arithmetic as the backend (backend/src/services/expenseSplit.js): whole VND, the remainder of
// the division goes one VND at a time to the first people, so the parts always add up to the whole.
export const splitEqual = (amount: number, ids: string[]): Record<string, number> => {
  const unique = [...new Set(ids)];
  if (!Number.isInteger(amount) || amount < 1 || unique.length === 0) {
    return {};
  }
  const base = Math.floor(amount / unique.length);
  const extra = amount - base * unique.length;
  return Object.fromEntries(unique.map((id, index) => [id, base + (index < extra ? 1 : 0)]));
};

// what the chosen people owe, as typed, added up (a person with nothing valid typed counts 0)
export const customTotal = (form: Pick<SplitForm, 'participants' | 'amounts'>): number =>
  form.participants.reduce((sum, id) => {
    const value = parseAmount(form.amounts[id] ?? '');
    return sum + (Number.isInteger(value) && value > 0 ? value : 0);
  }, 0);

// how much of the expense is still not given to anybody (negative: too much was given)
export const customRemaining = (form: SplitForm): number => {
  const amount = parseAmount(form.amount);
  return (Number.isInteger(amount) ? amount : 0) - customTotal(form);
};

export const splitErrors = (form: SplitForm, members: string[]): SplitErrors => {
  const errors: SplitErrors = {...expenseErrors(form)};
  if (!members.includes(form.paidBy)) {
    errors.paidBy = 'trips.split.errors.payerRequired';
  }
  if (form.participants.length === 0) {
    errors.participants = 'trips.split.errors.participantsRequired';
  } else if (form.participants.some(id => !members.includes(id))) {
    errors.participants = 'trips.split.errors.participantsInvalid';
  } else if (form.splitType === 'custom') {
    const values = form.participants.map(id => parseAmount(form.amounts[id] ?? ''));
    if (values.some(value => !Number.isInteger(value) || value < 1)) {
      errors.shares = 'trips.split.errors.shareInvalid';
    } else if (!errors.amount && customRemaining(form) !== 0) {
      errors.shares = 'trips.split.errors.sharesMismatch';
    }
  }
  return errors;
};

export const toSplitInput = (form: SplitForm): SplitExpenseInput => ({
  name: form.name.trim(),
  amount: parseAmount(form.amount),
  category: form.category,
  date: form.date,
  location: form.location.trim(),
  note: form.note.trim(),
  splitType: form.splitType,
  paidBy: form.paidBy,
  participants:
    form.splitType === 'equal'
      ? form.participants
      : form.participants.map(userId => ({userId, amount: parseAmount(form.amounts[userId] ?? '')})),
});

// the form of an expense that is being edited
export const formOfSplit = (expense: SplitExpense): SplitForm => ({
  name: expense.name,
  amount: String(expense.amount),
  category: expense.category,
  date: expense.date,
  location: expense.location,
  note: expense.note,
  paidBy: expense.paidBy.id,
  splitType: expense.splitType,
  participants: expense.shares.map(share => share.user.id),
  amounts: Object.fromEntries(expense.shares.map(share => [share.user.id, String(share.amount)])),
});

export const personName = (person: {fullname: string; username: string}) => person.fullname || person.username;
