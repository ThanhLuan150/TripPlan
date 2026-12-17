import {tripDetail, trips} from '../../support/fixtures';
import {expectCall, expectNoCall, mockApi, reply, signIn, t, visit} from '../../support/helpers';

// TRIP-006: multi-currency in the browser (the backend is mocked): the currency of an expense and what it is worth today,
// what was paid first with the rate of the day it was recorded, the whole page shown in another currency with the rate and
// its time, the converter, the AI budget in another currency, and a rate that cannot be had.
const provider = {name: 'ExchangeRate-API', url: 'https://www.exchangerate-api.com/'};
const rate = (from: string, to: string, value: number, extra = {}) => ({
  from, to, rate: value, inverseRate: 1 / value, updatedAt: '2026-12-17T00:00:01.000Z', fetchedAt: '2026-12-17T01:00:00.000Z', stale: false, provider, ...extra,
});
const currencies = {base: 'VND', currencies: [{code: 'VND', decimals: 0}, {code: 'USD', decimals: 2}, {code: 'JPY', decimals: 0}]};
const pho = {
  _id: 'e1', tripId: 't1', name: 'Phở', amount: 50000, category: 'food', date: '2026-03-02', location: '', note: '',
  currency: 'VND', originalAmount: 50000, exchangeRate: 1, rateAt: null, rateSource: '',
  createdAt: '2026-03-02T09:00:00.000Z', updatedAt: '2026-03-02T09:00:00.000Z',
};
const dinner = {
  ...pho, _id: 'e2', name: 'Dinner', amount: 1000000, currency: 'USD', originalAmount: 38.46, exchangeRate: 26000,
  rateAt: '2026-03-02T00:00:00.000Z', rateSource: 'ExchangeRate-API',
};
const summary = (extra = {}) => ({
  currency: 'VND', count: 2, total: 1050000, budget: null, remaining: null, percentUsed: null, status: 'none',
  comparison: [], byCategory: [{key: 'food', spent: 1050000}], byDay: [{date: '2026-03-02', total: 1050000}], ...extra,
});
const base = {
  'GET /trip-plan/get-trip/t1': {tripDatas: tripDetail},
  'GET /trip-plan/get-trip': {dataTrip: trips},
  'GET /currency/currencies': currencies,
  'GET /trip-plan/t1/budget-estimate': {estimate: null},
};
const choose = (label: string, option: RegExp) => {
  cy.findByRole('button', {name: label}).click();
  cy.findByRole('listbox', {name: label}).findByRole('button', {name: option}).click();
};

