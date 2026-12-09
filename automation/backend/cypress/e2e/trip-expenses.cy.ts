import {del, external, get, post, put, saveTrip, signIn} from '../support/api';

const cat = (key: string, amount: number) => ({key, amount, note: ''});
const estimateAnswer = {
  categories: [cat('accommodation', 1000), cat('food', 500), cat('transport', 300), cat('activities', 200), cat('other', 100)],
  assumptions: ['Khách sạn 3 sao'],
};
const url = (tripId: string, rest = '') => `/trip-plan/${tripId}/expenses${rest}`;
const expense = (extra: Record<string, unknown> = {}) => ({name: 'Taxi', amount: 100, category: 'transport', date: '2026-03-02', ...extra});

describe('trip expense tracker', () => {
  it('adds, lists, edits and deletes expenses with their total', () => {
    signIn().then(({token}) => {
      saveTrip(token).then(({tripId}) => {
        get(url(tripId), token).its('body').should('include', {total: 0});

        post(url(tripId), token, expense({location: 'Hà Nội', note: 'airport'})).then(res => {
          expect(res.status).to.eq(201);
          expect(res.body.expense).to.include({name: 'Taxi', amount: 100, category: 'transport', date: '2026-03-02', location: 'Hà Nội'});
          const id = res.body.expense._id as string;

          post(url(tripId), token, expense({name: 'Pho', amount: 50, category: 'food', date: '2026-03-03'})).its('status').should('eq', 201);
          get(url(tripId), token).then(list => {
            expect(list.body.total).to.eq(150);
            // newest day first
            expect(list.body.expenses.map((e: any) => e.name)).to.deep.eq(['Pho', 'Taxi']);
          });

          put(url(tripId, `/${id}`), token, expense({name: 'Grab', amount: 120})).then(updated => {
            expect(updated.status).to.eq(200);
            expect(updated.body.expense).to.include({name: 'Grab', amount: 120});
          });
          get(url(tripId), token).its('body.total').should('eq', 170);

          del(url(tripId, `/${id}`), token).its('status').should('eq', 200);
          get(url(tripId), token).its('body.total').should('eq', 50);
        });
      });
    });
  });

  it('filters by day range and category', () => {
    signIn().then(({token}) => {
      saveTrip(token).then(({tripId}) => {
        post(url(tripId), token, expense());
        post(url(tripId), token, expense({name: 'Pho', amount: 50, category: 'food', date: '2026-03-03'}));
        post(url(tripId), token, expense({name: 'Hotel', amount: 500, category: 'accommodation', date: '2026-03-05'}));

        get(url(tripId), token, {category: 'food'}).its('body.total').should('eq', 50);
        get(url(tripId), token, {from: '2026-03-03', to: '2026-03-05'}).its('body.total').should('eq', 550);
        get(url(tripId), token, {from: '2026-03-05', category: 'accommodation'}).its('body.total').should('eq', 500);
        get(url(tripId), token, {category: 'gift'}).its('status').should('eq', 400);
        get(url(tripId), token, {from: '2026-03-05', to: '2026-03-01'}).its('status').should('eq', 400);
      });
    });
  });

  it('refuses invalid amounts, dates, categories and names', () => {
    signIn().then(({token}) => {
      saveTrip(token).then(({tripId}) => {
        for (const bad of [
          {amount: 0}, {amount: -5}, {amount: '100'}, {amount: 1e12}, {name: '  '}, {category: 'gift'}, {date: '2026-02-30'}, {date: 'tomorrow'}, {note: 'a'.repeat(501)},
        ]) {
          post(url(tripId), token, expense(bad)).its('status').should('eq', 400);
        }
        get(url(tripId), token).its('body.expenses').should('have.length', 0);
      });
    });
  });

  it('compares the spending with the AI budget, warns when over it, and never changes the estimate', () => {
    signIn().then(({token}) => {
      saveTrip(token).then(({tripId}) => {
        get(url(tripId, '/summary'), token).its('body').should('include', {status: 'none', budget: null});

        external({ai: {text: JSON.stringify(estimateAnswer)}});
        post(`/trip-plan/${tripId}/budget-estimate`, token, {}).its('status').should('eq', 200);

        post(url(tripId), token, expense({amount: 100}));
        get(url(tripId, '/summary'), token).then(res => {
          expect(res.body).to.include({total: 100, remaining: 1900, status: 'ok'});
          expect(res.body.budget).to.include({isEstimate: true, total: 2100});
          expect(res.body.comparison.find((c: any) => c.key === 'transport')).to.include({budget: 300, spent: 100, over: false});
        });

        // shopping is compared with the budget's "other"
        post(url(tripId), token, expense({name: 'Gifts', amount: 150, category: 'shopping'}));
        get(url(tripId, '/summary'), token).its('body.comparison').then(list => {
          expect(list.find((c: any) => c.key === 'other')).to.include({budget: 100, spent: 150, over: true});
        });

        post(url(tripId), token, expense({name: 'Resort', amount: 2000, category: 'accommodation'}));
        get(url(tripId, '/summary'), token).its('body').should('include', {total: 2250, status: 'over', remaining: -150});

        // the estimate itself is untouched by all of this
        get(`/trip-plan/${tripId}/budget-estimate`, token).its('body.estimate').should('include', {total: 2100, source: 'ai'});
      });
    });
  });

  it('exports the report as a PDF', () => {
    signIn().then(({token}) => {
      saveTrip(token).then(({tripId}) => {
        post(url(tripId), token, expense());
        get(url(tripId, '/export-pdf'), token, {lang: 'en'}).then(res => {
          expect(res.status).to.eq(200);
          expect(String(res.headers['content-type'])).to.contain('application/pdf');
        });
      });
    });
  });

  it("is private: nobody else can read, add, edit or delete another user's expenses", () => {
    signIn().then(({token}) => {
      saveTrip(token).then(({tripId}) => {
        post(url(tripId), token, expense()).then(created => {
          const id = created.body.expense._id as string;
          signIn().then(({token: stranger}) => {
            get(url(tripId), stranger).its('status').should('eq', 404);
            get(url(tripId, '/summary'), stranger).its('status').should('eq', 404);
            get(url(tripId, '/export-pdf'), stranger).its('status').should('eq', 404);
            post(url(tripId), stranger, expense()).its('status').should('eq', 404);
            put(url(tripId, `/${id}`), stranger, expense({name: 'hacked'})).its('status').should('eq', 404);
            del(url(tripId, `/${id}`), stranger).its('status').should('eq', 404);
          });
          get(url(tripId), token).its('body.expenses.0.name').should('eq', 'Taxi');
        });
      });
    });
  });

  it('needs a signed-in user', () => {
    signIn().then(({token}) => {
      saveTrip(token).then(({tripId}) => {
        get(url(tripId)).its('status').should('eq', 401);
        post(url(tripId), undefined, expense()).its('status').should('eq', 401);
      });
    });
  });
});
