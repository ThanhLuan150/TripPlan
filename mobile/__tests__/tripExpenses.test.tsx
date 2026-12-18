import {TextInput, TouchableOpacity} from 'react-native';
import DatePicker from 'react-native-date-picker';
import i18n from '../src/i18n';
import {Expense, ExpenseSummary, currencyApi, tripsApi} from '../src/api';
import ConfirmModal from '../src/components/ConfirmModal';
import DropdownInput from '../src/components/DropdownInput';
import TripExpenses from '../src/components/TripExpenses';
import {subscribeAlert} from '../src/lib/alert';
import * as pdf from '../src/lib/exportPdf';
import {act, allText, flush, press, renderApp} from './helpers/render';

jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  tripsApi: {
    expenses: jest.fn(),
    expenseSummary: jest.fn(),
    addExpense: jest.fn(),
    updateExpense: jest.fn(),
    removeExpense: jest.fn(),
    estimateBudget: jest.fn(),
    updateBudgetEstimate: jest.fn(),
  },
  currencyApi: {list: jest.fn(), rate: jest.fn()},
}));
jest.mock('../src/lib/exportPdf', () => ({exportExpensesPdf: jest.fn()}));

const t = (key: string, opts?: object) => (i18n.t as any)(key, opts) as string;
type Tree = ReturnType<typeof renderApp>;

const expense = (over: Partial<Expense> = {}): Expense => ({
  _id: 'e1',
  tripId: 't1',
  name: 'Taxi',
  amount: 100000,
  category: 'transport',
  date: '2026-03-02',
  location: 'Da Lat',
  note: 'airport',
  createdAt: '2026-03-02T09:00:00.000Z',
  updatedAt: '2026-03-02T09:00:00.000Z',
  ...over,
});
const food = expense({_id: 'e2', name: 'Pho', amount: 50000, category: 'food', date: '2026-03-03', location: '', note: ''});
const list = (expenses: Expense[]) => ({
  currency: 'VND',
  total: expenses.reduce((s, e) => s + e.amount, 0),
  expenses,
});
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
  byDay: [
    {date: '2026-03-02', total: 100000},
    {date: '2026-03-03', total: 50000},
  ],
  ...over,
});

const button = (tree: Tree, label: string) =>
  tree.root.findAll(n => n.props.accessibilityLabel === label && n.props.onPress && n.type === TouchableOpacity)[0];
const field = (tree: Tree, label: string) =>
  tree.root.findAll(n => n.type === TextInput && n.props.accessibilityLabel === label)[0];
const type = (tree: Tree, label: string, text: string) => act(() => field(tree, label).props.onChangeText(text));
// the currency pickers (TRIP-006) have their own tests: these helpers count the filters and the category only
const dropdowns = (tree: Tree) => tree.root.findAllByType(DropdownInput).filter(d => d.props.icon !== 'cash-outline');
const pick = (tree: Tree, i: number, label: string) => act(() => dropdowns(tree)[i].props.onPick(label));
const modal = (tree: Tree) => tree.root.findAllByType(ConfirmModal)[0];
const mount = async () => {
  const tree = renderApp(<TripExpenses tripId="t1" tripName="Da Lat" />);
  await flush();
  return tree;
};
const openForm = async (tree: Tree) => {
  press(button(tree, t('trips.expenses.add')));
  await flush();
};
const fill = (tree: Tree, name: string, amount: string) => {
  type(tree, t('trips.expenses.form.name'), name);
  type(tree, t('trips.expenses.form.amount'), amount);
};

let alerts: any[] = [];
let off: () => void;
beforeEach(() => {
  jest.clearAllMocks();
  (tripsApi.expenses as jest.Mock).mockResolvedValue(list([food, expense()]));
  (tripsApi.expenseSummary as jest.Mock).mockResolvedValue(summary());
  (currencyApi.list as jest.Mock).mockResolvedValue([
    {code: 'VND', decimals: 0},
    {code: 'USD', decimals: 2},
  ]);
  alerts = [];
  off = subscribeAlert(a => alerts.push(a));
});
afterEach(() => off());

