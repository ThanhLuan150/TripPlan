import {del, external, get, post, put, saveTrip, signIn, signInAdmin} from '../support/api';

// TRIP-006: multi-currency and the currency converter, over HTTP against the real backend and the real database. Only the
// outside door is a stub: the rate provider (stubs/currencyProvider.js: USD 1 = 25.000 VND, JPY 1 = 166,6666667 VND).
// What is checked: no rate is hard-coded (everything follows the provider and its cache), the converter and its rounding,
// the rate saved with each expense (a later rate never changes the history), reports shown in another currency, the
// trip currency, provider failures and the admin tools.
const url = (tripId: string, rest = '') => `/trip-plan/${tripId}/expenses${rest}`;
const expense = (extra: Record<string, unknown> = {}) => ({name: 'Ramen', amount: 1000, category: 'food', date: '2026-03-02', ...extra});
const calls = () => get('/__test/external').then(r => r.body.currencyCalls as number);
const clearRates = () => signInAdmin().then(({token}) => del('/admin/currency/cache', token));

beforeEach(() => {
  external({reset: true});
  // the table of an earlier test must not answer this one
  clearRates();
});

describe('Currency: the rate and the converter', () => {
  it('needs sign-in, lists the supported currencies with their decimals and refuses bad codes', () => {
    get('/currency/currencies').its('status').should('eq', 401);
    signIn().then(({token}) => {
      get('/currency/currencies', token).then(res => {
        expect(res.status).to.eq(200);
        // the ledger currency: every amount is kept in it
        expect(res.body.base).to.eq('VND');
        const byCode = Object.fromEntries(res.body.currencies.map((c: any) => [c.code, c.decimals]));
        expect(byCode).to.include({VND: 0, JPY: 0, USD: 2, KWD: 3});
      });
      get('/currency/rate', token, {from: 'USD'}).its('status').should('eq', 400);
      get('/currency/rate', token, {from: 'usd!', to: 'VND'}).its('status').should('eq', 400);
      get('/currency/rate', token, {from: 'USD', to: 'ZZZ'}).its('status').should('eq', 400);
    });
  });

  it('gives the rate of the provider with when it was computed and who gave it, and the same table serves every pair', () => {
    external({currency: {updatedAt: '2026-12-17T00:00:01.000Z'}});
    signIn().then(({token}) => {
      get('/currency/rate', token, {from: 'USD', to: 'VND'}).then(res => {
        expect(res.status).to.eq(200);
        expect(res.body.rate).to.include({from: 'USD', to: 'VND', rate: 25000, stale: false});
        expect(res.body.rate.updatedAt).to.eq('2026-12-17T00:00:01.000Z');
        expect(res.body.rate.provider.name).to.eq('ExchangeRate-API');
      });
      // a cross rate comes from the same table, rounded to 10 significant digits
      get('/currency/rate', token, {from: 'JPY', to: 'VND'}).its('body.rate.rate').should('eq', 166.6666667);
      get('/currency/rate', token, {from: 'VND', to: 'USD'}).its('body.rate.rate').should('eq', 0.00004);
      get('/currency/rate', token, {from: 'USD', to: 'USD'}).its('body.rate').should('include', {rate: 1});
      // one provider call served all of them
      calls().should('eq', 1);
    });
  });

  it('follows the provider: there is no hard-coded rate', () => {
    external({currency: {rates: {VND: 26000}}});
    signIn().then(({token}) => {
      get('/currency/rate', token, {from: 'USD', to: 'VND'}).its('body.rate.rate').should('eq', 26000);
    });
  });

  it('converts and rounds to the smallest unit of the target currency (half away from zero)', () => {
    signIn().then(({token}) => {
      const convert = (qs: Record<string, unknown>) => get('/currency/convert', token, qs);
      convert({from: 'USD', to: 'VND', amount: 2.5}).its('body.conversion').should('include', {amount: 2.5, result: 62500});
      // 1000 JPY = 166.666,6667 VND -> whole VND
      convert({from: 'JPY', to: 'VND', amount: 1000}).its('body.conversion.result').should('eq', 166667);
      // 100 VND = 0,004 USD -> 0,00
      convert({from: 'VND', to: 'USD', amount: 100}).its('body.conversion.result').should('eq', 0);
      // 0,01 USD = 250 VND exactly; 1,005 USD is stored as 1,01 (no binary noise)
      convert({from: 'USD', to: 'VND', amount: 0.01}).its('body.conversion.result').should('eq', 250);
      convert({from: 'USD', to: 'JPY', amount: 1.005}).its('body.conversion.amount').should('eq', 1.01);
      // three decimals
      convert({from: 'USD', to: 'KWD', amount: 10}).its('body.conversion.result').should('eq', 3);
      convert({from: 'USD', to: 'EUR', amount: 33.33}).its('body.conversion.result').should('eq', 30);
      convert({from: 'USD', to: 'VND', amount: -1}).its('status').should('eq', 400);
      convert({from: 'USD', to: 'VND', amount: 'abc'}).its('status').should('eq', 400);
      convert({from: 'USD', to: 'VND', amount: 1e15}).its('status').should('eq', 400);
    });
  });

  it('keeps answering from the cache: one provider call for many requests', () => {
    signIn().then(({token}) => {
      for (let i = 0; i < 4; i += 1) {
        get('/currency/rate', token, {from: 'USD', to: 'VND'}).its('status').should('eq', 200);
      }
      calls().should('eq', 1);
    });
  });

  it('tells apart the provider being busy, down or refusing, instead of inventing a rate', () => {
    signIn().then(({token}) => {
      const failure = (error: string, status: number) => {
        external({currency: {error}});
        clearRates();
        get('/currency/rate', token, {from: 'USD', to: 'VND'}).then(res => {
          expect(res.status).to.eq(status);
          expect(res.body.code).to.eq(error);
        });
      };
      failure('CURRENCY_RATE_LIMITED', 503);
      failure('CURRENCY_UNAVAILABLE', 503);
      failure('CURRENCY_PROVIDER_ERROR', 502);
    });
  });
});

