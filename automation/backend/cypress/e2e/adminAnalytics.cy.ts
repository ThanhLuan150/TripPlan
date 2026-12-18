import {get, signIn, signInAdmin} from '../support/api';

// ADMIN-005: analytics of the admin dashboard, counted by the server for a date range.
const day = (offset = 0) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const total = (points: {value: number}[]) => points.reduce((sum, point) => sum + point.value, 0);

describe('admin: analytics', () => {
  it('is for administrators only', () => {
    signIn().then(user => {
      get('/admin/analytics').its('status').should('eq', 401);
      get('/admin/analytics', user.token).its('status').should('eq', 403);
    });
  });

  it('answers the last 30 days by default: summary, previous period, four series, moderation numbers', () => {
    signInAdmin().then(admin => {
      get('/admin/analytics', admin.token).then(res => {
        expect(res.status).to.eq(200);
        expect(res.body.range).to.deep.eq({from: day(-29), to: day(), days: 30, granularity: 'day'});
        expect(res.body.previousRange).to.deep.eq({from: day(-59), to: day(-30)});
        for (const key of ['users', 'trips', 'posts', 'reports']) {
          expect(res.body.series[key], key).to.have.length(30);
        }
        expect(Object.keys(res.body.reports.byStatus)).to.deep.eq(['pending', 'approved', 'rejected']);
        expect(res.body.summary.activeUsers.available).to.eq(true);
        expect(res.body.totals.users).to.be.at.least(1);
      });
    });
  });

  it('a new account shows up in the new users of today, and the numbers add up', () => {
    signInAdmin().then(admin => {
      get(`/admin/analytics?from=${day()}&to=${day()}`, admin.token).then(before => {
        signIn().then(() => {
          get(`/admin/analytics?from=${day()}&to=${day()}`, admin.token).then(after => {
            expect(after.body.summary.newUsers.value).to.be.greaterThan(before.body.summary.newUsers.value);
            expect(total(after.body.series.users)).to.eq(after.body.summary.newUsers.value);
            expect(after.body.totals.users).to.be.greaterThan(before.body.totals.users);
          });
        });
      });
    });
  });

  it('groups a long range by week or month, and has no active users for a past range', () => {
    signInAdmin().then(admin => {
      get(`/admin/analytics?from=${day(-89)}&to=${day()}`, admin.token).then(res => {
        expect(res.body.range).to.include({days: 90, granularity: 'week'});
        expect(res.body.series.trips).to.have.length(13);
      });
      get(`/admin/analytics?from=${day(-365)}&to=${day(-1)}`, admin.token).then(res => {
        expect(res.body.range).to.include({days: 365, granularity: 'month'});
        expect(res.body.summary.activeUsers).to.deep.eq({available: false, value: null});
      });
    });
  });

  it('groups by the chosen granularity', () => {
    signInAdmin().then(admin => {
      get(`/admin/analytics?from=${day(-29)}&to=${day()}&granularity=week`, admin.token).then(res => {
        expect(res.body.range.granularity).to.eq('week');
        expect(res.body.series.users).to.have.length(5);
      });
    });
  });

  it('rejects a range that makes no sense', () => {
    signInAdmin().then(admin => {
      for (const query of ['from=yesterday', 'from=2026-02-31', `from=${day(-1)}&to=${day(-5)}`, `to=${day(3)}`, `from=${day(-400)}&to=${day()}`, 'granularity=year', `from=${day(-199)}&to=${day()}&granularity=day`]) {
        get(`/admin/analytics?${query}`, admin.token).its('status').should('eq', 400);
      }
    });
  });
});
