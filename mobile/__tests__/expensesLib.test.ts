import {
  ExpenseForm,
  expenseErrors,
  fromDay,
  parseAmount,
  showDay,
  toDay,
  toExpenseInput,
} from '../src/lib/expenses';

const form = (over: Partial<ExpenseForm> = {}): ExpenseForm => ({
  name: 'Pho',
  amount: '45000',
  category: 'food',
  date: '2026-03-03',
  location: '',
  note: '',
  ...over,
});

describe('days', () => {
  it('turns a Date into yyyy-mm-dd and back without shifting the day', () => {
    expect(toDay(new Date(2026, 2, 3, 23, 59))).toBe('2026-03-03');
    expect(toDay(fromDay('2026-03-03'))).toBe('2026-03-03');
    expect(toDay(fromDay('2026-12-31'))).toBe('2026-12-31');
  });

  it('shows a day as dd/mm/yyyy', () => {
    expect(showDay('2026-03-03')).toBe('03/03/2026');
  });
});

describe('parseAmount', () => {
  it('reads digits and ignores thousands separators', () => {
    expect(parseAmount('45000')).toBe(45000);
    expect(parseAmount('1.500.000')).toBe(1500000);
    expect(parseAmount('1,500,000')).toBe(1500000);
  });
});

describe('expenseErrors', () => {
  it('accepts a valid form', () => {
    expect(expenseErrors(form())).toEqual({});
  });

  it('needs a name of at most 120 characters', () => {
    expect(expenseErrors(form({name: ' '})).name).toBe('trips.expenses.errors.nameRequired');
    expect(expenseErrors(form({name: 'a'.repeat(121)})).name).toBe('trips.expenses.errors.nameTooLong');
    expect(expenseErrors(form({name: 'a'.repeat(120)})).name).toBeUndefined();
  });

  it.each([[''], ['0'], ['-1'], ['abc'], ['100000000001']])('rejects the amount "%s"', amount => {
    expect(expenseErrors(form({amount})).amount).toBe('trips.expenses.errors.amountInvalid');
  });

  it.each([[''], ['2026-02-30'], ['03/03/2026'], ['1999-01-01'], ['2101-01-01']])('rejects the date "%s"', date => {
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
    expect(toExpenseInput(form({name: ' Pho ', amount: '45.000', location: ' Hanoi '}))).toEqual({
      name: 'Pho',
      amount: 45000,
      category: 'food',
      date: '2026-03-03',
      location: 'Hanoi',
      note: '',
    });
  });
});
