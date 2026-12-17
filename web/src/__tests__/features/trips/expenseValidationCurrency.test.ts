import {describe, expect, it} from 'vitest';
import {expenseErrors, toExpenseInput, type ExpenseForm} from '@/features/trips/expenseValidation';

const form = (extra: Partial<ExpenseForm> = {}): ExpenseForm => ({
  name: 'Ramen',
  amount: '1000',
  category: 'food',
  date: '2026-03-02',
  location: '',
  note: '',
  ...extra,
});

describe('expense form with a currency (TRIP-006)', () => {
  it('a form without a currency is a VND form, exactly as before', () => {
    expect(expenseErrors(form({amount: '1.500.000'}))).toEqual({});
    expect(toExpenseInput(form({amount: '1.500.000'}))).toEqual({
      name: 'Ramen',
      amount: 1500000,
      category: 'food',
      date: '2026-03-02',
      location: '',
      note: '',
    });
    expect(expenseErrors(form({amount: '0'})).amount).toBe('trips.expenses.errors.amountInvalid');
  });

  it('keeps the currency in the input, VND included (an edit into VND must say so)', () => {
    expect(toExpenseInput(form({currency: 'VND'})).currency).toBe('VND');
    expect(toExpenseInput(form({currency: 'JPY', amount: '1,000'}))).toMatchObject({amount: 1000, currency: 'JPY'});
  });

  it('a currency with decimals reads either separator and rounds to its smallest unit', () => {
    expect(toExpenseInput(form({currency: 'USD', amount: '19,99'})).amount).toBe(19.99);
    expect(toExpenseInput(form({currency: 'USD', amount: '19.99'})).amount).toBe(19.99);
    expect(toExpenseInput(form({currency: 'USD', amount: '1.234,567'})).amount).toBe(1234.57);
    expect(toExpenseInput(form({currency: 'EUR', amount: '0,05'})).amount).toBe(0.05);
    expect(toExpenseInput(form({currency: 'USD', amount: '1.005'})).amount).toBe(1005); // three digits after one mark: thousands
    expect(toExpenseInput(form({currency: 'USD', amount: '1,0049'})).amount).toBe(1);
  });

  it('refuses what rounds to nothing, what is not a number and what is beyond the limit', () => {
    expect(expenseErrors(form({currency: 'USD', amount: '0,0001'})).amount).toBe('trips.expenses.errors.amountInvalidDecimal');
    expect(expenseErrors(form({currency: 'USD', amount: '0'})).amount).toBe('trips.expenses.errors.amountInvalidDecimal');
    expect(expenseErrors(form({currency: 'USD', amount: 'abc'})).amount).toBe('trips.expenses.errors.amountInvalidDecimal');
    expect(expenseErrors(form({currency: 'USD', amount: ''})).amount).toBe('trips.expenses.errors.amountInvalidDecimal');
    expect(expenseErrors(form({currency: 'USD', amount: '999.999.999.999.999'})).amount).toBe('trips.expenses.errors.amountInvalidDecimal');
    // a currency without decimals keeps the whole-number message
    expect(expenseErrors(form({currency: 'JPY', amount: '0'})).amount).toBe('trips.expenses.errors.amountInvalid');
    expect(expenseErrors(form({currency: 'USD', amount: '0,01'}))).toEqual({});
    expect(expenseErrors(form({currency: 'JPY', amount: '1'}))).toEqual({});
  });
});
