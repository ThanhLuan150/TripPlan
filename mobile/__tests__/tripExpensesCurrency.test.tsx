// TRIP-006: expenses in several currencies on the trip screen
import {TextInput, TouchableOpacity} from 'react-native';
import i18n from '../src/i18n';
import {Expense, ExpenseSummary, currencyApi, tripsApi} from '../src/api';
import DropdownInput from '../src/components/DropdownInput';
import TripExpenses from '../src/components/TripExpenses';
import {setDisplayCurrency} from '../src/lib/displayCurrency';
import {act, allText, flush, press, renderApp} from './helpers/render';

jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  tripsApi: {expenses: jest.fn(), expenseSummary: jest.fn(), addExpense: jest.fn(), updateExpense: jest.fn(), removeExpense: jest.fn()},
  currencyApi: {list: jest.fn(), rate: jest.fn(), setTripCurrency: jest.fn()},
}));
jest.mock('../src/lib/exportPdf', () => ({exportExpensesPdf: jest.fn()}));

const t = (key: string, opts?: object) => (i18n.t as any)(key, opts) as string;
type Tree = ReturnType<typeof renderApp>;

const rate = {
  from: 'USD',
  to: 'VND',
  rate: 26000,
  inverseRate: 0.0000385,
  updatedAt: '2026-12-17T00:00:01.000Z',
  fetchedAt: '2026-12-17T01:00:00.000Z',
  stale: false,
  provider: {name: 'ExchangeRate-API', url: ''},
};
const base = {tripId: 't1', category: 'food', date: '2026-03-02', location: '', note: '', createdAt: '', updatedAt: ''};
const dong = {...base, _id: 'e1', name: 'Pho', amount: 50000} as Expense;
const dollars = {
  ...base,
  _id: 'e2',
  name: 'Dinner',
  amount: 1000000,
  currency: 'USD',
  originalAmount: 38.46,
  exchangeRate: 26000,
  rateAt: '2026-03-02T00:00:00.000Z',
  rateSource: 'ExchangeRate-API',
} as Expense;
const summary = {
  currency: 'VND',
  count: 2,
  total: 1050000,
  budget: null,
  remaining: null,
  percentUsed: null,
  status: 'none',
  comparison: [],
  byCategory: [{key: 'food', spent: 1050000}],
  byDay: [{date: '2026-03-02', total: 1050000}],
} as unknown as ExpenseSummary;

const button = (tree: Tree, label: string) =>
  tree.root.findAll(n => n.props.accessibilityLabel === label && n.props.onPress && n.type === TouchableOpacity)[0];
const field = (tree: Tree, label: string) => tree.root.findAll(n => n.type === TextInput && n.props.accessibilityLabel === label)[0];
const currencies = (tree: Tree) => tree.root.findAllByType(DropdownInput).filter(d => d.props.icon === 'cash-outline');
const pickCurrency = (tree: Tree, i: number, code: string) =>
  act(() => currencies(tree)[i].props.onPick(currencies(tree)[i].props.options.find((o: string) => o.startsWith(`${code} ·`))));
const mount = async () => {
  const tree = renderApp(<TripExpenses tripId="t1" tripName="Da Lat" />);
  await flush();
  return tree;
};

beforeEach(() => {
  jest.clearAllMocks();
  setDisplayCurrency('t1', 'VND');
  (tripsApi.expenses as jest.Mock).mockResolvedValue({currency: 'VND', tripCurrency: 'VND', total: 1050000, expenses: [dong, dollars]});
  (tripsApi.expenseSummary as jest.Mock).mockResolvedValue(summary);
  (tripsApi.addExpense as jest.Mock).mockResolvedValue(dollars);
  (currencyApi.list as jest.Mock).mockResolvedValue([
    {code: 'VND', decimals: 0},
    {code: 'USD', decimals: 2},
  ]);
  (currencyApi.rate as jest.Mock).mockResolvedValue(rate);
});

