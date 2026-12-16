import {tripDetail, trips} from '../../support/fixtures';
import {expectCall, expectNoCall, mockApi, signIn, t, visit} from '../../support/helpers';

// TRIP-003: splitting the expenses of a group trip in the browser (the backend is mocked): equal split, custom split,
// who owes whom, marking a debt as paid and the settlement history.
const person = (id: string, fullname: string) => ({id, fullname, username: id, image: ''});
const OWNER = person('o', 'Chủ Nhà');
const LAN = person('l', 'Lan Anh');
const MINH = person('m', 'Minh Khoa');

const members = {
  role: 'owner',
  me: 'o',
  maxMembers: 20,
  owner: {...OWNER, role: 'owner'},
  members: [
    {...LAN, role: 'edit'},
    {...MINH, role: 'view'},
  ],
};
const dinner = {
  _id: 'e1', tripId: 't1', name: 'Dinner', amount: 90000, category: 'food', date: '2026-03-02', location: '', note: '',
  splitType: 'equal', paidBy: OWNER, createdBy: OWNER,
  shares: [
    {user: OWNER, amount: 30000},
    {user: LAN, amount: 30000},
    {user: MINH, amount: 30000},
  ],
  createdAt: '2026-03-02T09:00:00.000Z', updatedAt: '2026-03-02T09:00:00.000Z',
};
const row = (user: typeof OWNER, paid: number, owed: number, net: number, status: string) => ({user, paid, owed, sent: 0, received: 0, net, status, isMember: true});
const overview = (extra: Record<string, unknown> = {}) => ({
  tripId: 't1', currency: 'VND', count: 1, total: 90000, settledAmount: 0,
  members: [row(OWNER, 90000, 30000, 60000, 'owed'), row(LAN, 0, 30000, -30000, 'owes'), row(MINH, 0, 30000, -30000, 'owes')],
  debts: [{from: LAN, to: OWNER, amount: 30000}, {from: MINH, to: OWNER, amount: 30000}],
  mine: [], allSettled: false,
  ...extra,
});
const base = {
  'GET /trip-plan/get-trip/t1': {tripDatas: tripDetail},
  'GET /trip-plan/get-trip': {dataTrip: trips},
  'GET /trip-plan/t1/members': members,
  // the owner's personal tracker is on the same page
  'GET /trip-plan/t1/expenses': {currency: 'VND', total: 0, expenses: []},
  'GET /trip-plan/t1/expenses/summary': {
    currency: 'VND', count: 0, total: 0, budget: null, remaining: null, percentUsed: null, status: 'none',
    comparison: [], byCategory: [], byDay: [],
  },
};

