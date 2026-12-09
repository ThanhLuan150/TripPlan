import {addCommas} from '@/lib/date';
import type {ExpenseCategory} from './types';

// bar colors per category (literal class names so Tailwind keeps them)
export const BAR: Record<ExpenseCategory, string> = {
  transport: 'bg-sky-500',
  accommodation: 'bg-violet-500',
  food: 'bg-amber-500',
  activities: 'bg-emerald-500',
  shopping: 'bg-pink-500',
  other: 'bg-slate-400',
};

export const money = (amount: number, currency = 'VND') => `${addCommas(amount)} ${currency}`;
