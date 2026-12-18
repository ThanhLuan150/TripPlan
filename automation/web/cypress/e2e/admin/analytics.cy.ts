import {analyticsFor} from '@/__tests__/fixtures/admin/data';
import {openAdmin} from '../../support/admin';
import {callsTo, expectCall, reply, stubDownloads, t} from '../../support/helpers';

const DAY = 86_400_000;
const day = (offset = 0) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
const number = new Intl.NumberFormat('vi');
const bars = () => cy.get('.rounded-t-\\[4px\\]');

describe('admin: analytics', () => {
  it('is in the menu and shows the last 30 days: cards, four charts and the moderation numbers', () => {
    openAdmin('/admin/dashboard');
    cy.findByRole('navigation', {name: t('admin.nav.label')}).findByRole('link', {name: t('admin.nav.analytics')}).click();

    cy.findByRole('heading', {name: t('admin.analytics.title')}).should('be.visible');
    cy.findByLabelText(t('admin.analytics.preset')).should('have.attr', 'data-value', '30d');
    cy.findByText(number.format(1284)).should('be.visible');
    bars().should('have.length', 4 * 30);
    cy.findByRole('list', {name: t('admin.analytics.moderation.byStatus')}).findAllByRole('listitem').should('have.length', 3);
  });

  it('asks the API for the chosen period and charts it per week', () => {
    const calls = openAdmin('/admin/analytics');
    bars().should('have.length', 4 * 30);

    cy.findByLabelText(t('admin.analytics.preset')).pick('90d');

    bars().should('have.length', 4 * 13);
    cy.wrap(calls).should(list => {
      const queries = callsTo(list, 'GET', '/admin/analytics').map(call => call.query);
      expect(queries[0]).to.deep.eq({from: day(-29), to: day()});
      expect(queries.at(-1)).to.deep.eq({from: day(-89), to: day()});
    });
  });

  it('groups by the chosen day, week or month', () => {
    const calls = openAdmin('/admin/analytics');
    bars().should('have.length', 4 * 30);

    cy.findByLabelText(t('admin.analytics.grouping')).pick('week');

    bars().should('have.length', 4 * 5);
    cy.wrap(calls).should(list => expect(callsTo(list, 'GET', '/admin/analytics').at(-1)!.query.granularity).to.eq('week'));
  });

  it('filters by a custom range, and has no active users for a past one', () => {
    const calls = openAdmin('/admin/analytics');
    cy.findByText(t('admin.analytics.stats.activeUsers')).should('be.visible');

    cy.findByLabelText(t('admin.analytics.to')).type(day(-10));
    cy.findByLabelText(t('admin.analytics.from')).type(day(-19));

    bars().should('have.length', 4 * 10);
    cy.findByLabelText(t('admin.analytics.preset')).should('have.attr', 'data-value', 'custom');
    cy.findByText(t('admin.analytics.activeUnavailable')).should('be.visible');
    cy.wrap(calls).should(list => expect(callsTo(list, 'GET', '/admin/analytics').at(-1)!.query).to.deep.eq({from: day(-19), to: day(-10)}));
  });

  it('refuses a range that is too long without calling the API', () => {
    const calls = openAdmin('/admin/analytics');
    bars().should('have.length', 4 * 30);

    cy.findByLabelText(t('admin.analytics.from')).type(day(-500));

    cy.findByRole('alert').should('contain.text', t('admin.analytics.invalidRange', {max: 366}));
    cy.wrap(calls).should(list => expect(callsTo(list, 'GET', '/admin/analytics')).to.have.length(1));
  });

  it('shows an empty state when nothing happened', () => {
    const empty = analyticsFor({from: day(-29), to: day()});
    for (const key of ['users', 'trips', 'posts', 'reports'] as const) {
      empty.series[key] = empty.series[key].map(point => ({...point, value: 0}));
    }
    openAdmin('/admin/analytics', {'GET /admin/analytics': empty});

    cy.findByText(t('admin.analytics.emptyTitle')).should('be.visible');
    bars().should('have.length', 0);
  });

  it('shows an error with a retry when the API fails', () => {
    openAdmin('/admin/analytics', {'GET /admin/analytics': reply(500, {message: 'down'})});

    cy.findByText(t('admin.analytics.loadFailed')).should('be.visible');
    cy.findByRole('button', {name: t('admin.common.refresh')}).should('be.visible');
  });

  it('exports the analytics of the range on screen as a PDF file', () => {
    const calls = openAdmin('/admin/analytics', {'POST /admin/export/pdf': {}});
    cy.findByLabelText(t('admin.analytics.preset')).pick('7d');
    bars().should('have.length', 4 * 7);
    const downloads = stubDownloads();

    cy.findByRole('button', {name: t('admin.common.export')}).click();

    cy.wrap(downloads).should(names => expect(names[0]).to.match(/\.pdf$/));
    expectCall(calls, 'POST', '/admin/export/pdf').its('body').should('include', {title: t('admin.export.analytics.title')});
    expectCall(calls, 'POST', '/admin/export/pdf').its('body.rows').should('have.length.greaterThan', 28);
  });
});