describe('group expense splitting on the trip page', () => {
  beforeEach(() => {
    signIn();
  });

  it('adds an expense split equally, then a custom one that must add up', () => {
    let expenses: unknown[] = [];
    const calls = mockApi({
      ...base,
      'GET /trip-plan/t1/split/expenses': () => ({tripId: 't1', currency: 'VND', total: 0, expenses}),
      'GET /trip-plan/t1/split/balances': overview(),
      'GET /trip-plan/t1/split/settlements': {items: []},
      'POST /trip-plan/t1/split/expenses': (call: {body: Record<string, unknown>}) => {
        const expense = {...dinner, name: call.body.name, amount: call.body.amount, splitType: call.body.splitType};
        expenses = [expense, ...expenses];
        return {expense};
      },
    });
    visit('/assistant/trips/t1');
    cy.findByText(t('trips.split.empty')).should('be.visible');

    // equal: everybody by default, the shares are previewed (100000 / 3)
    cy.findByRole('button', {name: t('trips.split.add')}).click();
    cy.findByLabelText(t('trips.expenses.form.name')).type('Hotel');
    cy.get('#split-amount').type('100000');
    cy.findByText('33.334 VND').should('be.visible');
    cy.findAllByText('33.333 VND').should('have.length', 2);
    cy.findByRole('button', {name: t('trips.expenses.form.save')}).click();
    expectCall(calls, 'POST', '/trip-plan/t1/split/expenses')
      .its('body')
      .should('include', {name: 'Hotel', amount: 100000, splitType: 'equal', paidBy: 'o'});
    cy.findByText('Hotel').should('be.visible');

    // custom: refused until the shares add up to the expense
    cy.findByRole('button', {name: t('trips.split.add')}).click();
    cy.findByLabelText(t('trips.expenses.form.name')).type('Gifts');
    cy.get('#split-amount').type('100000');
    cy.findByRole('radio', {name: t('trips.split.splitType.custom')}).click();
    cy.findByLabelText(t('trips.split.form.shareOf', {name: 'Chủ Nhà'})).type('60000');
    cy.findByLabelText(t('trips.split.form.shareOf', {name: 'Lan Anh'})).type('30000');
    cy.findByLabelText(t('trips.split.form.shareOf', {name: 'Minh Khoa'})).type('5000');
    cy.findByTestId('split-remaining').should('contain.text', '5.000 VND');
    cy.findByRole('button', {name: t('trips.expenses.form.save')}).click();
    cy.findByText(t('trips.split.errors.sharesMismatch')).should('be.visible');
    cy.then(() => expect(calls.filter(c => c.method === 'POST')).to.have.length(1));

    cy.findByLabelText(t('trips.split.form.shareOf', {name: 'Minh Khoa'})).clear().type('10000');
    cy.findByTestId('split-remaining').should('contain.text', t('trips.split.form.remainingZero'));
    cy.findByRole('button', {name: t('trips.expenses.form.save')}).click();
    cy.then(() => {
      const last = calls.filter(c => c.method === 'POST').at(-1)!;
      expect(last.body).to.deep.include({splitType: 'custom', amount: 100000});
      expect((last.body as {participants: unknown[]}).participants).to.deep.eq([
        {userId: 'o', amount: 60000},
        {userId: 'l', amount: 30000},
        {userId: 'm', amount: 10000},
      ]);
    });
  });

  it('shows the detail of an expense and who paid', () => {
    mockApi({
      ...base,
      'GET /trip-plan/t1/split/expenses': {tripId: 't1', currency: 'VND', total: 90000, expenses: [dinner]},
      'GET /trip-plan/t1/split/balances': overview(),
      'GET /trip-plan/t1/split/settlements': {items: []},
    });
    visit('/assistant/trips/t1');

    cy.findByRole('button', {name: `${t('trips.split.showDetails')}: Dinner`}).click();
    cy.findByTestId('split-detail-e1')
      .should('contain.text', t('trips.split.detail.paid', {name: 'Chủ Nhà'}))
      .and('contain.text', t('trips.split.detail.share', {name: 'Minh Khoa'}));
  });

  it('shows who owes whom, marks a debt as paid and lists it in the history, which can be undone', () => {
    let settled = false;
    let voided = false;
    const settlement = () => ({
      id: 's1', tripId: 't1', from: LAN, to: OWNER, amount: 30000, note: 'cash', status: voided ? 'voided' : 'paid',
      createdBy: LAN, voidedBy: voided ? OWNER : null, voidedAt: null, createdAt: '2026-03-04T09:00:00.000Z',
    });
    const calls = mockApi({
      ...base,
      'GET /trip-plan/t1/split/expenses': {tripId: 't1', currency: 'VND', total: 90000, expenses: [dinner]},
      'GET /trip-plan/t1/split/balances': () =>
        settled && !voided
          ? overview({settledAmount: 30000, members: [row(OWNER, 90000, 30000, 30000, 'owed'), row(LAN, 0, 30000, 0, 'settled'), row(MINH, 0, 30000, -30000, 'owes')], debts: [{from: MINH, to: OWNER, amount: 30000}]})
          : overview(),
      'GET /trip-plan/t1/split/settlements': () => ({items: settled ? [settlement()] : []}),
      'POST /trip-plan/t1/split/settlements': () => {
        settled = true;
        return {settlement: settlement()};
      },
      'POST /trip-plan/t1/split/settlements/s1/void': () => {
        voided = true;
        return {settlement: settlement()};
      },
    });
    visit('/assistant/trips/t1');

    cy.findByRole('tab', {name: t('trips.split.tabs.balances')}).click();
    cy.findByTestId('balance-m').should('contain.text', t('trips.split.status.owes'));
    cy.findByText(t('trips.split.owes', {from: 'Lan Anh', to: 'Chủ Nhà'})).should('be.visible');

    // marking asks first, and a payment above the debt is refused
    cy.findByRole('button', {name: t('trips.split.markPaidItem', {from: 'Lan Anh', to: 'Chủ Nhà'})}).click();
    cy.findByLabelText(t('trips.split.settle.amount')).clear().type('30001');
    cy.findByRole('dialog').findByRole('button', {name: t('trips.split.settle.confirm')}).click();
    cy.findByText(t('trips.split.settle.amountInvalid', {max: '30.000 VND'})).should('be.visible');
    cy.then(() => expectNoCall(calls, 'POST', '/trip-plan/t1/split/settlements'));

    cy.findByLabelText(t('trips.split.settle.amount')).clear().type('30000');
    cy.get('#settle-note').type('cash');
    cy.findByRole('dialog').findByRole('button', {name: t('trips.split.settle.confirm')}).click();
    expectCall(calls, 'POST', '/trip-plan/t1/split/settlements')
      .its('body')
      .should('deep.eq', {from: 'l', to: 'o', amount: 30000, note: 'cash'});
    cy.findByTestId('balance-l').should('contain.text', t('trips.split.status.settled'));

    // history, then undo
    cy.findByRole('tab', {name: t('trips.split.tabs.history')}).click();
    cy.findByTestId('settlement-s1').should('contain.text', t('trips.split.history.status.paid')).and('contain.text', 'cash');
    cy.findByRole('button', {name: t('trips.split.history.undoItem', {from: 'Lan Anh', to: 'Chủ Nhà'})}).click();
    cy.findByRole('dialog').findByRole('button', {name: t('trips.split.history.undo')}).click();
    expectCall(calls, 'POST', '/trip-plan/t1/split/settlements/s1/void');
    cy.findByTestId('settlement-s1').should('contain.text', t('trips.split.history.status.voided'));
    cy.findByRole('tab', {name: t('trips.split.tabs.balances')}).click();
    cy.findByTestId('balance-l').should('contain.text', t('trips.split.status.owes'));
  });

  it('says so when everybody is settled', () => {
    mockApi({
      ...base,
      'GET /trip-plan/t1/split/expenses': {tripId: 't1', currency: 'VND', total: 90000, expenses: [dinner]},
      'GET /trip-plan/t1/split/balances': overview({debts: [], allSettled: true, members: [row(OWNER, 90000, 30000, 0, 'settled'), row(LAN, 0, 30000, 0, 'settled'), row(MINH, 0, 30000, 0, 'settled')]}),
      'GET /trip-plan/t1/split/settlements': {items: []},
    });
    visit('/assistant/trips/t1');

    cy.findByRole('tab', {name: t('trips.split.tabs.balances')}).click();
    cy.findByText(t('trips.split.allSettled')).should('be.visible');
  });
});
