import {del, get, post, put, saveTrip, signIn, signInAdmin} from '../support/api';

// TRIP-003: splitting the expenses of a group trip, over HTTP against the real backend: equal split, custom split,
// who paid / who owes / who owes whom, marking a debt as paid, the settlement history, and what an outsider
// and an admin (disputes) may do.
const MISSING = '64b0000000000000000000ff';

type Person = {user: {id: string; username: string}; token: string};

const expense = (extra: Record<string, unknown> = {}) => ({
  name: 'Dinner',
  amount: 90000,
  category: 'food',
  date: '2026-03-02',
  splitType: 'equal',
  ...extra,
});
const addExpense = (token: string | undefined, tripId: string, body: Record<string, unknown>) => post(`/trip-plan/${tripId}/split/expenses`, token, body);
const balances = (token: string | undefined, tripId: string) => get(`/trip-plan/${tripId}/split/balances`, token);
const history = (token: string | undefined, tripId: string) => get(`/trip-plan/${tripId}/split/settlements`, token);
const settle = (token: string | undefined, tripId: string, body: Record<string, unknown>) => post(`/trip-plan/${tripId}/split/settlements`, token, body);

// an owner with an "edit" member and a "view" member (both through an accepted invitation)
const group = (then: (owner: Person, editor: Person, viewer: Person, tripId: string) => void) => {
  signIn({fullname: 'Chủ Nhà'}).then(owner => {
    signIn({fullname: 'Lan Anh'}).then(editor => {
      signIn({fullname: 'Minh Khoa'}).then(viewer => {
        saveTrip(owner.token, 'Chuyến Đà Lạt').then(({tripId}) => {
          post(`/trip-plan/${tripId}/invitations`, owner.token, {identifier: editor.user.username, role: 'edit'}).then(res =>
            post(`/trip-plan/invitations/${res.body.invitation.id}/accept`, editor.token),
          );
          post(`/trip-plan/${tripId}/invitations`, owner.token, {identifier: viewer.user.username, role: 'view'}).then(res =>
            post(`/trip-plan/invitations/${res.body.invitation.id}/accept`, viewer.token),
          );
          then(owner, editor, viewer, tripId);
        });
      });
    });
  });
};
const row = (res: any, id: string) => (res.body.members as any[]).find(m => m.user.id === id);

describe('Group expense splitting: equal split', () => {
  it('splits among every member, the remainder going to the first people, and the shares add up', () => {
    group((owner, editor, viewer, tripId) => {
      addExpense(owner.token, tripId, expense({amount: 100000})).then(res => {
        expect(res.status).to.eq(201);
        expect(res.body.expense.paidBy.id).to.eq(owner.user.id);
        const amounts = (res.body.expense.shares as any[]).map(s => s.amount);
        expect(amounts).to.deep.eq([33334, 33333, 33333]);
        expect(amounts.reduce((a, b) => a + b, 0)).to.eq(100000);
      });
    });
  });

  it('records who really paid and who took part; balances show paid, owed and who owes whom', () => {
    group((owner, editor, viewer, tripId) => {
      addExpense(owner.token, tripId, expense({amount: 90000})); // owner paid, 30000 each
      addExpense(editor.token, tripId, expense({name: 'Taxi', amount: 30000, participants: [editor.user.id, viewer.user.id]})); // editor paid, 15000 each

      balances(viewer.token, tripId).then(res => {
        expect(res.status).to.eq(200);
        expect(row(res, owner.user.id)).to.include({paid: 90000, owed: 30000, net: 60000, status: 'owed'});
        expect(row(res, editor.user.id)).to.include({paid: 30000, owed: 45000, net: -15000, status: 'owes'});
        expect(row(res, viewer.user.id)).to.include({paid: 0, owed: 45000, net: -45000, status: 'owes'});
        expect((res.body.debts as any[]).map(d => [d.from.id, d.to.id, d.amount])).to.deep.eq([
          [viewer.user.id, owner.user.id, 45000],
          [editor.user.id, owner.user.id, 15000],
        ]);
        expect((res.body.mine as any[]).map(d => d.from.id)).to.deep.eq([viewer.user.id]);
      });
    });
  });
});

