import {foodOverview} from '@/__tests__/fixtures/food';
import {openAdmin} from '../../support/admin';
import {expectCall, t} from '../../support/helpers';

// AI-010: the admin page of the food intelligence. Usage, errors and limits only: no menu and no dish.
const route = {'GET /admin/food-intelligence': foodOverview};
const stat = (label: string) => cy.findAllByText(label).first().closest('div.rounded-xl');

describe('admin: food intelligence', () => {
  it('shows the usage and the errors of the period', () => {
    const calls = openAdmin('/admin/food-intelligence', route);

    cy.findByRole('heading', {level: 1, name: t('admin.food.title')}).should('be.visible');
    stat(t('admin.food.stats.analyses')).should('contain.text', '8');
    stat(t('admin.food.stats.questions')).should('contain.text', '4');
    cy.findByRole('table', {name: t('admin.food.failures')}).should('contain.text', t('admin.travelAssistant.codes.MENU_UNREADABLE'));
    expectCall(calls, 'GET', '/admin/food-intelligence').its('query').should('deep.include', {days: '14'});
  });

  it('saves a new upload limit', () => {
    const calls = openAdmin('/admin/food-intelligence', {
      ...route,
      'PUT /admin/food-intelligence/settings': {message: 'Settings saved', settings: {...foodOverview.settings, maxImageMb: 8}},
    });

    cy.findByLabelText(t('admin.food.settings.maxImageMb')).clear().type('8');
    cy.findByRole('form', {name: t('admin.food.settings.title')}).findByRole('button', {name: t('admin.settings.save')}).click();

    expectCall(calls, 'PUT', '/admin/food-intelligence/settings').its('body').should('deep.include', {maxImageMb: 8, enabled: true});
  });
});
