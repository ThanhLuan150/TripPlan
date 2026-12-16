import {TextInput, TouchableOpacity} from 'react-native';
import i18n from '../src/i18n';
import {Settlement, SplitExpense, SplitOverview, tripsApi} from '../src/api';
import ConfirmModal from '../src/components/ConfirmModal';
import DropdownInput from '../src/components/DropdownInput';
import GroupExpenses from '../src/components/GroupExpenses';
import {subscribeAlert} from '../src/lib/alert';
import {act, allText, flush, press, renderApp} from './helpers/render';

jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  tripsApi: {
    members: jest.fn(),
    splitExpenses: jest.fn(),
    addSplitExpense: jest.fn(),
    updateSplitExpense: jest.fn(),
    removeSplitExpense: jest.fn(),
    splitBalances: jest.fn(),
    settlements: jest.fn(),
    settleDebt: jest.fn(),
    voidSettlement: jest.fn(),
  },
}));

const t = (key: string, opts?: object) => (i18n.t as any)(key, opts) as string;
type Tree = ReturnType<typeof renderApp>;

const person = (id: string, fullname = `Name ${id}`) => ({id, fullname, username: id, image: ''});
const A = person('a', 'An');
const B = person('b', 'Binh');
const C = person('c', 'Chi');

const expense = (over: Partial<SplitExpense> = {}): SplitExpense => ({
  _id: 'e1',
  tripId: 't1',
  name: 'Dinner',
  amount: 90000,
  category: 'food',
  date: '2026-03-03',
  location: 'Da Lat',
  note: 'seafood',
  splitType: 'equal',
  paidBy: A,
  createdBy: B,
  shares: [
    {user: A, amount: 30000},
    {user: B, amount: 30000},
    {user: C, amount: 30000},
  ],
  createdAt: '2026-03-03T09:00:00.000Z',
  updatedAt: '2026-03-03T09:00:00.000Z',
  ...over,
});
const overview = (over: Partial<SplitOverview> = {}): SplitOverview => ({
  tripId: 't1',
  currency: 'VND',
  count: 1,
  total: 90000,
  settledAmount: 0,
  members: [
    {user: A, paid: 90000, owed: 30000, sent: 0, received: 0, net: 60000, status: 'owed', isMember: true},
    {user: B, paid: 0, owed: 30000, sent: 0, received: 0, net: -30000, status: 'owes', isMember: true},
    {user: C, paid: 0, owed: 30000, sent: 0, received: 0, net: -30000, status: 'owes', isMember: true},
  ],
  debts: [
    {from: B, to: A, amount: 30000},
    {from: C, to: A, amount: 30000},
  ],
  mine: [],
  allSettled: false,
  ...over,
});
const settlement = (over: Partial<Settlement> = {}): Settlement => ({
  id: 's1',
  tripId: 't1',
  from: B,
  to: A,
  amount: 10000,
  note: 'cash',
  status: 'paid',
  createdBy: B,
  voidedBy: null,
  voidedAt: null,
  createdAt: '2026-03-04T09:00:00.000Z',
  ...over,
});

const button = (tree: Tree, label: string) =>
  tree.root.findAll(n => n.props.accessibilityLabel === label && n.props.onPress && n.type === TouchableOpacity)[0];
const field = (tree: Tree, label: string) =>
  tree.root.findAll(n => n.type === TextInput && n.props.accessibilityLabel === label)[0];
const type = (tree: Tree, label: string, text: string) => act(() => field(tree, label).props.onChangeText(text));
const modals = (tree: Tree) => tree.root.findAllByType(ConfirmModal);
const dropdowns = (tree: Tree) => tree.root.findAllByType(DropdownInput);
const mount = async (role: 'owner' | 'edit' | 'view' = 'view', me = 'b') => {
  (tripsApi.members as jest.Mock).mockResolvedValue({
    role,
    me,
    owner: {...A, role: 'owner'},
    members: [
      {...B, role: 'edit'},
      {...C, role: 'view'},
    ],
    maxMembers: 10,
  });
  const tree = renderApp(<GroupExpenses tripId="t1" role={role} />);
  await flush();
  return tree;
};
const tab = async (tree: Tree, name: 'expenses' | 'balances' | 'history') => {
  press(button(tree, t(`trips.split.tabs.${name}`)));
  await flush();
};

