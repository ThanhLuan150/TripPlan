import {tripDetail, trips} from '../../support/fixtures';
import {expectCall, mockApi, reply, signIn, t, visit} from '../../support/helpers';

// UX-006: the short description of a trip (what the global search also looks in), written by the owner (backend mocked).
const base = {
  'GET /trip-plan/get-trip': {dataTrip: trips},
  'GET /currency/currencies': {base: 'VND', currencies: [{code: 'VND', decimals: 0}]},
  'GET /trip-plan/t1/budget-estimate': {estimate: null},
  'GET /trip-plan/t1/expenses': {currency: 'VND', tripCurrency: 'VND', total: 0, expenses: []},
  'GET /trip-plan/t1/expenses/summary': {
    currency: 'VND', count: 0, total: 0, budget: null, remaining: null, percentUsed: null, status: 'none', comparison: [], byCategory: [], byDay: [],
  },
  'GET /trip-plan/t1/notes': {notes: []},
  'GET /trip-plan/t1/visibility': {visibility: 'private', publicUrl: null},
  'GET /trip-plan/t1/members': {owner: null, members: [], invitations: []},
};

describe('trip description', () => {
  beforeEach(() => {
    signIn();
  });

  it('shows the description to a member who cannot change it', () => {
    mockApi({...base, 'GET /trip-plan/get-trip/t1': {tripDatas: {...tripDetail, role: 'view', description: 'Slow days by the river'}}});
    visit('/assistant/trips/t1');

    cy.findByText('Slow days by the river').should('be.visible');
    cy.findByRole('button', {name: t('trips.description.edit')}).should('not.exist');
  });

  it('lets the owner write it, with a counter, and saves it', () => {
    const calls = mockApi({
      ...base,
      'GET /trip-plan/get-trip/t1': {tripDatas: {...tripDetail, description: ''}},
      'PUT /trip-plan/t1/description': {message: 'ok', tripId: 't1', description: 'Eat well'},
    });
    visit('/assistant/trips/t1');

    cy.findByText(t('trips.description.empty')).should('be.visible');
    cy.findByRole('button', {name: t('trips.description.edit')}).click();
    cy.findByRole('textbox', {name: t('trips.description.title')}).type('Eat well');
    cy.contains('8/500').should('be.visible');
    cy.findByRole('button', {name: t('trips.description.save')}).click();

    expectCall(calls, 'PUT', '/trip-plan/t1/description').its('body').should('deep.equal', {description: 'Eat well'});
  });

  it('keeps the form open and tells so when the description cannot be saved', () => {
    mockApi({
      ...base,
      'GET /trip-plan/get-trip/t1': {tripDatas: {...tripDetail, description: 'Old'}},
      'PUT /trip-plan/t1/description': reply(400, {message: 'description must be at most 500 characters'}),
    });
    visit('/assistant/trips/t1');

    cy.findByRole('button', {name: t('trips.description.edit')}).click();
    cy.findByRole('button', {name: t('trips.description.save')}).click();

    cy.findByRole('textbox', {name: t('trips.description.title')}).should('be.visible');
  });
});
