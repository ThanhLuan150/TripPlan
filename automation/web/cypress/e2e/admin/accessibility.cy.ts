import {adminOverview, adminPlace, adminSource, categories} from '@/__tests__/fixtures/accessibility';
import {openAdmin} from '../../support/admin';
import {expectCall, t} from '../../support/helpers';

// AI-011: the admin page of the accessibility assistant. Counts, verified sources and public places only.
const route = {
  'GET /admin/accessibility': adminOverview,
  'GET /admin/accessibility/categories': {categories},
  'GET /admin/accessibility/sources': {sources: [adminSource]},
  'GET /admin/accessibility/destinations': {destinations: [adminPlace]},
};

describe('admin: accessibility', () => {
  it('shows the usage and the failures of the period', () => {
    const calls = openAdmin('/admin/accessibility', route);

    cy.findByRole('heading', {level: 1, name: t('admin.accessibility.title')}).should('be.visible');
    cy.contains(t('admin.travelAssistant.codes.OPEN_DATA_UNAVAILABLE')).should('exist');
    expectCall(calls, 'GET', '/admin/accessibility').its('query').should('deep.include', {days: '14'});
  });

  it('adds a verified source and revokes one', () => {
    const calls = openAdmin('/admin/accessibility', {
      ...route,
      'POST /admin/accessibility/sources': {source: adminSource},
      'PATCH /admin/accessibility/sources/s1': {source: {...adminSource, status: 'revoked'}},
    });

    cy.findByRole('form', {name: t('admin.accessibility.sources.add')}).within(() => {
      cy.findByLabelText(t('admin.accessibility.sources.name')).type('Tourism board');
      cy.findByRole('button', {name: t('admin.accessibility.sources.add')}).click();
    });
    expectCall(calls, 'POST', '/admin/accessibility/sources').its('body').should('deep.include', {name: 'Tourism board', validForDays: 180});

    cy.findByRole('button', {name: t('admin.accessibility.sources.revoke')}).click();
    expectCall(calls, 'PATCH', '/admin/accessibility/sources/s1').its('body').should('deep.equal', {status: 'revoked'});
  });
});