let alerts: any[] = [];
let off: () => void;
beforeEach(() => {
  jest.clearAllMocks();
  (tripsApi.splitExpenses as jest.Mock).mockResolvedValue({tripId: 't1', currency: 'VND', total: 90000, expenses: [expense()]});
  (tripsApi.splitBalances as jest.Mock).mockResolvedValue(overview());
  (tripsApi.settlements as jest.Mock).mockResolvedValue([settlement()]);
  (tripsApi.addSplitExpense as jest.Mock).mockResolvedValue(expense());
  (tripsApi.updateSplitExpense as jest.Mock).mockResolvedValue(expense());
  (tripsApi.removeSplitExpense as jest.Mock).mockResolvedValue({});
  (tripsApi.settleDebt as jest.Mock).mockResolvedValue(settlement());
  (tripsApi.voidSettlement as jest.Mock).mockResolvedValue(settlement({status: 'voided'}));
  alerts = [];
  off = subscribeAlert(a => alerts.push(a));
});
afterEach(() => off());

describe('GroupExpenses: expense list and detail', () => {
  it('shows the expenses with who paid and how they are shared', async () => {
    const text = allText(await mount());

    expect(tripsApi.splitExpenses).toHaveBeenCalledWith('t1');
    expect(text).toContain('Dinner');
    expect(text).toContain('03/03/2026');
    expect(text).toContain('90.000 VND');
    expect(text).toContain(t('trips.split.paidBy', {name: 'An'}));
    expect(text).toContain(t('trips.split.splitType.equal'));
  });

  it('opens the detail of an expense: the payer and the share of each person', async () => {
    const tree = await mount();
    expect(allText(tree)).not.toContain(t('trips.split.addedBy', {name: 'Binh'}));

    press(button(tree, `${t('trips.split.showDetails')}: Dinner`));
    const text = allText(tree);

    expect(text).toContain(t('trips.split.addedBy', {name: 'Binh'}));
    expect(text).toContain('seafood');
    expect(text).toContain(t('trips.split.detail.share', {name: 'Chi'}));
    expect(text).toContain(t('trips.split.detail.paid', {name: 'An'}));

    press(button(tree, `${t('trips.split.hideDetails')}: Dinner`));
    expect(allText(tree)).not.toContain('seafood');
  });

  it('says so when there are no expenses, and when they cannot be loaded', async () => {
    (tripsApi.splitExpenses as jest.Mock).mockResolvedValue({tripId: 't1', currency: 'VND', total: 0, expenses: []});
    expect(allText(await mount())).toContain(t('trips.split.empty'));
    (tripsApi.splitExpenses as jest.Mock).mockRejectedValue(new Error('x'));
    expect(allText(await mount())).toContain(t('trips.split.loadFailed'));
  });

  it('lets the author and the owner change an expense, but not other members', async () => {
    // Binh wrote it
    expect(button(await mount('edit', 'b'), `${t('trips.expenses.edit')}: Dinner`)).toBeDefined();
    // the owner may change anything
    expect(button(await mount('owner', 'a'), `${t('trips.expenses.remove')}: Dinner`)).toBeDefined();
    // Chi did not write it and does not own the trip
    const other = await mount('view', 'c');
    expect(button(other, `${t('trips.expenses.edit')}: Dinner`)).toBeUndefined();
    expect(button(other, `${t('trips.expenses.remove')}: Dinner`)).toBeUndefined();
  });
});

