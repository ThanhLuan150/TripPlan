import {tripDetail, trips} from '../../support/fixtures';
import {expectCall, expectNoCall, mockApi, reply, signIn, t, visit} from '../../support/helpers';

const taxi = {
  _id: 'e1', tripId: 't1', name: 'Taxi', amount: 100000, category: 'transport', date: '2026-03-02', location: 'Đà Lạt', note: '',
  createdAt: '2026-03-02T09:00:00.000Z', updatedAt: '2026-03-02T09:00:00.000Z',
};
const summary = (extra: Record<string, unknown> = {}) => ({
  currency: 'VND', count: 1, total: 100000,
  budget: {isEstimate: true, total: 1000000, source: 'ai'}, remaining: 900000, percentUsed: 10, status: 'ok',
  comparison: [
    {key: 'accommodation', budget: 500000, spent: 0, remaining: 500000, over: false},
    {key: 'food', budget: 200000, spent: 0, remaining: 200000, over: false},
    {key: 'transport', budget: 100000, spent: 100000, remaining: 0, over: false},
    {key: 'activities', budget: 100000, spent: 0, remaining: 100000, over: false},
    {key: 'other', budget: 100000, spent: 0, remaining: 100000, over: false},
  ],
  byCategory: [{key: 'transport', spent: 100000}],
  byDay: [{date: '2026-03-02', total: 100000}],
  ...extra,
});
const base = {
  'GET /trip-plan/get-trip/t1': {tripDatas: tripDetail},
  'GET /trip-plan/get-trip': {dataTrip: trips},
  // the weather widget (TRIP-005) is not what these specs are about: a trip without a known place shows no forecast and no error
  'GET /trip-plan/t1/weather': {weather: {available: false, reason: 'NO_LOCATION', provider: {name: 'Open-Meteo', url: 'https://open-meteo.com/'}, location: null, range: null, today: null, days: []}},
};
const category = (label: string, option: string) => {
  cy.findByRole('button', {name: label}).click();
  cy.findByRole('listbox', {name: label}).findByRole('button', {name: option}).click();
};