describe('TripExpenses: list and totals', () => {
  it('shows the expenses grouped by day with the day totals, and that they are private', async () => {
    const tree = await mount();
    const text = allText(tree);

    expect(tripsApi.expenses).toHaveBeenCalledWith('t1', {});
    expect(text).toContain('Taxi');
    expect(text).toContain('Pho');
    expect(text.indexOf('03/03/2026')).toBeLessThan(text.indexOf('02/03/2026'));
    expect(text).toContain('100.000 VND');
    expect(text).toContain(t('trips.expenses.hint'));
    expect(text).toContain(`${t('trips.expenses.categories.transport')} · Da Lat`);
  });

  it('says so when there are no expenses, and when they cannot be loaded', async () => {
    (tripsApi.expenses as jest.Mock).mockResolvedValue(list([]));
    expect(allText(await mount())).toContain(t('trips.expenses.empty'));
    (tripsApi.expenses as jest.Mock).mockRejectedValue(new Error('x'));
    expect(allText(await mount())).toContain(t('trips.expenses.loadFailed'));
  });
});

describe('TripExpenses: AI budget', () => {
  it('shows spent, the AI budget (marked as an estimate) and what is left', async () => {
    const text = allText(await mount());

    expect(text).toContain('150.000 VND');
    expect(text).toContain('1.000.000 VND');
    expect(text).toContain('850.000 VND');
    expect(text).toContain(t('trips.budgetBadge'));
    expect(text).toContain(t('trips.expenses.summary.usedPercent', {percent: 15}));
    expect(text).not.toContain(t('trips.expenses.summary.nearWarning', {percent: 15}));
  });

  it('warns when most of the budget is used', async () => {
    (tripsApi.expenseSummary as jest.Mock).mockResolvedValue(summary({status: 'near', percentUsed: 85, remaining: 150000}));
    expect(allText(await mount())).toContain(t('trips.expenses.summary.nearWarning', {percent: 85}));
  });

  it('warns when the budget is exceeded and shows by how much', async () => {
    (tripsApi.expenseSummary as jest.Mock).mockResolvedValue(
      summary({status: 'over', total: 1200000, remaining: -200000, percentUsed: 100}),
    );
    const text = allText(await mount());

    expect(text).toContain(t('trips.expenses.summary.overWarning', {amount: '200.000 VND'}));
    expect(text).toContain(t('trips.expenses.summary.over'));
  });

  it('explains there is nothing to compare with when the trip has no AI budget', async () => {
    (tripsApi.expenseSummary as jest.Mock).mockResolvedValue(
      summary({budget: null, remaining: null, percentUsed: null, status: 'none'}),
    );
    const text = allText(await mount());

    expect(text).toContain(t('trips.expenses.summary.noBudget'));
    expect(text).not.toContain(t('trips.expenses.charts.compare'));
  });

  it('has no charts here: it links to the budget overview screen', async () => {
    const open = jest.fn();
    const tree = renderApp(<TripExpenses tripId="t1" tripName="Da Lat" onOpenOverview={open} />);
    await flush();

    expect(allText(tree)).not.toContain(t('trips.expenses.charts.byCategory'));
    press(button(tree, t('trips.expenses.overviewLink')));
    expect(open).toHaveBeenCalledTimes(1);
  });
});

describe('TripExpenses: add', () => {
  it('adds an expense with its category, date and optional place, then reloads', async () => {
    (tripsApi.addExpense as jest.Mock).mockResolvedValue(expense({_id: 'e3'}));
    const tree = await mount();
    await openForm(tree);

    fill(tree, '  Bun cha ', '45.000');
    type(tree, t('trips.expenses.form.location'), 'Hanoi');
    pick(tree, 0, t('trips.expenses.categories.shopping'));
    act(() => tree.root.findAllByType(DatePicker)[0].props.onConfirm(new Date(2026, 2, 5, 10)));
    press(button(tree, t('trips.expenses.form.save')));
    await flush();

    expect(tripsApi.addExpense).toHaveBeenCalledWith('t1', {
      name: 'Bun cha',
      amount: 45000,
      currency: 'VND',
      category: 'shopping',
      date: '2026-03-05',
      location: 'Hanoi',
      note: '',
    });
    expect(tripsApi.expenseSummary).toHaveBeenCalledTimes(2);
    expect(field(tree, t('trips.expenses.form.name'))).toBeUndefined();
  });

  it('does not send an invalid form and shows why', async () => {
    const tree = await mount();
    await openForm(tree);

    type(tree, t('trips.expenses.form.amount'), '0');
    press(button(tree, t('trips.expenses.form.save')));

    const text = allText(tree);
    expect(text).toContain(t('trips.expenses.errors.nameRequired'));
    expect(text).toContain(t('trips.expenses.errors.amountInvalid'));
    expect(tripsApi.addExpense).not.toHaveBeenCalled();
  });

  it('keeps what was typed and tells the user when saving fails', async () => {
    (tripsApi.addExpense as jest.Mock).mockRejectedValue(new Error('x'));
    const tree = await mount();
    await openForm(tree);

    fill(tree, 'Keep me', '5000');
    press(button(tree, t('trips.expenses.form.save')));
    await flush();

    expect(alerts.length).toBeGreaterThan(0);
    expect(field(tree, t('trips.expenses.form.name')).props.value).toBe('Keep me');
  });

  it('cancel closes the form without saving, and the AI estimate is never touched', async () => {
    const tree = await mount();
    await openForm(tree);
    fill(tree, 'X', '10');

    press(button(tree, t('common.cancel')));

    expect(field(tree, t('trips.expenses.form.name'))).toBeUndefined();
    expect(tripsApi.addExpense).not.toHaveBeenCalled();
    expect(tripsApi.estimateBudget).not.toHaveBeenCalled();
    expect(tripsApi.updateBudgetEstimate).not.toHaveBeenCalled();
  });
});