describe('GroupExpenses: adding and editing', () => {
  const open = async (tree: Tree) => {
    press(button(tree, t('trips.split.add')));
    await flush();
  };

  it('adds an equal split among everybody, paid by the signed-in member', async () => {
    const tree = await mount('view', 'b');
    await open(tree);
    type(tree, t('trips.expenses.form.name'), 'Taxi');
    type(tree, t('trips.expenses.form.amount'), '100');
    // 100 among 3: the remainder goes to the first people
    expect(allText(tree)).toContain('34 VND');

    press(button(tree, t('trips.expenses.form.save')));
    await flush();

    expect(tripsApi.addSplitExpense).toHaveBeenCalledWith(
      't1',
      expect.objectContaining({
        name: 'Taxi',
        amount: 100,
        splitType: 'equal',
        paidBy: 'b',
        participants: ['a', 'b', 'c'],
      }),
    );
    // closes the form and reloads the three lists
    expect(tree.root.findAllByType(DropdownInput)).toHaveLength(0);
    expect((tripsApi.splitExpenses as jest.Mock).mock.calls.length).toBeGreaterThan(1);
    expect((tripsApi.splitBalances as jest.Mock).mock.calls.length).toBeGreaterThan(1);
  });

  it('chooses the participants and the payer', async () => {
    const tree = await mount('view', 'b');
    await open(tree);
    type(tree, t('trips.expenses.form.name'), 'Taxi');
    type(tree, t('trips.expenses.form.amount'), '100');
    press(button(tree, 'Chi')); // Chi does not take part
    // the payer dropdown is the second one (category first)
    act(() => dropdowns(tree)[1].props.onPick('Chi'));
    press(button(tree, t('trips.expenses.form.save')));
    await flush();

    expect(tripsApi.addSplitExpense).toHaveBeenCalledWith(
      't1',
      expect.objectContaining({paidBy: 'c', participants: ['a', 'b']}),
    );
  });

  it('needs a name, an amount and at least one participant, and shows each error', async () => {
    const tree = await mount();
    await open(tree);
    for (const id of ['An', 'Binh', 'Chi']) {press(button(tree, id));}
    press(button(tree, t('trips.expenses.form.save')));
    const text = allText(tree);

    expect(text).toContain(t('trips.expenses.errors.nameRequired'));
    expect(text).toContain(t('trips.expenses.errors.amountInvalid'));
    expect(text).toContain(t('trips.split.errors.participantsRequired'));
    expect(tripsApi.addSplitExpense).not.toHaveBeenCalled();
  });

  it('a custom split shows what is left and only saves when the shares add up', async () => {
    const tree = await mount('view', 'b');
    await open(tree);
    type(tree, t('trips.expenses.form.name'), 'Hotel');
    type(tree, t('trips.expenses.form.amount'), '100000');
    press(button(tree, t('trips.split.splitType.custom')));
    press(button(tree, 'Chi'));
    type(tree, t('trips.split.form.shareOf', {name: 'An'}), '60000');
    type(tree, t('trips.split.form.shareOf', {name: 'Binh'}), '30000');

    expect(allText(tree)).toContain(t('trips.split.form.remainingLeft', {amount: '10.000 VND'}));
    press(button(tree, t('trips.expenses.form.save')));
    expect(allText(tree)).toContain(t('trips.split.errors.sharesMismatch'));
    expect(tripsApi.addSplitExpense).not.toHaveBeenCalled();

    type(tree, t('trips.split.form.shareOf', {name: 'Binh'}), '40000');
    expect(allText(tree)).toContain(t('trips.split.form.remainingZero'));
    press(button(tree, t('trips.expenses.form.save')));
    await flush();

    expect(tripsApi.addSplitExpense).toHaveBeenCalledWith(
      't1',
      expect.objectContaining({
        splitType: 'custom',
        participants: [
          {userId: 'a', amount: 60000},
          {userId: 'b', amount: 40000},
        ],
      }),
    );
  });

  it('says too much was given when the shares pass the amount', async () => {
    const tree = await mount();
    await open(tree);
    type(tree, t('trips.expenses.form.amount'), '100');
    press(button(tree, t('trips.split.splitType.custom')));
    type(tree, t('trips.split.form.shareOf', {name: 'An'}), '150');
    expect(allText(tree)).toContain(t('trips.split.form.remainingOver', {amount: '50 VND'}));
  });

  it('keeps the form and shows the error when saving fails', async () => {
    (tripsApi.addSplitExpense as jest.Mock).mockRejectedValue(new Error('boom'));
    const tree = await mount();
    await open(tree);
    type(tree, t('trips.expenses.form.name'), 'Taxi');
    type(tree, t('trips.expenses.form.amount'), '100');
    press(button(tree, t('trips.expenses.form.save')));
    await flush();

    expect(alerts.at(-1)).toMatchObject({type: 'error', title: t('trips.split.errors.saveFailed')});
    expect((field(tree, t('trips.expenses.form.name')).props as any).value).toBe('Taxi');
  });

  it('edits an expense with its values filled in', async () => {
    const tree = await mount('edit', 'b');
    press(button(tree, `${t('trips.expenses.edit')}: Dinner`));
    expect(field(tree, t('trips.expenses.form.name')).props.value).toBe('Dinner');
    expect(field(tree, t('trips.expenses.form.amount')).props.value).toBe('90000');

    type(tree, t('trips.expenses.form.name'), 'Late dinner');
    press(button(tree, t('trips.expenses.form.save')));
    await flush();

    expect(tripsApi.updateSplitExpense).toHaveBeenCalledWith(
      't1',
      'e1',
      expect.objectContaining({name: 'Late dinner', paidBy: 'a', participants: ['a', 'b', 'c']}),
    );
  });

  it('cancels the form', async () => {
    const tree = await mount();
    await open(tree);
    press(button(tree, t('common.cancel')));
    expect(field(tree, t('trips.expenses.form.name'))).toBeUndefined();
  });
});

