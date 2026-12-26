import {adminScenarios, coachOverview} from '@/__tests__/fixtures/language';
import {openAdmin} from '../../support/admin';
import {expectCall, t} from '../../support/helpers';

// AI-013: the admin page of the language coach: usage, settings and scenarios.
const route = {
  'GET /admin/language-coach': coachOverview,
  'GET /admin/language-coach/scenarios': {scenarios: adminScenarios},
};

describe('admin: language coach', () => {
  it('shows the usage of the period', () => {
    const calls = openAdmin('/admin/language-coach', route);

    cy.findByRole('heading', {level: 1, name: t('admin.languageCoach.title')}).should('be.visible');
    expectCall(calls, 'GET', '/admin/language-coach').its('query').should('deep.include', {days: '14'});
  });

  it('switches a scenario off and adds one', () => {
    const calls = openAdmin('/admin/language-coach', {
      ...route,
      'PATCH /admin/language-coach/scenarios/sc1': {scenario: adminScenarios[0]},
      'POST /admin/language-coach/scenarios': {scenario: adminScenarios[0]},
    });

    cy.findByRole('button', {name: t('admin.languageCoach.scenarios.switchOff')}).click();
    expectCall(calls, 'PATCH', '/admin/language-coach/scenarios/sc1').its('body').should('deep.equal', {isActive: false});

    cy.findByRole('form', {name: t('admin.languageCoach.scenarios.form')}).within(() => {
      cy.findByRole('textbox', {name: t('admin.languageCoach.scenarios.name')}).type('Bank');
      cy.findByRole('textbox', {name: t('admin.languageCoach.scenarios.promptTemplate')}).type('You are a bank teller helping a visitor.');
      cy.findByRole('button', {name: t('admin.languageCoach.scenarios.add')}).click();
    });
    expectCall(calls, 'POST', '/admin/language-coach/scenarios').its('body').should('deep.include', {name: 'Bank'});
  });
});
