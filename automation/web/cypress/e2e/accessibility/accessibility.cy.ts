import {assessment, categories, comparison, detail, places} from '@/__tests__/fixtures/accessibility';
import {expectCall, mockApi, signIn, t, visit} from '../../support/helpers';

// AI-011: the accessibility assistant as a person uses it: choose requirements, check a place, compare two.
// The backend is mocked.
const BASE = '/accessibility';

const server = () =>
  mockApi({
    [`GET ${BASE}/categories`]: {categories},
    [`GET ${BASE}/preferences`]: {requirements: ['wheelchair'], customRequirements: []},
    [`PUT ${BASE}/preferences`]: {requirements: ['wheelchair', 'quiet'], customRequirements: ['Benches']},
    [`GET ${BASE}/destinations`]: {destinations: places},
    [`GET ${BASE}/destinations/d1`]: detail,
    [`POST ${BASE}/assessments`]: assessment,
    [`GET ${BASE}/assessments/a1`]: assessment,
    [`POST ${BASE}/compare`]: comparison,
  });

describe('accessibility assistant', () => {
  beforeEach(() => signIn());

  it('saves requirements, asking for no diagnosis', () => {
    const calls = server();
    visit('/accessibility/preferences');

    cy.findByRole('note').should('contain.text', t('accessibility.preferences.privacy'));
    cy.findByRole('checkbox', {name: t('accessibility.categories.quiet')}).check();
    cy.findByRole('textbox', {name: t('accessibility.preferences.custom')}).type('Benches{enter}');
    cy.findByRole('button', {name: t('accessibility.preferences.save')}).click();

    expectCall(calls, 'PUT', `${BASE}/preferences`)
      .its('body')
      .should('deep.equal', {requirements: ['wheelchair', 'quiet'], customRequirements: ['Benches']});
    cy.findByRole('status').should('contain.text', t('accessibility.preferences.saved'));
  });

  it('checks a place and shows the result with its sources', () => {
    const calls = server();
    visit('/accessibility');

    cy.findByRole('note').should('contain.text', t('accessibility.disclaimer'));
    cy.findByRole('textbox', {name: t('accessibility.check.name')}).type('Cham Museum');
    cy.findByRole('button', {name: t('accessibility.check.submit')}).click();

    expectCall(calls, 'POST', `${BASE}/assessments`).its('body').should('deep.include', {name: 'Cham Museum'});
    cy.location('pathname').should('eq', '/accessibility/assessments/a1');
    cy.contains('Partly recorded.').should('be.visible');
    cy.contains('City office').should('exist');
  });

  it('picks two places and compares them', () => {
    const calls = server();
    visit('/accessibility');

    for (const place of places) {
      cy.findByRole('checkbox', {name: t('accessibility.places.select', {name: place.name})}).check();
    }
    cy.findByRole('button', {name: t('accessibility.places.compare', {count: 2})}).click();

    expectCall(calls, 'POST', `${BASE}/compare`).its('body').should('deep.equal', {destinationIds: ['d1', 'd2']});
    cy.contains('Dragon Bridge').should('exist');
  });
});
