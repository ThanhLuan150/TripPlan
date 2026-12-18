import {formatMoney} from '@/features/currency/format';
import type {Expense, ExpenseCategory} from './types';

// bar colors per category (literal class names so Tailwind keeps them)
export const BAR: Record<ExpenseCategory, string> = {
  transport: 'bg-sky-500',
  accommodation: 'bg-violet-500',
  food: 'bg-amber-500',
  activities: 'bg-emerald-500',
  shopping: 'bg-pink-500',
  other: 'bg-slate-400',
};

// The money of an expense as recorded: what was paid, in which currency, and the rate of that day. An expense saved before
// multi-currency (or by an older server) has none of it: it was paid in VND, exactly its amount.
export const paidOf = (expense: Pick<Expense, 'amount' | 'currency' | 'originalAmount' | 'exchangeRate'>) => ({
  currency: expense.currency ?? 'VND',
  amount: expense.originalAmount ?? expense.amount,
  rate: expense.exchangeRate ?? 1,
});

// "1.500.000 VND", "38,46 USD": whole units for a currency without decimals, its own decimals for the others
export const money = (amount: number, currency = 'VND') => formatMoney(amount, currency);