describe('TripExpenses: edit and delete', () => {
  it('edits an expense: the form starts with its values and saves the changes', async () => {
    (tripsApi.updateExpense as jest.Mock).mockResolvedValue(expense({name: 'Grab'}));
    const tree = await mount();

    press(button(tree, `${t('trips.expenses.edit')}: Taxi`));
    expect(field(tree, t('trips.expenses.form.name')).props.value).toBe('Taxi');
    expect(field(tree, t('trips.expenses.form.amount')).props.value).toBe('100000');
    type(tree, t('trips.expenses.form.name'), 'Grab');
    press(button(tree, t('trips.expenses.form.save')));
    await flush();

    expect(tripsApi.updateExpense).toHaveBeenCalledWith('t1', 'e1', {
      name: 'Grab',
      amount: 100000,
      currency: 'VND',
      category: 'transport',
      date: '2026-03-02',
      location: 'Da Lat',
      note: 'airport',
    });
    expect(tripsApi.addExpense).not.toHaveBeenCalled();
  });

  it('deletes an expense only after the user confirms', async () => {
    (tripsApi.removeExpense as jest.Mock).mockResolvedValue({});
    const tree = await mount();

    press(button(tree, `${t('trips.expenses.remove')}: Taxi`));
    expect(modal(tree).props.visible).toBe(true);
    expect(tripsApi.removeExpense).not.toHaveBeenCalled();

    act(() => modal(tree).props.onCancel());
    expect(modal(tree).props.visible).toBe(false);
    expect(tripsApi.removeExpense).not.toHaveBeenCalled();

    press(button(tree, `${t('trips.expenses.remove')}: Taxi`));
    await act(async () => modal(tree).props.onConfirm());
    await flush();

    expect(tripsApi.removeExpense).toHaveBeenCalledWith('t1', 'e1');
  });

  it('tells the user when deleting fails', async () => {
    (tripsApi.removeExpense as jest.Mock).mockRejectedValue(new Error('x'));
    const tree = await mount();

    press(button(tree, `${t('trips.expenses.remove')}: Taxi`));
    await act(async () => modal(tree).props.onConfirm());
    await flush();

    expect(alerts.length).toBeGreaterThan(0);
    expect(allText(tree)).toContain('Taxi');
  });
});