describe('currency on the trip page', () => {
  beforeEach(() => {
    signIn();
    cy.window().then(win => win.localStorage.removeItem('displayCurrency:t1'));
  });

  it('shows what was paid, what it is worth in VND and the rate of the day it was recorded', () => {
    mockApi({
      ...base,
      'GET /trip-plan/t1/expenses': {currency: 'VND', tripCurrency: 'VND', total: 1050000, expenses: [pho, dinner]},
      'GET /trip-plan/t1/expenses/summary': summary(),
    });
    visit('/assistant/trips/t1');

    cy.findByTestId('expense-amount-e2').should('contain.text', '38,46 USD').and('contain.text', '≈ 1.000.000 VND').and('contain.text', '1 USD = 26.000 VND');
    cy.findByTestId('expense-amount-e1').should('contain.text', '50.000 VND').and('not.contain.text', '≈');
  });

  it('adds an expense in another currency: previews its worth, sends the amount as paid, never a rate', () => {
    const calls = mockApi({
      ...base,
      'GET /trip-plan/t1/expenses': {currency: 'VND', tripCurrency: 'VND', total: 0, expenses: []},
      'GET /trip-plan/t1/expenses/summary': summary({count: 0, total: 0, byCategory: [], byDay: []}),
      'GET /currency/rate': {rate: rate('USD', 'VND', 26000)},
      'POST /trip-plan/t1/expenses': (call: {body: Record<string, unknown>}) => ({expense: {...dinner, ...call.body}}),
    });
    visit('/assistant/trips/t1');

    cy.findByRole('button', {name: t('trips.expenses.add')}).click();
    cy.findByLabelText(t('trips.expenses.form.name')).type('Dinner');
    choose(t('trips.expenses.form.currency'), /^USD ·/);
    cy.findByLabelText(t('trips.expenses.form.amount')).type('38,46');
    cy.findByText(t('trips.expenses.form.worth', {amount: '999.960 VND'})).should('be.visible');
    cy.findByText(t('trips.expenses.form.rateFixed')).should('be.visible');
    cy.findByTestId('rate-line').should('contain.text', '1 USD = 26.000 VND');

    cy.findByRole('button', {name: t('trips.expenses.form.save')}).click();
    expectCall(calls, 'POST', '/trip-plan/t1/expenses').its('body').should('deep.include', {name: 'Dinner', amount: 38.46, currency: 'USD'});
    expectCall(calls, 'POST', '/trip-plan/t1/expenses').its('body').should('not.have.property', 'exchangeRate');
  });

  it('refuses an amount smaller than the smallest unit of the currency and sends nothing', () => {
    const calls = mockApi({
      ...base,
      'GET /trip-plan/t1/expenses': {currency: 'VND', tripCurrency: 'VND', total: 0, expenses: []},
      'GET /trip-plan/t1/expenses/summary': summary({count: 0, total: 0, byCategory: [], byDay: []}),
      'GET /currency/rate': {rate: rate('USD', 'VND', 26000)},
    });
    visit('/assistant/trips/t1');

    cy.findByRole('button', {name: t('trips.expenses.add')}).click();
    cy.findByLabelText(t('trips.expenses.form.name')).type('Gum');
    choose(t('trips.expenses.form.currency'), /^USD ·/);
    cy.findByLabelText(t('trips.expenses.form.amount')).type('0,0001');
    cy.findByRole('button', {name: t('trips.expenses.form.save')}).click();

    cy.findByText(t('trips.expenses.errors.amountInvalidDecimal')).should('be.visible');
    cy.then(() => expectNoCall(calls, 'POST'));
  });

  it('shows the whole page in another currency with the rate and when it was computed, and asks the server for it', () => {
    const calls = mockApi({
      ...base,
      'GET /trip-plan/t1/expenses': (call: {query: Record<string, string>}) =>
        call.query.currency === 'USD'
          ? {
              currency: 'VND', tripCurrency: 'VND', total: 1050000,
              expenses: [{...pho, displayAmount: 1.92}, {...dinner, displayAmount: 38.46}],
              display: {currency: 'USD', decimals: 2, rate: rate('VND', 'USD', 0.0000385), total: 40.38},
            }
          : {currency: 'VND', tripCurrency: 'VND', total: 1050000, expenses: [pho, dinner]},
      'GET /trip-plan/t1/expenses/summary': (call: {query: Record<string, string>}) =>
        summary(call.query.currency === 'USD' ? {display: {currency: 'USD', decimals: 2, rate: rate('VND', 'USD', 0.0000385), total: 40.38, budget: null, remaining: null, byCategory: [{key: 'food', spent: 40.38}], byDay: [{date: '2026-03-02', total: 40.38}], comparison: []}} : {}),
    });
    visit('/assistant/trips/t1');
    cy.findByTestId('expense-amount-e1').should('contain.text', '50.000 VND');

    choose(t('currency.display.label'), /^USD ·/);

    cy.then(() => expectCall(calls, 'GET', '/trip-plan/t1/expenses/summary', 1));
    cy.findByTestId('expense-amount-e1').should('contain.text', '1,92 USD').and('contain.text', '50.000 VND');
    cy.findByTestId('expense-amount-e2').should('contain.text', '38,46 USD');
    cy.findByTestId('expense-total').should('contain.text', '40,38 USD');
    cy.findAllByTestId('rate-line').first().should('contain.text', '1 VND = 0,0000385 USD');
    cy.findAllByTestId('rate-updated').first().should('be.visible');
    cy.then(() => expect(calls.filter(c => c.path === '/trip-plan/t1/expenses' && c.query.currency === 'USD').length).to.be.greaterThan(0));

    // the choice is kept for the trip
    cy.reload();
    cy.findByRole('button', {name: t('currency.display.label')}).should('contain.text', 'USD');
  });

  it('converts an amount between two currencies, rounded to the smallest unit, and swaps them', () => {
    mockApi({
      ...base,
      'GET /trip-plan/t1/expenses': {currency: 'VND', tripCurrency: 'VND', total: 0, expenses: []},
      'GET /trip-plan/t1/expenses/summary': summary({count: 0, total: 0, byCategory: [], byDay: []}),
      'GET /currency/rate': (call: {query: Record<string, string>}) =>
        call.query.from === 'USD' ? {rate: rate('USD', 'VND', 26000)} : {rate: rate('VND', 'USD', 0.0000385)},
    });
    visit('/assistant/trips/t1');

    cy.findByRole('button', {name: t('currency.converter.title')}).click();
    cy.findByTestId('currency-converter').within(() => {
      cy.findByTestId('convert-result').should('contain.text', '26.000 VND');
      cy.findByLabelText(t('currency.converter.amount')).clear().type('2,5');
      cy.findByTestId('convert-result').should('contain.text', '65.000 VND');
      cy.findByRole('button', {name: t('currency.converter.swap')}).click();
      cy.findByTestId('convert-result').should('contain.text', '0,00 USD');
      cy.findByLabelText(t('currency.converter.amount')).clear().type('abc');
      cy.findByText(t('currency.converter.invalidAmount')).should('be.visible');
    });
  });

  it('says why a rate is missing and tries again on request', () => {
    let failing = true;
    mockApi({
      ...base,
      'GET /trip-plan/t1/expenses': {currency: 'VND', tripCurrency: 'VND', total: 0, expenses: []},
      'GET /trip-plan/t1/expenses/summary': summary({count: 0, total: 0, byCategory: [], byDay: []}),
      'GET /currency/rate': () => (failing ? reply(503, {code: 'CURRENCY_RATE_LIMITED'}) : {rate: rate('USD', 'VND', 26000)}),
    });
    visit('/assistant/trips/t1');

    cy.findByRole('button', {name: t('currency.converter.title')}).click();
    cy.findByText(t('currency.errors.busy')).should('be.visible');
    cy.then(() => {
      failing = false;
    });
    cy.findByTestId('currency-converter').findByRole('button', {name: t('currency.retry')}).click();
    cy.findByTestId('convert-result').should('contain.text', '26.000 VND');
  });

  it('shows the AI budget in another currency under the VND estimate', () => {
    const cat = (key: string, amount: number) => ({key, amount, note: ''});
    const estimate = (shown: boolean) => ({
      id: 'b1', isEstimate: true, currency: 'VND', travelers: 2, spendingLevel: 'moderate',
      categories: [cat('accommodation', 1000000), cat('food', 500000), cat('transport', 300000), cat('activities', 200000), cat('other', 100000)],
      total: 2100000, assumptions: ['a'], source: 'ai', updatedAt: '2026-03-01T00:00:00.000Z',
      ...(shown && {display: {currency: 'USD', decimals: 2, rate: rate('VND', 'USD', 0.0000385), total: 80.85, categories: [{key: 'accommodation', amount: 38.5}, {key: 'food', amount: 19.25}, {key: 'transport', amount: 11.55}, {key: 'activities', amount: 7.7}, {key: 'other', amount: 3.85}]}}),
    });
    const calls = mockApi({
      ...base,
      'GET /trip-plan/t1/expenses': {currency: 'VND', tripCurrency: 'VND', total: 0, expenses: []},
      'GET /trip-plan/t1/expenses/summary': summary({count: 0, total: 0, byCategory: [], byDay: []}),
      'GET /trip-plan/t1/budget-estimate': (call: {query: Record<string, string>}) => ({estimate: estimate(call.query.currency === 'USD')}),
    });
    visit('/assistant/trips/t1');
    cy.findByTestId('budget-total').should('contain.text', '2.100.000 VND');

    cy.findAllByRole('button', {name: t('currency.display.label')}).first().click();
    cy.findAllByRole('listbox', {name: t('currency.display.label')}).first().findByRole('button', {name: /^USD ·/}).click();

    cy.findByTestId('budget-shown-total').should('contain.text', '80,85 USD');
    cy.findByTestId('budget-shown').should('contain.text', '1 VND = 0,0000385 USD');
    cy.then(() => expectCall(calls, 'GET', '/trip-plan/t1/budget-estimate', 2));
    // the VND estimate is still there
    cy.findByTestId('budget-total').should('contain.text', '2.100.000 VND');
  });
});