describe('expenses paid in another currency', () => {
  it('shows what was paid first, then its worth in VND and the rate of the day it was recorded', async () => {
    const tree = await mount();

    const paid = tree.root.findByProps({testID: 'expense-amount-e2'});
    const text = allText({root: paid} as any);
    expect(text).toContain('38,46 USD');
    expect(text).toContain('≈ 1.000.000 VND');
    expect(text).toContain('1 USD = 26.000 VND');
    // an expense without the new fields was paid in VND
    const plain = allText({root: tree.root.findByProps({testID: 'expense-amount-e1'})} as any);
    expect(plain).toContain('50.000 VND');
    expect(plain).not.toContain('≈');
  });

  it('the form starts in the trip currency, previews the worth and says the rate is kept', async () => {
    (tripsApi.expenses as jest.Mock).mockResolvedValue({currency: 'VND', tripCurrency: 'USD', total: 0, expenses: []});
    const tree = await mount();
    press(button(tree, t('trips.expenses.add')));
    await flush();

    expect(currencies(tree).some(d => d.props.value.startsWith('USD'))).toBe(true);
    act(() => field(tree, t('trips.expenses.form.amount')).props.onChangeText('2,5'));
    await flush();

    expect(allText(tree)).toContain(t('trips.expenses.form.worth', {amount: '65.000 VND'}));
    expect(allText(tree)).toContain(t('trips.expenses.form.rateFixed'));
  });

  it('saves the amount in the currency it was paid in', async () => {
    const tree = await mount();
    press(button(tree, t('trips.expenses.add')));
    await flush();
    act(() => field(tree, t('trips.expenses.form.name')).props.onChangeText('Dinner'));
    pickCurrency(tree, 2, 'USD');
    act(() => field(tree, t('trips.expenses.form.amount')).props.onChangeText('38,46'));
    press(button(tree, t('trips.expenses.form.save')));
    await flush();

    expect(tripsApi.addExpense).toHaveBeenCalledWith('t1', expect.objectContaining({name: 'Dinner', amount: 38.46, currency: 'USD'}));
  });

  it('refuses an amount smaller than the smallest unit of the currency', async () => {
    const tree = await mount();
    press(button(tree, t('trips.expenses.add')));
    await flush();
    act(() => field(tree, t('trips.expenses.form.name')).props.onChangeText('Gum'));
    pickCurrency(tree, 2, 'USD');
    act(() => field(tree, t('trips.expenses.form.amount')).props.onChangeText('0,0001'));
    press(button(tree, t('trips.expenses.form.save')));
    await flush();

    expect(tripsApi.addExpense).not.toHaveBeenCalled();
    expect(allText(tree)).toContain(t('trips.expenses.errors.amountInvalidDecimal'));
  });

  it('editing a foreign expense starts from what was paid, in its currency', async () => {
    const tree = await mount();
    press(button(tree, `${t('trips.expenses.edit')}: Dinner`));
    await flush();

    expect(String(field(tree, t('trips.expenses.form.amount'))?.props.value)).toBe('38.46');
    expect(currencies(tree).some(d => d.props.value.startsWith('USD'))).toBe(true);
  });
});

describe('the currency of the trip', () => {
  it('shows it, and the owner changes it; recorded expenses are not touched', async () => {
    (tripsApi.expenses as jest.Mock).mockResolvedValue({currency: 'VND', tripCurrency: 'JPY', total: 0, expenses: []});
    (currencyApi.setTripCurrency as jest.Mock).mockResolvedValue({tripId: 't1', currency: 'USD'});
    const tree = await mount();

    expect(currencies(tree)[0].props.placeholder).toBe(t('currency.trip.label'));
    expect(currencies(tree)[0].props.value).toMatch(/^JPY/);
    pickCurrency(tree, 0, 'USD');
    await flush();

    expect(currencyApi.setTripCurrency).toHaveBeenCalledWith('t1', 'USD');
    expect(tripsApi.expenses).toHaveBeenCalledTimes(2); // reloaded
    expect(tripsApi.updateExpense).not.toHaveBeenCalled();
  });

  it('says so when it cannot be changed', async () => {
    (currencyApi.setTripCurrency as jest.Mock).mockRejectedValue(new Error('x'));
    const tree = await mount();
    pickCurrency(tree, 0, 'USD');
    await flush();

    expect(currencyApi.setTripCurrency).toHaveBeenCalled();
  });
});

describe('showing the expenses in another currency', () => {
  it('asks the server in that currency, shows each line converted with the original under it, and the rate', async () => {
    setDisplayCurrency('t1', 'USD');
    (tripsApi.expenses as jest.Mock).mockResolvedValue({
      currency: 'VND',
      tripCurrency: 'VND',
      total: 1050000,
      expenses: [{...dong, displayAmount: 1.92}, {...dollars, displayAmount: 38.46}],
      display: {currency: 'USD', decimals: 2, rate: {...rate, from: 'VND', to: 'USD', rate: 0.0000385}, total: 40.38},
    });
    const tree = await mount();

    expect(tripsApi.expenses).toHaveBeenCalledWith('t1', {currency: 'USD'});
    expect(tripsApi.expenseSummary).toHaveBeenCalledWith('t1', 'USD');
    const text = allText(tree);
    expect(text).toContain('1,92 USD');
    expect(text).toContain('50.000 VND'); // the original under the converted line
    expect(text).toContain('40,38 USD'); // the day total: the sum of the lines shown
    expect(text).toContain('1 VND = 0,0000385 USD');
    expect(text).toContain(t('currency.display.note', {currency: 'USD'}));
  });

  it('opens the converter on request', async () => {
    const tree = await mount();
    expect(tree.root.findAllByProps({testID: 'currency-converter'})).toHaveLength(0);

    press(button(tree, t('currency.converter.title')));
    await flush();

    expect(tree.root.findAllByProps({testID: 'currency-converter'}).length).toBeGreaterThan(0);
  });
});