describe('TripExpenses: filters', () => {
  it('filters by category and shows the total of the filtered list', async () => {
    const tree = await mount();
    (tripsApi.expenses as jest.Mock).mockResolvedValue(list([food]));

    // dropdown 0 = day, 1 = category (the form is closed)
    pick(tree, 1, t('trips.expenses.categories.food'));
    await flush();

    expect(tripsApi.expenses).toHaveBeenLastCalledWith('t1', {category: 'food'});
    expect(allText(tree)).toContain(t('trips.expenses.filters.total', {amount: '50.000 VND'}));
    expect(allText(tree)).not.toContain('Taxi');
  });

  it('opens and closes the day and category dropdowns', async () => {
    const tree = await mount();

    act(() => dropdowns(tree)[0].props.onToggle());
    act(() => dropdowns(tree)[0].props.onToggle());
    act(() => dropdowns(tree)[1].props.onToggle());
    act(() => dropdowns(tree)[1].props.onToggle());

    expect(dropdowns(tree)).toHaveLength(2);
  });

  it('the form: toggles the category list, opens and cancels the date picker, keeps the note', async () => {
    (tripsApi.addExpense as jest.Mock).mockResolvedValue(expense({_id: 'e3'}));
    const tree = await mount();
    await openForm(tree);

    act(() => dropdowns(tree)[0].props.onToggle());
    act(() => dropdowns(tree)[0].props.onToggle());
    press(button(tree, t('trips.expenses.form.date')));
    act(() => tree.root.findAllByType(DatePicker)[0].props.onCancel());
    fill(tree, 'Coffee', '30000');
    type(tree, t('trips.expenses.form.note'), 'with milk');
    press(button(tree, t('trips.expenses.form.save')));
    await flush();

    expect(tripsApi.addExpense).toHaveBeenCalledWith('t1', expect.objectContaining({name: 'Coffee', note: 'with milk'}));
  });

  it('marks a too long place or note, and shows the button busy while saving', async () => {
    let done: (e: Expense) => void = () => {};
    (tripsApi.addExpense as jest.Mock).mockReturnValue(new Promise<Expense>(resolve => (done = resolve)));
    const tree = await mount();
    await openForm(tree);

    fill(tree, 'Coffee', '30000');
    type(tree, t('trips.expenses.form.location'), 'x'.repeat(205));
    type(tree, t('trips.expenses.form.note'), 'x'.repeat(505));
    press(button(tree, t('trips.expenses.form.save')));
    await flush();
    expect(tripsApi.addExpense).not.toHaveBeenCalled();
    expect(field(tree, t('trips.expenses.form.note')).props.style).toBeTruthy();

    type(tree, t('trips.expenses.form.location'), 'Hanoi');
    type(tree, t('trips.expenses.form.note'), '');
    press(button(tree, t('trips.expenses.form.save')));
    await flush();
    expect(tripsApi.addExpense).toHaveBeenCalledTimes(1);
    expect(button(tree, t('trips.expenses.form.save')).props.disabled).toBe(true);
    done(expense({_id: 'e9'}));
    await flush();
  });

  it('ignores a category or day that is not in the list', async () => {
    const tree = await mount();

    pick(tree, 0, 'not a day');
    await flush();
    expect(tripsApi.expenses).toHaveBeenLastCalledWith('t1', {});
    pick(tree, 1, 'not a category');
    await flush();
    expect(tripsApi.expenses).toHaveBeenLastCalledWith('t1', {});

    await openForm(tree);
    pick(tree, 0, 'not a category');
    expect(dropdowns(tree)[0].props.value).toBe(t('trips.expenses.categories.other'));
  });

  it('filters by one of the days that have expenses, and clears the filters', async () => {
    const tree = await mount();

    pick(tree, 0, '02/03/2026');
    await flush();
    expect(tripsApi.expenses).toHaveBeenLastCalledWith('t1', {from: '2026-03-02', to: '2026-03-02'});

    press(button(tree, t('trips.expenses.filters.clear')));
    await flush();
    expect(tripsApi.expenses).toHaveBeenLastCalledWith('t1', {});
  });

  it('tells apart "no expenses" from "no expense matches"', async () => {
    const tree = await mount();
    (tripsApi.expenses as jest.Mock).mockResolvedValue(list([]));

    pick(tree, 1, t('trips.expenses.categories.shopping'));
    await flush();

    expect(allText(tree)).toContain(t('trips.expenses.emptyFiltered'));
  });
});

describe('TripExpenses: PDF report', () => {
  it('opens the report in the current language', async () => {
    (pdf.exportExpensesPdf as jest.Mock).mockResolvedValue(undefined);
    const tree = await mount();

    press(button(tree, t('trips.expenses.exportPdf')));
    await flush();

    expect(pdf.exportExpensesPdf).toHaveBeenCalledWith('t1', expect.any(String), 'Da Lat');
  });

  it('tells the user when the export fails', async () => {
    (pdf.exportExpensesPdf as jest.Mock).mockRejectedValue(new Error('x'));
    const tree = await mount();

    press(button(tree, t('trips.expenses.exportPdf')));
    await flush();

    expect(alerts.some(a => a.message === t('trips.expenses.errors.exportFailed'))).toBe(true);
  });
});
