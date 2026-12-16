import {SplitExpense} from '../src/api';
import {
  SplitForm,
  customRemaining,
  customTotal,
  formOfSplit,
  personName,
  splitEqual,
  splitErrors,
  toSplitInput,
} from '../src/lib/split';

const MEMBERS = ['a', 'b', 'c'];
const form = (extra: Partial<SplitForm> = {}): SplitForm => ({
  name: 'Dinner',
  amount: '90000',
  category: 'food',
  date: '2026-03-03',
  location: '',
  note: '',
  paidBy: 'a',
  splitType: 'equal',
  participants: ['a', 'b', 'c'],
  amounts: {},
  ...extra,
});
const custom = (amounts: Record<string, string>, extra: Partial<SplitForm> = {}) =>
  form({splitType: 'custom', participants: Object.keys(amounts), amounts, ...extra});

describe('splitEqual (same arithmetic as the backend)', () => {
  it('divides exactly and hands the remainder to the first people', () => {
    expect(splitEqual(90000, ['a', 'b', 'c'])).toEqual({a: 30000, b: 30000, c: 30000});
    expect(splitEqual(100, ['a', 'b', 'c'])).toEqual({a: 34, b: 33, c: 33});
    expect(splitEqual(101, ['a', 'b', 'c'])).toEqual({a: 34, b: 34, c: 33});
  });

  it.each([[1, 3], [7, 4], [99999, 7], [100000, 3]])('the shares of %i among %i people add up', (amount, people) => {
    const ids = Array.from({length: people}, (_, i) => `u${i}`);
    expect(Object.values(splitEqual(amount, ids)).reduce((a, b) => a + b, 0)).toBe(amount);
  });

  it('gives nothing for an invalid amount or nobody, and counts a person once', () => {
    expect(splitEqual(0, ['a'])).toEqual({});
    expect(splitEqual(10.5, ['a'])).toEqual({});
    expect(splitEqual(10, [])).toEqual({});
    expect(splitEqual(10, ['a', 'a'])).toEqual({a: 10});
  });
});

describe('custom shares', () => {
  it('adds up what was typed and tells what is left', () => {
    const f = custom({a: '50.000', b: '30000'});
    expect(customTotal(f)).toBe(80000);
    expect(customRemaining(f)).toBe(10000);
    expect(customRemaining(custom({a: '60000', b: '40000'}))).toBe(-10000);
    expect(customRemaining(custom({a: '90000'}))).toBe(0);
    expect(customTotal(custom({a: 'abc', b: '-5', c: ''}))).toBe(0);
  });
});

describe('splitErrors', () => {
  it('accepts an equal split and a custom split that adds up', () => {
    expect(splitErrors(form(), MEMBERS)).toEqual({});
    expect(splitErrors(custom({a: '60000', b: '30000'}), MEMBERS)).toEqual({});
  });

  it('keeps the errors of the expense itself', () => {
    expect(splitErrors(form({name: ' ', amount: '0'}), MEMBERS)).toMatchObject({
      name: 'trips.expenses.errors.nameRequired',
      amount: 'trips.expenses.errors.amountInvalid',
    });
  });

  it('needs a payer and participants from the trip', () => {
    expect(splitErrors(form({paidBy: ''}), MEMBERS).paidBy).toBe('trips.split.errors.payerRequired');
    expect(splitErrors(form({paidBy: 'x'}), MEMBERS).paidBy).toBe('trips.split.errors.payerRequired');
    expect(splitErrors(form({participants: []}), MEMBERS).participants).toBe('trips.split.errors.participantsRequired');
    expect(splitErrors(form({participants: ['a', 'x']}), MEMBERS).participants).toBe('trips.split.errors.participantsInvalid');
  });

  it('a custom split needs a whole share of at least 1 for everybody, adding up to the expense', () => {
    expect(splitErrors(custom({a: '60000', b: ''}), MEMBERS).shares).toBe('trips.split.errors.shareInvalid');
    expect(splitErrors(custom({a: '90000', b: '0'}), MEMBERS).shares).toBe('trips.split.errors.shareInvalid');
    expect(splitErrors(custom({a: '60000', b: '20000'}), MEMBERS).shares).toBe('trips.split.errors.sharesMismatch');
    expect(splitErrors(custom({a: '60000', b: '40000'}), MEMBERS).shares).toBe('trips.split.errors.sharesMismatch');
    const noAmount = splitErrors(custom({a: '5', b: '5'}, {amount: ''}), MEMBERS);
    expect(noAmount.amount).toBeTruthy();
    expect(noAmount.shares).toBeUndefined();
  });
});

describe('toSplitInput / formOfSplit / personName', () => {
  const person = (id: string) => ({id, fullname: `Name ${id}`, username: id, image: ''});
  const expense: SplitExpense = {
    _id: 'e1', tripId: 't', name: 'Taxi', amount: 100, category: 'transport', date: '2026-03-02', location: 'Hue', note: 'n',
    splitType: 'custom', paidBy: person('b'), createdBy: person('a'),
    shares: [{user: person('a'), amount: 70}, {user: person('b'), amount: 30}], createdAt: '', updatedAt: '',
  };

  it('sends ids for an equal split and { userId, amount } for a custom one', () => {
    expect(toSplitInput(form({name: ' Dinner ', amount: '90.000', participants: ['a', 'c']}))).toEqual({
      name: 'Dinner', amount: 90000, category: 'food', date: '2026-03-03', location: '', note: '',
      splitType: 'equal', paidBy: 'a', participants: ['a', 'c'],
    });
    const input = toSplitInput(custom({a: '60.000', b: '30000'}, {amounts: {a: '60.000', b: '30000', c: '999'}, participants: ['a', 'b']}));
    expect(input.participants).toEqual([{userId: 'a', amount: 60000}, {userId: 'b', amount: 30000}]);
  });

  it('turns a stored expense back into the form', () => {
    expect(formOfSplit(expense)).toEqual({
      name: 'Taxi', amount: '100', category: 'transport', date: '2026-03-02', location: 'Hue', note: 'n',
      paidBy: 'b', splitType: 'custom', participants: ['a', 'b'], amounts: {a: '70', b: '30'},
    });
  });

  it('shows the full name, or the username when there is none', () => {
    expect(personName({fullname: 'Lan Anh', username: 'lan'})).toBe('Lan Anh');
    expect(personName({fullname: '', username: 'lan'})).toBe('lan');
  });
});
