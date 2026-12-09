import {TouchableOpacity} from 'react-native';
import i18n from '../src/i18n';
import {ExpenseSummary, tripsApi} from '../src/api';
import {BackPill} from '../src/components';
import TripBudget from '../src/screens/TripBudget';
import {subscribeAlert} from '../src/lib/alert';
import * as pdf from '../src/lib/exportPdf';
import {nav, resetNav} from './helpers/nav';
import {allText, flush, press, renderApp} from './helpers/render';

jest.mock('@react-navigation/native', () => require('./helpers/nav').navModule);
jest.mock('../src/lib/exportPdf', () => ({exportExpensesPdf: jest.fn(), exportTripPdf: jest.fn()}));
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  tripsApi: {get: jest.fn(), expenseSummary: jest.fn()},
}));

const t = (key: string, opts?: object) => (i18n.t as any)(key, opts) as string;
type Tree = ReturnType<typeof renderApp>;

const summary = (over: Partial<ExpenseSummary> = {}): ExpenseSummary => ({
  currency: 'VND',
  count: 2,
  total: 150000,
  budget: {isEstimate: true, total: 1000000, source: 'ai'},
  remaining: 850000,
  percentUsed: 15,
  status: 'ok',
  comparison: [
    {key: 'accommodation', budget: 500000, spent: 0, remaining: 500000, over: false},
    {key: 'food', budget: 200000, spent: 50000, remaining: 150000, over: false},
    {key: 'transport', budget: 100000, spent: 100000, remaining: 0, over: false},
    {key: 'activities', budget: 100000, spent: 0, remaining: 100000, over: false},
    {key: 'other', budget: 100000, spent: 0, remaining: 100000, over: false},
  ],
  byCategory: [
    {key: 'transport', spent: 100000},
    {key: 'accommodation', spent: 0},
    {key: 'food', spent: 50000},
    {key: 'activities', spent: 0},
    {key: 'shopping', spent: 0},
    {key: 'other', spent: 0},
  ],
  byDay: [{date: '2026-03-02', total: 150000}],
  ...over,
});

const button = (tree: Tree, label: string) =>
  tree.root.findAll(n => n.props.accessibilityLabel === label && n.props.onPress && n.type === TouchableOpacity)[0];
const mount = async () => {
  const tree = renderApp(<TripBudget />);
  await flush();
  return tree;
};

let alerts: any[] = [];
let off: () => void;
beforeEach(() => {
  jest.clearAllMocks();
  resetNav({id: 't1'});
  (tripsApi.get as jest.Mock).mockResolvedValue({nameTrip: 'Da Lat 3 days', location: 'Lam Dong'});
  (tripsApi.expenseSummary as jest.Mock).mockResolvedValue(summary());
  alerts = [];
  off = subscribeAlert(a => alerts.push(a));
});
afterEach(() => off());

describe('TripBudget screen', () => {
  it('shows the trip, what was spent, the AI budget (an estimate) and what is left', async () => {
    const text = allText(await mount());

    expect(tripsApi.expenseSummary).toHaveBeenCalledWith('t1');
    expect(text).toContain(t('trips.expenses.overview.title'));
    expect(text).toContain('Da Lat 3 days');
    expect(text).toContain('150.000 VND');
    expect(text).toContain('1.000.000 VND');
    expect(text).toContain('850.000 VND');
    expect(text).toContain(t('trips.budgetBadge'));
  });

  it('charts the spending by category and against the budget', async () => {
    const text = allText(await mount());

    expect(text).toContain(t('trips.expenses.charts.byCategory'));
    expect(text).toContain(t('trips.expenses.charts.compare'));
    expect(text).toContain('33%');
    expect(text).toContain('50.000 / 200.000');
  });

  it('warns when the budget is nearly used or exceeded', async () => {
    (tripsApi.expenseSummary as jest.Mock).mockResolvedValue(summary({status: 'near', percentUsed: 85, remaining: 150000}));
    expect(allText(await mount())).toContain(t('trips.expenses.summary.nearWarning', {percent: 85}));

    (tripsApi.expenseSummary as jest.Mock).mockResolvedValue(
      summary({status: 'over', total: 1200000, remaining: -200000, percentUsed: 100}),
    );
    const text = allText(await mount());
    expect(text).toContain(t('trips.expenses.summary.overWarning', {amount: '200.000 VND'}));
    expect(text).toContain(t('trips.expenses.summary.over'));
  });

  it('explains there is no AI budget to compare with', async () => {
    (tripsApi.expenseSummary as jest.Mock).mockResolvedValue(
      summary({budget: null, remaining: null, percentUsed: null, status: 'none'}),
    );
    const text = allText(await mount());

    expect(text).toContain(t('trips.expenses.summary.noBudget'));
    expect(text).not.toContain(t('trips.expenses.charts.compare'));
  });

  it('copes with a category without budget, one over budget and a missing percentage', async () => {
    const data = summary({percentUsed: null, status: 'near'});
    data.comparison[2] = {key: 'transport', budget: 100000, spent: 150000, remaining: -50000, over: true};
    data.comparison.push({key: 'shopping', budget: null, spent: 20000, remaining: null, over: false} as never);
    (tripsApi.expenseSummary as jest.Mock).mockResolvedValue(data);
    const text = allText(await mount());

    expect(text).toContain('20.000 / 0');
    expect(text).toContain('150.000 / 100.000');
    expect(text).toContain(t('trips.expenses.summary.nearWarning', {percent: 0}));
  });

  it('says so when nothing was spent yet', async () => {
    (tripsApi.expenseSummary as jest.Mock).mockResolvedValue(
      summary({count: 0, total: 0, remaining: 1000000, percentUsed: 0, byCategory: [], byDay: []}),
    );
    expect(allText(await mount())).toContain(t('trips.expenses.empty'));
  });

  it('shows the error when the summary cannot be loaded', async () => {
    (tripsApi.expenseSummary as jest.Mock).mockRejectedValue(new Error('boom'));
    const text = allText(await mount());

    expect(text).not.toContain(t('trips.expenses.overview.title'));
    expect(text.length).toBeGreaterThan(0);
  });

  it('opens the PDF report, and tells the user when it fails', async () => {
    (pdf.exportExpensesPdf as jest.Mock).mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('x'));
    const tree = await mount();

    press(button(tree, t('trips.expenses.exportPdf')));
    await flush();
    expect(pdf.exportExpensesPdf).toHaveBeenCalledWith('t1', expect.any(String), 'Da Lat 3 days');

    press(button(tree, t('trips.expenses.exportPdf')));
    await flush();
    expect(alerts.some(a => a.message === t('trips.expenses.errors.exportFailed'))).toBe(true);
  });

  it('goes back to the trip from the back button and from "Manage expenses"', async () => {
    const tree = await mount();

    press(tree.root.findByType(BackPill));
    expect(nav.goBack).toHaveBeenCalledTimes(1);
    nav.goBack.mockClear();

    press(button(tree, t('trips.expenses.overview.manage')));
    expect(nav.goBack).toHaveBeenCalledTimes(1);
  });
});
