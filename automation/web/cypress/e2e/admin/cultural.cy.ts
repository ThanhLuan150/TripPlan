import {adminContent, adminOverview, adminSource, options} from '@/__tests__/fixtures/cultural';
import {openAdmin} from '../../support/admin';
import {expectCall, t} from '../../support/helpers';

// AI-012: the admin page of the cultural guide: usage, approved sources and what the AI wrote.
const route = {
  'GET /admin/cultural': adminOverview,
  'GET /admin/cultural/sources': {sources: [adminSource]},
  'GET /admin/cultural/content': adminContent,
  'GET /cultural-intelligence/options': options,
};

describe('admin: cultural guide', () => {
  it('shows the usage of the period', () => {
    const calls = openAdmin('/admin/cultural', route);

    cy.findByRole('heading', {level: 1, name: t('admin.cultural.title')}).should('be.visible');
    expectCall(calls, 'GET', '/admin/cultural').its('query').should('deep.include', {days: '14'});
  });

  it('edits a source', () => {
    const calls = openAdmin('/admin/cultural', {...route, 'PATCH /admin/cultural/sources/s1': {source: adminSource}});

    cy.findByRole('button', {name: t('admin.cultural.sources.editNamed', {name: adminSource.name})}).click();
    cy.findByRole('form', {name: t('admin.cultural.sources.editTitle')}).within(() => {
      cy.findByLabelText(t('admin.cultural.sources.information')).clear().type('Cover shoulders and knees.');
      cy.findByRole('button', {name: t('admin.cultural.sources.save')}).click();
    });
    expectCall(calls, 'PATCH', '/admin/cultural/sources/s1')
      .its('body')
      .should('deep.include', {name: adminSource.name, information: 'Cover shoulders and knees.'});
    cy.findByRole('form', {name: t('admin.cultural.sources.add')}).should('exist');
  });

  it('revokes a source and hides a guide', () => {
    const calls = openAdmin('/admin/cultural', {
      ...route,
      'PATCH /admin/cultural/sources/s1': {source: {...adminSource, status: 'revoked'}},
      'PATCH /admin/cultural/guides/g1': {guide: {...adminContent.guides[0], status: 'hidden'}},
    });

    cy.findByRole('button', {name: t('admin.cultural.sources.revoke')}).click();
    expectCall(calls, 'PATCH', '/admin/cultural/sources/s1').its('body').should('deep.equal', {status: 'revoked'});

    cy.findAllByRole('button', {name: t('admin.cultural.content.hide')}).first().click();
    expectCall(calls, 'PATCH', '/admin/cultural/guides/g1').its('body').should('deep.equal', {status: 'hidden'});
  });
});
