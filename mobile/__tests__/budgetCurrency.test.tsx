// TRIP-006: the expense summary and the AI budget shown in a currency the user chooses (VND figures never change)
import {TouchableOpacity} from 'react-native';
import i18n from '../src/i18n';
import {ExpenseSummary, currencyApi, tripsApi} from '../src/api';
import BudgetEstimatePanel from '../src/components/BudgetEstimatePanel';
import DropdownInput from '../src/components/DropdownInput';
import ExpenseSummaryView from '../src/components/ExpenseSummary';
import {setDisplayCurrency} from '../src/lib/displayCurrency';
import {act, allText, flush, press, renderApp} from './helpers/render';

jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  tripsApi: {budgetEstimate: jest.fn(), estimateBudget: jest.fn(), updateBudgetEstimate: jest.fn()},
  currencyApi: {list: jest.fn(), rate: jest.fn()},
}));

const t = (key: string, opts?: object) => (i18n.t as any)(key, opts) as string;
type Tree = ReturnType<typeof renderApp>;

const usd = {
  from: 'VND',
  to: 'USD',
  rate: 0.0000385,
  inverseRate: 25974,
  updatedAt: '2026-12-17T00:00:01.000Z',
  fetchedAt: '2026-12-17T01:00:00.000Z',
  stale: false,
  provider: {name: 'ExchangeRate-API', url: ''},
};
const keys = ['accommodation', 'food', 'transport', 'activities', 'other'];
const estimate = (shown: boolean) => ({
  id: 'e1',
  isEstimate: true,
  currency: 'VND',
  travelers: 2,
  spendingLevel: 'moderate',
  categories: keys.map(key => ({key, amount: key === 'accommodation' ? 1000000 : 300000, note: ''})),
  total: 2200000,
  assumptions: ['a'],
  source: 'ai',
  updatedAt: '2026-11-27T00:00:00.000Z',
  ...(shown && {
    display: {
      currency: 'USD',
      decimals: 2,
      rate: usd,
      total: 84.7,
      categories: keys.map(key => ({key, amount: key === 'accommodation' ? 38.5 : 11.55})),
    },
  }),
});
const base = {
  currency: 'VND',
  count: 1,
  total: 260000,
  budget: {isEstimate: true, total: 2600000, source: 'ai'},
  remaining: 2340000,
  percentUsed: 10,
  status: 'ok',
  comparison: keys.map(key => ({key, budget: 520000, spent: key === 'transport' ? 260000 : 0, remaining: 0, over: false})),
  byCategory: [{key: 'transport', spent: 260000}],
  byDay: [{date: '2026-03-02', total: 260000}],
} as unknown as ExpenseSummary;
const shown = {
  ...base,
  display: {
    currency: 'USD',
    decimals: 2,
    rate: usd,
    total: 10.01,
    budget: {total: 100.1},
    remaining: 90.09,
    byCategory: [{key: 'transport', spent: 10.01}],
    byDay: [{date: '2026-03-02', total: 10.01}],
    comparison: keys.map(key => ({key, budget: 20.02, spent: key === 'transport' ? 10.01 : 0, remaining: 10.01, over: false})),
  },
} as unknown as ExpenseSummary;

const dropdowns = (tree: Tree) => tree.root.findAllByType(DropdownInput).filter(d => d.props.options.some((o: string) => o.includes(' · ')));
const pickDisplay = (tree: Tree, code: string) =>
  act(() => dropdowns(tree)[0].props.onPick(dropdowns(tree)[0].props.options.find((o: string) => o.startsWith(`${code} ·`))));

beforeEach(() => {
  jest.clearAllMocks();
  setDisplayCurrency('t1', 'VND');
  (currencyApi.list as jest.Mock).mockResolvedValue([
    {code: 'VND', decimals: 0},
    {code: 'USD', decimals: 2},
  ]);
});

describe('ExpenseSummaryView in another currency', () => {
  it('without a display currency it is what it always was', () => {
    const text = allText(renderApp(<ExpenseSummaryView summary={base} />));

    expect(text).toContain('260.000 VND');
    expect(text).toContain('2.600.000 VND');
    expect(text).not.toContain('=');
  });

  it('shows every figure in the chosen currency with the rate and when it was computed', () => {
    const tree = renderApp(<ExpenseSummaryView summary={shown} />);
    const text = allText(tree);

    expect(text).toContain('10,01 USD');
    expect(text).toContain('100,10 USD');
    expect(text).toContain('90,09 USD');
    expect(text).toContain('10,01 / 20,02');
    expect(text).toContain('1 VND = 0,0000385 USD');
    expect(text).not.toContain('260.000');
    expect(tree.root.findAllByProps({testID: 'rate-updated'}).length).toBeGreaterThan(0);
  });

  it('a budget that is over stays over, with the amount in that currency', () => {
    const over = {...shown, status: 'over', remaining: -100, display: {...shown.display!, remaining: -3.85}} as ExpenseSummary;

    expect(allText(renderApp(<ExpenseSummaryView summary={over} />))).toContain(t('trips.expenses.summary.overWarning', {amount: '3,85 USD'}));
  });
});

describe('BudgetEstimatePanel in another currency', () => {
  it('shows the converted figures under the VND estimate, with the rate', async () => {
    setDisplayCurrency('t1', 'USD');
    (tripsApi.budgetEstimate as jest.Mock).mockResolvedValue(estimate(true));
    const tree = renderApp(<BudgetEstimatePanel tripId="t1" />);
    await flush();

    expect(tripsApi.budgetEstimate).toHaveBeenCalledWith('t1', 'USD');
    const text = allText(tree);
    expect(text).toContain('2.200.000 VND');
    expect(text).toContain('≈ 84,70 USD');
    expect(text).toContain('≈ 38,50 USD');
    expect(text).toContain('≈ 11,55 USD');
    expect(text).toContain('1 VND = 0,0000385 USD');
  });

  it('with VND it asks as before and shows nothing extra', async () => {
    (tripsApi.budgetEstimate as jest.Mock).mockResolvedValue(estimate(false));
    const tree = renderApp(<BudgetEstimatePanel tripId="t1" />);
    await flush();

    expect(tripsApi.budgetEstimate).toHaveBeenCalledWith('t1');
    expect(allText(tree)).not.toContain('≈');
  });

  it('changing the currency asks again in that currency', async () => {
    (tripsApi.budgetEstimate as jest.Mock).mockImplementation(async (_id: string, c?: string) => estimate(c === 'USD'));
    const tree = renderApp(<BudgetEstimatePanel tripId="t1" />);
    await flush();
    pickDisplay(tree, 'USD');
    await flush();

    expect(tripsApi.budgetEstimate).toHaveBeenLastCalledWith('t1', 'USD');
    expect(allText(tree)).toContain('≈ 84,70 USD');
  });

  it('editing works on the VND amounts and hides the converted ones meanwhile', async () => {
    setDisplayCurrency('t1', 'USD');
    (tripsApi.budgetEstimate as jest.Mock).mockResolvedValue(estimate(true));
    const tree = renderApp(<BudgetEstimatePanel tripId="t1" />);
    await flush();
    press(tree.root.findAll(n => n.props.accessibilityLabel === t('trips.budgetEdit') && n.type === TouchableOpacity)[0]);
    await flush();

    expect(allText(tree)).not.toContain('≈');
  });
});
