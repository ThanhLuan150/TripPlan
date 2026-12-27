import {adminOverview, adminSource} from '@/__tests__/fixtures/landmarks';
import {openAdmin} from '../../support/admin';
import {expectCall, expectNoCall, t} from '../../support/helpers';

// AI-014: the admin page of landmark recognition: usage, limits and trusted sources.
const route = {
  'GET /admin/landmarks': adminOverview,
  'GET /admin/landmarks/sources': {sources: [adminSource]},
};

describe('admin: landmark recognition', () => {
  it('shows the usage of the period and saves a limit', () => {
    const calls = openAdmin('/admin/landmarks', {
      ...route,
      'PUT /admin/landmarks/settings': {message: 'ok', settings: adminOverview.settings},
    });

    cy.findByRole('heading', {level: 1, name: t('admin.landmarks.title')}).should('be.visible');
    expectCall(calls, 'GET', '/admin/landmarks').its('query').should('deep.include', {days: '14'});

    cy.get('#landmark-hourlyLimit').clear().type('5');
    cy.findByRole('button', {name: t('admin.settings.save')}).click();
    expectCall(calls, 'PUT', '/admin/landmarks/settings').its('body').should('deep.include', {hourlyLimit: 5});
  });

  it('revokes a source and deletes it only after confirming', () => {
    const calls = openAdmin('/admin/landmarks', {
      ...route,
      'PATCH /admin/landmarks/sources/s1': {source: {...adminSource, status: 'revoked'}},
      'DELETE /admin/landmarks/sources/s1': {message: 'ok'},
    });

    cy.findByRole('button', {name: t('admin.landmarks.sources.revoke')}).click();
    expectCall(calls, 'PATCH', '/admin/landmarks/sources/s1').its('body').should('deep.equal', {status: 'revoked'});

    cy.findByRole('button', {name: t('admin.landmarks.sources.deleteNamed', {name: adminSource.name})}).click();
    expectNoCall(calls, 'DELETE');
    cy.findByRole('button', {name: t('admin.landmarks.sources.confirmDelete')}).click();
    expectCall(calls, 'DELETE', '/admin/landmarks/sources/s1');
  });
});
