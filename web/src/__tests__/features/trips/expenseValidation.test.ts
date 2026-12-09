import {describe, expect, it} from 'vitest';
import {expenseErrors, parseAmount, toExpenseInput, type ExpenseForm} from '@/features/trips/expenseValidation';

const form = (extra: Partial<ExpenseForm> = {}): ExpenseForm => ({
  name: 'Pho',
  amount: '45000',
  category: 'food',
  date: '2026-03-03',
  location: '',
  note: '',
  ...extra,
});

describe('parseAmount', () => {
  it('reads plain digits and ignores thousands separators', () => {
    expect(parseAmount('45000')).toBe(45000);
    expect(parseAmount('1.500.000')).toBe(1500000);
    expect(parseAmount('1,500,000')).toBe(1500000);
    expect(parseAmount(' 2 000 ')).toBe(2000);
  });
});

describe('expenseErrors', () => {
  it('accepts a valid form', () => {
    expect(expenseErrors(form())).toEqual({});
    expect(expenseErrors(form({location: 'Hanoi', note: 'good'}))).toEqual({});
  });

  it('needs a name within 120 characters', () => {
    expect(expenseErrors(form({name: '   '})).name).toBe('trips.expenses.errors.nameRequired');
    expect(expenseErrors(form({name: 'a'.repeat(121)})).name).toBe('trips.expenses.errors.nameTooLong');
    expect(expenseErrors(form({name: 'a'.repeat(120)})).name).toBeUndefined();
  });

  it.each([[''], ['0'], ['-5'], ['abc'], ['12.5x'], ['100000000001']])('rejects the amount "%s"', amount => {
    expect(expenseErrors(form({amount})).amount).toBe('trips.expenses.errors.amountInvalid');
  });

  it('accepts the smallest and the biggest amount', () => {
    expect(expenseErrors(form({amount: '1'})).amount).toBeUndefined();
    expect(expenseErrors(form({amount: '100000000000'})).amount).toBeUndefined();
  });

  it.each([[''], ['2026-02-30'], ['03/03/2026'], ['1999-12-31'], ['2101-01-01']])('rejects the date "%s"', date => {
    expect(expenseErrors(form({date})).date).toBe('trips.expenses.errors.dateInvalid');
  });

  it('rejects an unknown category and a too long place or note', () => {
    expect(expenseErrors(form({category: 'gift' as never})).category).toBe('trips.expenses.errors.categoryInvalid');
    expect(expenseErrors(form({location: 'a'.repeat(201)})).location).toBe('trips.expenses.errors.locationTooLong');
    expect(expenseErrors(form({note: 'a'.repeat(501)})).note).toBe('trips.expenses.errors.noteTooLong');
  });
});

describe('toExpenseInput', () => {
  it('trims the text and turns the amount into a number', () => {
    expect(toExpenseInput(form({name: ' Pho ', amount: '45.000', location: ' Hanoi ', note: ' x '}))).toEqual({
      name: 'Pho',
      amount: 45000,
      category: 'food',
      date: '2026-03-03',
      location: 'Hanoi',
      note: 'x',
    });
  });
});