describe('GroupExpenses: deleting', () => {
  it('asks in the app (no system dialog) before deleting', async () => {
    const tree = await mount('owner', 'a');
    press(button(tree, `${t('trips.expenses.remove')}: Dinner`));
    expect(modals(tree)[0].props.visible).toBe(true);
    expect(modals(tree)[0].props.title).toBe(t('trips.split.deleteText', {name: 'Dinner'}));

    act(() => modals(tree)[0].props.onConfirm());
    await flush();

    expect(tripsApi.removeSplitExpense).toHaveBeenCalledWith('t1', 'e1');
    expect(modals(tree)[0].props.visible).toBe(false);
  });

  it('keeps the expense when the question is cancelled, and reports a failure', async () => {
    const tree = await mount('owner', 'a');
    press(button(tree, `${t('trips.expenses.remove')}: Dinner`));
    act(() => modals(tree)[0].props.onCancel());
    expect(tripsApi.removeSplitExpense).not.toHaveBeenCalled();

    (tripsApi.removeSplitExpense as jest.Mock).mockRejectedValue(new Error('x'));
    press(button(tree, `${t('trips.expenses.remove')}: Dinner`));
    act(() => modals(tree)[0].props.onConfirm());
    await flush();
    expect(alerts.at(-1)).toMatchObject({type: 'error', title: t('trips.split.errors.deleteFailed')});
  });
});