describe('expense tracker on the trip page', () => {
  beforeEach(() => {
    signIn();
  });

  it('adds, edits and deletes an expense, and the totals follow', () => {
    let expenses: unknown[] = [taxi];
    const calls = mockApi({
      ...base,
      'GET /trip-plan/t1/expenses': () => ({currency: 'VND', total: 0, expenses}),
      'GET /trip-plan/t1/expenses/summary': () => summary(),
      'POST /trip-plan/t1/expenses': (call: {body: Record<string, unknown>}) => {
        const expense = {...call.body, _id: 'e2', tripId: 't1', createdAt: '2026-03-03T09:00:00.000Z', updatedAt: '2026-03-03T09:00:00.000Z'};
        expenses = [expense, ...expenses];
        return {expense};
      },
      'PUT /trip-plan/t1/expenses/e1': (call: {body: Record<string, unknown>}) => {
        expenses = expenses.map((e: any) => (e._id === 'e1' ? {...e, ...call.body} : e));
        return {expense: expenses.find((e: any) => e._id === 'e1')};
      },
      'DELETE /trip-plan/t1/expenses/e1': () => {
        expenses = expenses.filter((e: any) => e._id !== 'e1');
        return {message: 'ok'};
      },
    });
    visit('/assistant/trips/t1');
    cy.findByText('Taxi').should('be.visible');

    // validation: nothing is sent while the form is invalid
    cy.findByRole('button', {name: t('trips.expenses.add')}).click();
    cy.findByRole('button', {name: t('trips.expenses.form.save')}).click();
    cy.findByText(t('trips.expenses.errors.nameRequired')).should('be.visible');
    cy.findByText(t('trips.expenses.errors.amountInvalid')).should('be.visible');
    cy.then(() => expectNoCall(calls, 'POST'));

    // add
    cy.findByLabelText(t('trips.expenses.form.name')).type('Bún chả');
    cy.findByLabelText(t('trips.expenses.form.amount')).type('45000');
    category(t('trips.expenses.form.category'), t('trips.expenses.categories.food'));
    cy.findByRole('button', {name: t('trips.expenses.form.save')}).click();
    expectCall(calls, 'POST', '/trip-plan/t1/expenses')
      .its('body')
      .should('include', {name: 'Bún chả', amount: 45000, category: 'food', location: '', note: ''});
    cy.findByText('Bún chả').should('be.visible');

    // edit
    cy.findByRole('button', {name: `${t('trips.expenses.edit')}: Taxi`}).click();
    cy.findByLabelText(t('trips.expenses.form.name')).clear().type('Grab');
    cy.findByRole('button', {name: t('trips.expenses.form.save')}).click();
    expectCall(calls, 'PUT', '/trip-plan/t1/expenses/e1').its('body').should('include', {name: 'Grab', amount: 100000});
    cy.findByText('Grab').should('be.visible');

    // delete asks first
    cy.findByRole('button', {name: `${t('trips.expenses.remove')}: Grab`}).click();
    cy.findByRole('button', {name: t('common.cancel')}).click();
    cy.then(() => expectNoCall(calls, 'DELETE'));
    cy.findByRole('button', {name: `${t('trips.expenses.remove')}: Grab`}).click();
    cy.findByRole('dialog').findByRole('button', {name: t('common.delete')}).click();
    expectCall(calls, 'DELETE', '/trip-plan/t1/expenses/e1');
    cy.findByText('Grab').should('not.exist');
    cy.findByText('Bún chả').should('be.visible');
  });

  it('shows the budget status on the trip page and links to the overview page', () => {
    mockApi({
      ...base,
      'GET /trip-plan/t1/expenses': {currency: 'VND', total: 100000, expenses: [taxi]},
      'GET /trip-plan/t1/expenses/summary': summary({status: 'over', total: 1200000, remaining: -200000, percentUsed: 100}),
    });
    visit('/assistant/trips/t1');

    cy.findByTestId('expense-budget').should('contain.text', '1.000.000 VND');
    cy.findByTestId('expense-remaining').should('contain.text', '200.000 VND');
    cy.findByRole('alert').should('contain.text', t('trips.expenses.summary.overWarning', {amount: '200.000 VND'}));
    // the charts are on the overview page, not here
    cy.findByTestId('compare-transport').should('not.exist');
    cy.findByRole('link', {name: t('trips.expenses.overviewLink')}).click();
    cy.location('pathname').should('eq', '/assistant/trips/t1/budget');
    cy.findByRole('heading', {name: t('trips.expenses.overview.title')}).should('be.visible');
  });

  it('the budget overview page compares the spending with the AI budget, charts it and exports the report', () => {
    const calls = mockApi({
      ...base,
      'GET /trip-plan/t1/expenses/summary': summary({status: 'over', total: 1200000, remaining: -200000, percentUsed: 100}),
      'GET /trip-plan/t1/expenses/export-pdf': reply(500, {message: 'x'}),
    });
    visit('/assistant/trips/t1/budget');

    cy.findByTestId('expense-total').should('contain.text', '1.200.000 VND');
    cy.findByTestId('expense-budget').should('contain.text', '1.000.000 VND');
    cy.findByRole('alert').should('contain.text', t('trips.expenses.summary.overWarning', {amount: '200.000 VND'}));
    cy.findByTestId('compare-transport').should('be.visible');
    cy.findByTestId('share-transport').should('be.visible');

    cy.findByRole('button', {name: t('trips.expenses.exportPdf')}).click();
    expectCall(calls, 'GET', '/trip-plan/t1/expenses/export-pdf');
    cy.findByText(t('trips.expenses.errors.exportFailed')).should('be.visible');

    cy.findByRole('button', {name: t('trips.expenses.overview.manage')}).click();
    cy.location('pathname').should('eq', '/assistant/trips/t1');
  });

  it('filters by category and by day', () => {
    const calls = mockApi({
      ...base,
      'GET /trip-plan/t1/expenses': {currency: 'VND', total: 100000, expenses: [taxi]},
      'GET /trip-plan/t1/expenses/summary': summary(),
    });
    visit('/assistant/trips/t1');
    cy.findByText('Taxi').should('be.visible');

    category(t('trips.expenses.filters.category'), t('trips.expenses.categories.transport'));
    cy.wrap(calls).should(list => expect(list.some(c => c.path === '/trip-plan/t1/expenses' && c.query.category === 'transport')).to.eq(true));

    category(t('trips.expenses.filters.day'), '2/3/2026');
    cy.wrap(calls).should(list =>
      expect(list.some(c => c.query.from === '2026-03-02' && c.query.to === '2026-03-02' && c.query.category === 'transport')).to.eq(true),
    );
    cy.findByRole('button', {name: t('trips.expenses.filters.clear')}).click();
    cy.findByRole('button', {name: t('trips.expenses.filters.clear')}).should('not.exist');
  });

  it('exports the report as a PDF and says so when it fails', () => {
    const calls = mockApi({
      ...base,
      'GET /trip-plan/t1/expenses': {currency: 'VND', total: 100000, expenses: [taxi]},
      'GET /trip-plan/t1/expenses/summary': summary(),
      'GET /trip-plan/t1/expenses/export-pdf': reply(500, {message: 'x'}),
    });
    visit('/assistant/trips/t1');

    cy.findByRole('button', {name: t('trips.expenses.exportPdf')}).click();
    expectCall(calls, 'GET', '/trip-plan/t1/expenses/export-pdf');
    cy.findByText(t('trips.expenses.errors.exportFailed')).should('be.visible');
  });
});