describe('Currency: expenses keep the rate of the day they were recorded', () => {
  it('stores what was paid, the rate and the worth in VND, and a later rate never changes it', () => {
    signIn().then(({token}) => {
      saveTrip(token).then(({tripId}) => {
        post(url(tripId), token, expense({name: 'Dinner', amount: 10, currency: 'USD'})).then(res => {
          expect(res.status).to.eq(201);
          expect(res.body.expense).to.include({currency: 'USD', originalAmount: 10, exchangeRate: 25000, amount: 250000});
          expect(res.body.expense.rateAt).to.be.a('string');
          expect(res.body.expense.rateSource).to.eq('ExchangeRate-API');
        });
        post(url(tripId), token, expense({name: 'Pho', amount: 50000})).its('body.expense').should('include', {currency: 'VND', originalAmount: 50000, exchangeRate: 1, amount: 50000});

        // the dollar becomes dearer: new expenses use the new rate, the old one keeps its own
        external({currency: {rates: {VND: 26000}}});
        clearRates();
        post(url(tripId), token, expense({name: 'Lunch', amount: 10, currency: 'USD'})).its('body.expense').should('include', {exchangeRate: 26000, amount: 260000});
        get(url(tripId), token).then(list => {
          const byName = Object.fromEntries(list.body.expenses.map((e: any) => [e.name, e]));
          expect(byName.Dinner).to.include({exchangeRate: 25000, amount: 250000, originalAmount: 10});
          expect(byName.Lunch).to.include({exchangeRate: 26000, amount: 260000});
          expect(list.body.total).to.eq(250000 + 50000 + 260000);
        });
        get(url(tripId, '/summary'), token).its('body.total').should('eq', 560000);
      });
    });
  });

  it('rounds the worth in VND and refuses an amount below the smallest unit of its currency', () => {
    signIn().then(({token}) => {
      saveTrip(token).then(({tripId}) => {
        // 1000 JPY x 166,6666667 = 166.666,6667 -> 166.667 VND
        post(url(tripId), token, expense({amount: 1000, currency: 'JPY'})).its('body.expense').should('include', {amount: 166667, originalAmount: 1000});
        post(url(tripId), token, expense({amount: 0.01, currency: 'USD'})).its('body.expense.amount').should('eq', 250);
        post(url(tripId), token, expense({amount: 19.99, currency: 'USD'})).its('body.expense').should('include', {originalAmount: 19.99, amount: 499750});
        post(url(tripId), token, expense({amount: 0.001, currency: 'USD'})).its('status').should('eq', 400);
        // a currency without decimals keeps whole units (as VND always did): 1,5 JPY is 2 JPY
        post(url(tripId), token, expense({amount: 1.5, currency: 'JPY'})).its('body.expense.originalAmount').should('eq', 2);
        post(url(tripId), token, expense({amount: 10, currency: 'XXX'})).its('status').should('eq', 400);
      });
    });
  });

  it('editing keeps the saved rate unless the amount or the currency changes', () => {
    signIn().then(({token}) => {
      saveTrip(token).then(({tripId}) => {
        post(url(tripId), token, expense({amount: 10, currency: 'USD'})).then(created => {
          const id = created.body.expense._id as string;
          external({currency: {rates: {VND: 30000}}});
          clearRates();
          // only the name changes: same amount, same currency, same rate
          put(url(tripId, `/${id}`), token, expense({name: 'Renamed', amount: 10, currency: 'USD'})).its('body.expense').should('include', {name: 'Renamed', exchangeRate: 25000, amount: 250000});
          // no currency sent: the expense keeps its own
          put(url(tripId, `/${id}`), token, expense({amount: 10})).its('body.expense').should('include', {currency: 'USD', exchangeRate: 25000});
          // another amount is a new payment: today's rate
          put(url(tripId, `/${id}`), token, expense({amount: 20, currency: 'USD'})).its('body.expense').should('include', {exchangeRate: 30000, amount: 600000});
          // into VND: the rate is 1
          put(url(tripId, `/${id}`), token, expense({amount: 70000, currency: 'VND'})).its('body.expense').should('include', {currency: 'VND', exchangeRate: 1, amount: 70000});
        });
      });
    });
  });

  it('does not create an expense when the provider cannot give a rate, and VND never needs one', () => {
    external({currency: {error: 'CURRENCY_UNAVAILABLE'}});
    signIn().then(({token}) => {
      saveTrip(token).then(({tripId}) => {
        post(url(tripId), token, expense({amount: 10, currency: 'USD'})).its('status').should('eq', 503);
        post(url(tripId), token, expense({amount: 10000})).its('status').should('eq', 201);
        get(url(tripId), token).its('body.expenses').should('have.length', 1);
      });
    });
  });
});