describe('GroupExpenses: balances and debts', () => {
  it('shows what each person paid, owes and who owes whom', async () => {
    const tree = await mount('view', 'b');
    await tab(tree, 'balances');
    const text = allText(tree);

    expect(tripsApi.splitBalances).toHaveBeenCalledWith('t1');
    expect(text).toContain('An');
    expect(text).toContain('+60.000 VND');
    expect(text).toContain('-30.000 VND');
    expect(text).toContain(t('trips.split.status.owed'));
    expect(text).toContain(t('trips.split.status.owes'));
    expect(text).toContain(`Binh (${t('trips.split.you')})`);
    expect(text).toContain(t('trips.split.owes', {from: 'Binh', to: 'An'}));
    expect(text).toContain(t('trips.split.owes', {from: 'Chi', to: 'An'}));
  });

  it('only offers "mark as paid" to the debtor, the creditor and the owner', async () => {
    // Binh is the debtor of the first debt only
    const mine = await mount('edit', 'b');
    await tab(mine, 'balances');
    expect(button(mine, t('trips.split.markPaidItem', {from: 'Binh', to: 'An'}))).toBeDefined();
    expect(button(mine, t('trips.split.markPaidItem', {from: 'Chi', to: 'An'}))).toBeUndefined();

    const owner = await mount('owner', 'a');
    await tab(owner, 'balances');
    expect(button(owner, t('trips.split.markPaidItem', {from: 'Chi', to: 'An'}))).toBeDefined();
  });

  it('marks a part of a debt as paid, with a note', async () => {
    const tree = await mount('edit', 'b');
    await tab(tree, 'balances');
    press(button(tree, t('trips.split.markPaidItem', {from: 'Binh', to: 'An'})));
    expect(field(tree, t('trips.split.settle.amount')).props.value).toBe('30000');

    type(tree, t('trips.split.settle.amount'), '10.000');
    type(tree, t('trips.split.settle.note'), 'cash');
    press(button(tree, t('trips.split.settle.confirm')));
    await flush();

    expect(tripsApi.settleDebt).toHaveBeenCalledWith('t1', {from: 'b', to: 'a', amount: 10000, note: 'cash'});
    expect(field(tree, t('trips.split.settle.amount'))).toBeUndefined();
  });

  it('refuses an amount above the debt, a zero amount and a long note', async () => {
    const tree = await mount('edit', 'b');
    await tab(tree, 'balances');
    press(button(tree, t('trips.split.markPaidItem', {from: 'Binh', to: 'An'})));

    type(tree, t('trips.split.settle.amount'), '30001');
    press(button(tree, t('trips.split.settle.confirm')));
    expect(allText(tree)).toContain(t('trips.split.settle.amountInvalid', {max: '30.000 VND'}));
    type(tree, t('trips.split.settle.amount'), '0');
    press(button(tree, t('trips.split.settle.confirm')));
    expect(allText(tree)).toContain(t('trips.split.settle.amountInvalid', {max: '30.000 VND'}));

    type(tree, t('trips.split.settle.amount'), '100');
    type(tree, t('trips.split.settle.note'), 'x'.repeat(201));
    press(button(tree, t('trips.split.settle.confirm')));
    expect(allText(tree)).toContain(t('trips.split.settle.noteTooLong', {max: 200}));
    expect(tripsApi.settleDebt).not.toHaveBeenCalled();
  });

  it('reports a payment that could not be saved, and closes the panel when cancelled', async () => {
    (tripsApi.settleDebt as jest.Mock).mockRejectedValue(new Error('x'));
    const tree = await mount('edit', 'b');
    await tab(tree, 'balances');
    press(button(tree, t('trips.split.markPaidItem', {from: 'Binh', to: 'An'})));
    press(button(tree, t('trips.split.settle.confirm')));
    await flush();
    expect(alerts.at(-1)).toMatchObject({type: 'error', title: t('trips.split.errors.settleFailed')});

    press(button(tree, t('common.cancel')));
    expect(field(tree, t('trips.split.settle.amount'))).toBeUndefined();
  });

  it('says everything is settled, or that there is nothing to share yet', async () => {
    (tripsApi.splitBalances as jest.Mock).mockResolvedValue(overview({debts: [], allSettled: true}));
    const settled = await mount();
    await tab(settled, 'balances');
    expect(allText(settled)).toContain(t('trips.split.allSettled'));

    (tripsApi.splitBalances as jest.Mock).mockResolvedValue(overview({debts: [], allSettled: true, count: 0}));
    const none = await mount();
    await tab(none, 'balances');
    expect(allText(none)).toContain(t('trips.split.noExpensesYet'));
  });

  it('says when the balances cannot be loaded', async () => {
    (tripsApi.splitBalances as jest.Mock).mockRejectedValue(new Error('x'));
    const tree = await mount();
    await tab(tree, 'balances');
    expect(allText(tree)).toContain(t('trips.split.loadFailed'));
  });
});