describe('Group expense splitting: custom split', () => {
  it('keeps each person\'s amount, and refuses shares that do not add up', () => {
    group((owner, editor, viewer, tripId) => {
      addExpense(editor.token, tripId, expense({splitType: 'custom', amount: 100000, participants: [{userId: owner.user.id, amount: 20000}, {userId: editor.user.id, amount: 80000}]})).then(res => {
        expect(res.status).to.eq(201);
        expect((res.body.expense.shares as any[]).map(s => [s.user.id, s.amount])).to.deep.eq([[owner.user.id, 20000], [editor.user.id, 80000]]);
      });
      addExpense(editor.token, tripId, expense({splitType: 'custom', participants: [{userId: owner.user.id, amount: 1}]})).then(res => {
        expect(res.status).to.eq(400);
        expect(res.body.code).to.eq('INVALID_SHARES');
      });
      addExpense(editor.token, tripId, expense({paidBy: MISSING})).its('body.code').should('eq', 'NOT_A_MEMBER');
      get(`/trip-plan/${tripId}/split/expenses`, owner.token).its('body.expenses').should('have.length', 1);
    });
  });

  it('only the author or the owner can change or delete an expense', () => {
    group((owner, editor, viewer, tripId) => {
      addExpense(editor.token, tripId, expense()).then(res => {
        const url = `/trip-plan/${tripId}/split/expenses/${res.body.expense._id}`;
        put(url, viewer.token, expense()).its('status').should('eq', 403);
        del(url, viewer.token).its('status').should('eq', 403);
        put(url, editor.token, expense({amount: 60000, participants: [owner.user.id, editor.user.id]})).then(updated => {
          expect(updated.status).to.eq(200);
          expect((updated.body.expense.shares as any[]).map(s => s.amount)).to.deep.eq([30000, 30000]);
        });
        get(url, viewer.token).its('body.expense.amount').should('eq', 60000);
        del(url, owner.token).its('status').should('eq', 200);
        get(url, viewer.token).its('status').should('eq', 404);
      });
    });
  });
});

describe('Group expense splitting: settling debts', () => {
  it('marks a debt as paid, the balance clears and the payment is in the history', () => {
    group((owner, editor, viewer, tripId) => {
      addExpense(owner.token, tripId, expense()); // editor and viewer each owe the owner 30000
      settle(editor.token, tripId, {from: editor.user.id, to: owner.user.id}).then(res => {
        expect(res.status).to.eq(201);
        expect(res.body.settlement).to.include({status: 'paid', amount: 30000});
      });
      balances(owner.token, tripId).then(res => {
        expect(row(res, editor.user.id)).to.include({net: 0, status: 'settled'});
        expect((res.body.debts as any[]).map(d => d.from.id)).to.deep.eq([viewer.user.id]);
        expect(res.body.allSettled).to.eq(false);
      });
      // the creditor confirms the rest of the group's debt, partly
      settle(owner.token, tripId, {from: viewer.user.id, to: owner.user.id, amount: 10000, note: 'cash'}).its('status').should('eq', 201);
      balances(owner.token, tripId).its('body.debts.0.amount').should('eq', 20000);
      settle(viewer.token, tripId, {from: viewer.user.id, to: owner.user.id}).its('status').should('eq', 201);
      balances(owner.token, tripId).then(res => {
        expect(res.body.allSettled).to.eq(true);
        expect(res.body.settledAmount).to.eq(60000);
      });
      history(viewer.token, tripId).its('body.items').should('have.length', 3);
    });
  });

  it('refuses a payment above the debt, between nobody and in the name of others', () => {
    group((owner, editor, viewer, tripId) => {
      addExpense(owner.token, tripId, expense());
      settle(editor.token, tripId, {from: editor.user.id, to: owner.user.id, amount: 30001}).its('body.code').should('eq', 'AMOUNT_TOO_HIGH');
      settle(owner.token, tripId, {from: owner.user.id, to: editor.user.id}).its('body.code').should('eq', 'NO_DEBT');
      settle(viewer.token, tripId, {from: editor.user.id, to: owner.user.id}).its('status').should('eq', 403);
      history(owner.token, tripId).its('body.items').should('have.length', 0);
    });
  });

  it('a disputed payment is undone: it stays in the history as voided and the debt comes back', () => {
    group((owner, editor, viewer, tripId) => {
      addExpense(owner.token, tripId, expense());
      settle(editor.token, tripId, {from: editor.user.id, to: owner.user.id}).then(res => {
        const url = `/trip-plan/${tripId}/split/settlements/${res.body.settlement.id}/void`;
        post(url, viewer.token).its('status').should('eq', 403);
        post(url, owner.token).its('body.settlement.status').should('eq', 'voided');
        post(url, owner.token).its('status').should('eq', 409);
      });
      balances(owner.token, tripId).its('body.debts').should('have.length', 2);
      history(owner.token, tripId).its('body.items.0.status').should('eq', 'voided');
    });
  });
});