describe('Currency: reports shown in another currency', () => {
  it('converts every line on its own so a column adds up, and never touches what is stored', () => {
    signIn().then(({token}) => {
      saveTrip(token).then(({tripId}) => {
        post(url(tripId), token, expense({name: 'Dinner', amount: 10, currency: 'USD'}));
        post(url(tripId), token, expense({name: 'Pho', amount: 50000}));
        get(url(tripId), token, {currency: 'USD'}).then(res => {
          expect(res.body.total).to.eq(300000);
          expect(res.body.display).to.include({currency: 'USD', total: 12});
          expect(res.body.display.rate).to.include({from: 'VND', to: 'USD', rate: 0.00004});
          const byName = Object.fromEntries(res.body.expenses.map((e: any) => [e.name, e]));
          // an expense already in that currency shows exactly what was paid; VND is converted
          expect(byName.Dinner.displayAmount).to.eq(10);
          expect(byName.Pho.displayAmount).to.eq(2);
          expect(byName.Pho.amount).to.eq(50000);
        });
        get(url(tripId, '/summary'), token, {currency: 'USD'}).its('body.display').should('include', {currency: 'USD', total: 12});
        get(url(tripId, '/summary'), token, {currency: 'ZZZ'}).its('status').should('eq', 400);
        // without a currency the report is what it always was
        get(url(tripId, '/summary'), token).its('body').should('not.have.property', 'display');
      });
    });
  });

  it('shows the AI budget in another currency next to the VND estimate', () => {
    external({ai: {text: JSON.stringify({categories: [{key: 'accommodation', amount: 2500000, note: ''}, {key: 'food', amount: 500000, note: ''}, {key: 'transport', amount: 250000, note: ''}, {key: 'activities', amount: 250000, note: ''}, {key: 'other', amount: 0, note: ''}], assumptions: ['a']})}});
    signIn().then(({token}) => {
      saveTrip(token).then(({tripId}) => {
        post(`/trip-plan/${tripId}/budget-estimate`, token, {travelers: 2, spendingLevel: 'moderate'}).its('status').should('eq', 200);
        get(`/trip-plan/${tripId}/budget-estimate`, token, {currency: 'USD'}).then(res => {
          expect(res.body.estimate.total).to.eq(3500000);
          expect(res.body.estimate.display).to.include({currency: 'USD', total: 140});
          expect(res.body.estimate.display.categories.find((c: any) => c.key === 'accommodation').amount).to.eq(100);
        });
        get(`/trip-plan/${tripId}/budget-estimate`, token, {currency: 'ZZZ'}).its('status').should('eq', 400);
      });
    });
  });
});