describe('GroupExpenses: settlement history', () => {
  it('lists the payments with their note and status', async () => {
    (tripsApi.settlements as jest.Mock).mockResolvedValue([
      settlement(),
      settlement({id: 's2', status: 'voided', voidedBy: A, voidedAt: '2026-03-05T09:00:00.000Z', note: ''}),
    ]);
    const tree = await mount('view', 'b');
    await tab(tree, 'history');
    const text = allText(tree);

    expect(text).toContain(t('trips.split.history.paid', {from: 'Binh', to: 'An'}));
    expect(text).toContain('10.000 VND');
    expect(text).toContain('04/03/2026 · cash');
    expect(text).toContain(t('trips.split.history.status.paid'));
    expect(text).toContain(t('trips.split.history.status.voided'));
    expect(text).toContain(t('trips.split.history.undoneBy', {name: 'An'}));
  });

  it('says so when there are no payments, and when they cannot be loaded', async () => {
    (tripsApi.settlements as jest.Mock).mockResolvedValue([]);
    const empty = await mount();
    await tab(empty, 'history');
    expect(allText(empty)).toContain(t('trips.split.history.empty'));

    (tripsApi.settlements as jest.Mock).mockRejectedValue(new Error('x'));
    const failed = await mount();
    await tab(failed, 'history');
    expect(allText(failed)).toContain(t('trips.split.loadFailed'));
  });

  it('undoes a payment after an in-app question, only for people involved or the owner', async () => {
    const stranger = await mount('view', 'c');
    await tab(stranger, 'history');
    expect(button(stranger, t('trips.split.history.undoItem', {from: 'Binh', to: 'An'}))).toBeUndefined();

    const tree = await mount('edit', 'b');
    await tab(tree, 'history');
    press(button(tree, t('trips.split.history.undoItem', {from: 'Binh', to: 'An'})));
    const undoModal = modals(tree)[1];
    expect(undoModal.props.visible).toBe(true);
    expect(undoModal.props.title).toBe(
      t('trips.split.history.undoText', {from: 'Binh', to: 'An', amount: '10.000 VND'}),
    );

    act(() => undoModal.props.onConfirm());
    await flush();
    expect(tripsApi.voidSettlement).toHaveBeenCalledWith('t1', 's1');
  });

  it('keeps the payment when the question is cancelled, and reports a failure', async () => {
    const tree = await mount('owner', 'a');
    await tab(tree, 'history');
    press(button(tree, t('trips.split.history.undoItem', {from: 'Binh', to: 'An'})));
    act(() => modals(tree)[1].props.onCancel());
    expect(tripsApi.voidSettlement).not.toHaveBeenCalled();

    (tripsApi.voidSettlement as jest.Mock).mockRejectedValue(new Error('x'));
    press(button(tree, t('trips.split.history.undoItem', {from: 'Binh', to: 'An'})));
    act(() => modals(tree)[1].props.onConfirm());
    await flush();
    expect(alerts.at(-1)).toMatchObject({type: 'error', title: t('trips.split.errors.undoFailed')});
  });

  it('offers no undo for a payment that is already undone', async () => {
    (tripsApi.settlements as jest.Mock).mockResolvedValue([settlement({status: 'voided', voidedBy: A})]);
    const tree = await mount('owner', 'a');
    await tab(tree, 'history');
    expect(button(tree, t('trips.split.history.undoItem', {from: 'Binh', to: 'An'}))).toBeUndefined();
  });
});