describe('Group expense splitting: access', () => {
  it('needs sign-in; a person outside the group sees nothing and changes nothing; the personal tracker stays private', () => {
    group((owner, editor, viewer, tripId) => {
      signIn().then(stranger => {
        addExpense(owner.token, tripId, expense());
        balances(undefined, tripId).its('status').should('eq', 401);
        balances(stranger.token, tripId).its('status').should('eq', 404);
        addExpense(stranger.token, tripId, expense()).its('status').should('eq', 404);
        settle(stranger.token, tripId, {from: editor.user.id, to: owner.user.id}).its('status').should('eq', 404);
        get(`/trip-plan/${tripId}/split/expenses`, owner.token).its('body.expenses').should('have.length', 1);
        // a group expense is not in the owner's personal tracker
        get(`/trip-plan/${tripId}/expenses`, owner.token).its('body.expenses').should('have.length', 0);
        // a member cannot reach the owner's personal tracker either
        get(`/trip-plan/${tripId}/expenses`, editor.token).its('status').should('eq', 404);
      });
    });
  });
});

describe('Group expense splitting: admin', () => {
  it('an admin looks into a trip, removes a wrong expense and undoes a payment; a user cannot', () => {
    signInAdmin().then(admin => {
      group((owner, editor, viewer, tripId) => {
        addExpense(editor.token, tripId, expense()).then(created => {
          settle(viewer.token, tripId, {from: viewer.user.id, to: editor.user.id}).then(paid => {
            get(`/admin/trips/${tripId}/split`, owner.token).its('status').should('eq', 403);
            get(`/admin/trips/${tripId}/split`).its('status').should('eq', 401);
            get(`/admin/trips/${tripId}/split`, admin.token).then(res => {
              expect(res.status).to.eq(200);
              expect(res.body.expenses).to.have.length(1);
              expect(res.body.settlements).to.have.length(1);
            });
            post(`/admin/trips/${tripId}/split/settlements/${paid.body.settlement.id}/void`, owner.token).its('status').should('eq', 403);
            post(`/admin/trips/${tripId}/split/settlements/${paid.body.settlement.id}/void`, admin.token).its('body.settlement.status').should('eq', 'voided');
            del(`/admin/trips/${tripId}/split/expenses/${created.body.expense._id}`, owner.token).its('status').should('eq', 403);
            del(`/admin/trips/${tripId}/split/expenses/${created.body.expense._id}`, admin.token).its('status').should('eq', 200);
            del(`/admin/trips/${tripId}/split/expenses/${created.body.expense._id}`, admin.token).its('status').should('eq', 404);
            get(`/trip-plan/${tripId}/split/balances`, owner.token).its('body.count').should('eq', 0);
            get('/admin/split/stats', admin.token).its('body').should('include.keys', 'groupExpenses', 'settlements');
            get('/admin/split/stats', owner.token).its('status').should('eq', 403);
            get(`/admin/trips/${MISSING}/split`, admin.token).its('status').should('eq', 404);
          });
        });
      });
    });
  });
});
