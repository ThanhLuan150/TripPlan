import {ExpenseForm, expenseErrors, paidOf, toExpenseInput} from '../src/lib/expenses';
import {registerCurrencies} from '../src/lib/currency';

beforeAll(() =>
  registerCurrencies([
    {code: 'VND', decimals: 0},
    {code: 'JPY', decimals: 0},
    {code: 'USD', decimals: 2},
  ]),
);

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

  it('keeps the currency in the input, VND included', () => {
    expect(toExpenseInput(form({currency: 'VND'})).currency).toBe('VND');
    expect(toExpenseInput(form({currency: 'JPY', amount: '1,000'}))).toMatchObject({amount: 1000, currency: 'JPY'});
  });

  it('a currency with decimals reads either separator and rounds to its smallest unit', () => {
    expect(toExpenseInput(form({currency: 'USD', amount: '19,99'})).amount).toBe(19.99);
    expect(toExpenseInput(form({currency: 'USD', amount: '19.99'})).amount).toBe(19.99);
    expect(toExpenseInput(form({currency: 'USD', amount: '1.234,567'})).amount).toBe(1234.57);
    expect(toExpenseInput(form({currency: 'USD', amount: '1,0049'})).amount).toBe(1);
  });

  it('refuses what rounds to nothing, what is not a number and what is beyond the limit', () => {
    const decimal = 'trips.expenses.errors.amountInvalidDecimal';
    for (const bad of ['0,0001', '0', 'abc', '', '999.999.999.999.999']) {
      expect(expenseErrors(form({currency: 'USD', amount: bad})).amount).toBe(decimal);
    }
    expect(expenseErrors(form({currency: 'JPY', amount: '0'})).amount).toBe('trips.expenses.errors.amountInvalid');
    expect(expenseErrors(form({currency: 'USD', amount: '0,01'}))).toEqual({});
  });

  it('an expense saved before multi-currency was paid in VND, exactly its amount', () => {
    expect(paidOf({amount: 50000})).toEqual({currency: 'VND', amount: 50000, rate: 1});
    expect(paidOf({amount: 1000000, currency: 'USD', originalAmount: 38.46, exchangeRate: 26000})).toEqual({
      currency: 'USD',
      amount: 38.46,
      rate: 26000,
    });
  });
});
