import {disruptionOverview} from '@/__tests__/fixtures/disruption';
import {openAdmin} from '../../support/admin';
import {expectCall, t} from '../../support/helpers';

// AI-009: the admin page of the disruption assistant. Totals and rules only: what people reported stays private.
const route = {'GET /admin/disruptions': disruptionOverview};
const stat = (label: string) => cy.findAllByText(label).first().closest('div.rounded-xl');

describe('admin: disruption assistant', () => {
  it('shows totals of the period, categories and provider failures', () => {
    const calls = openAdmin('/admin/disruptions', route);

    cy.findByRole('heading', {level: 1, name: t('admin.disruptions.title')}).should('be.visible');
    stat(t('admin.disruptions.stats.disruptions')).should('contain.text', '12');
    stat(t('admin.disruptions.stats.requests')).should('contain.text', '30');
    cy.findByRole('table', {name: t('admin.disruptions.categories')}).should('contain.text', t('disruption.categories.flight'));
    cy.findByRole('table', {name: t('admin.disruptions.failures')}).should('contain.text', t('admin.travelAssistant.codes.AI_TIMEOUT'));
    expectCall(calls, 'GET', '/admin/disruptions').its('query').should('deep.include', {days: '14'});
  });

  it('saves a new usage limit', () => {
    const calls = openAdmin('/admin/disruptions', {
      ...route,
      'PUT /admin/disruptions/settings': {message: 'Settings saved', settings: {...disruptionOverview.settings, hourlyLimit: 20}},
    });

    cy.findByLabelText(t('admin.disruptions.settings.hourlyLimit')).clear().type('20');
    cy.findByRole('form', {name: t('admin.disruptions.settings.title')}).findByRole('button', {name: t('admin.settings.save')}).click();

    expectCall(calls, 'PUT', '/admin/disruptions/settings').its('body').should('deep.include', {hourlyLimit: 20, enabled: true});
  });
});