describe('Currency: the trip currency', () => {
  it('is VND until the owner chooses another; everybody who opens the trip reads it, only the owner changes it', () => {
    signIn().then(({token}) => {
      saveTrip(token).then(({tripId}) => {
        get(`/trip-plan/${tripId}/currency`, token).its('body').should('include', {currency: 'VND', ledgerCurrency: 'VND'});
        put(`/trip-plan/${tripId}/currency`, token, {currency: 'JPY'}).its('body').should('include', {currency: 'JPY', decimals: 0});
        get(`/trip-plan/${tripId}/currency`, token).its('body.currency').should('eq', 'JPY');
        get(url(tripId), token).its('body.tripCurrency').should('eq', 'JPY');
        put(`/trip-plan/${tripId}/currency`, token, {currency: 'ZZZ'}).its('status').should('eq', 400);
        put(`/trip-plan/${tripId}/currency`, undefined, {currency: 'USD'}).its('status').should('eq', 401);
        signIn().then(stranger => {
          get(`/trip-plan/${tripId}/currency`, stranger.token).its('status').should('eq', 404);
          put(`/trip-plan/${tripId}/currency`, stranger.token, {currency: 'USD'}).its('status').should('be.oneOf', [403, 404]);
        });
      });
    });
  });
});

describe('Currency: the admin', () => {
  it('sees the provider and the cache, never a key, and clears the cache; a user cannot', () => {
    signInAdmin().then(admin => {
      signIn().then(user => {
        get('/currency/rate', user.token, {from: 'USD', to: 'VND'}).its('status').should('eq', 200);
        get('/admin/ai', admin.token).then(res => {
          const currency = res.body.features.currency;
          expect(currency.provider.name).to.eq('ExchangeRate-API');
          expect(currency.cached).to.eq(1);
          expect(currency.currencies).to.be.greaterThan(30);
          expect(currency).to.have.property('keyConfigured');
          expect(JSON.stringify(currency)).not.to.contain('apiKey');
        });
        del('/admin/currency/cache', user.token).its('status').should('eq', 403);
        del('/admin/currency/cache', admin.token).its('body.removed').should('eq', 1);
        get('/admin/ai', admin.token).its('body.features.currency.cached').should('eq', 0);
        // the cache was cleared, not the history: the next request asks the provider again
        get('/currency/rate', user.token, {from: 'USD', to: 'VND'}).its('status').should('eq', 200);
        calls().should('eq', 2);
      });
    });
  });
});
