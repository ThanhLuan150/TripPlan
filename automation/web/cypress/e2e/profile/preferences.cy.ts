import {user} from '../../support/fixtures';
import {expectCall, expectNoCall, mockApi, signIn, t, visit} from '../../support/helpers';

const category = (key: string) => cy.findByRole('button', {name: t(`profile.preferences.category.${key}`)});
const none = {categories: [], travelStyles: [], cuisines: [], activities: [], destinationTypes: []};
const option = (group: string, key: string) => cy.findByRole('button', {name: t(`profile.preferences.${group}.${key}`)});
const empty = {preferences: {...none, notes: '', updatedAt: null}};
const stored = {preferences: {...none, categories: ['nature', 'food'], notes: 'ít người', updatedAt: '2026-03-01T00:00:00.000Z'}};

describe('travel preferences', () => {
  beforeEach(() => {
    signIn('user', user);
  });

  it('is reached from the profile page', () => {
    mockApi();
    visit('/profile');

    cy.findByRole('link', {name: t('profile.preferences.link')}).click();
    cy.location('pathname').should('eq', '/profile/preferences');
  });

  it('shows the five groups, none chosen, when nothing is saved', () => {
    mockApi({'GET /user/preferences': empty});
    visit('/profile/preferences');

    ['nature', 'food', 'culture', 'shopping', 'discovery'].forEach(key => category(key).should('have.attr', 'aria-pressed', 'false'));
    cy.findByRole('button', {name: t('profile.preferences.delete')}).should('not.exist');
  });

  it('saves the chosen groups and the note', () => {
    const calls = mockApi({
      'GET /user/preferences': empty,
      'PUT /user/preferences': {message: 'ok', preferences: {...none, categories: ['culture'], notes: 'di tích', updatedAt: 'x'}},
    });
    visit('/profile/preferences');

    category('culture').click().should('have.attr', 'aria-pressed', 'true');
    cy.findByLabelText(t('profile.preferences.notes')).type('di tích');
    cy.findByRole('button', {name: t('profile.save')}).click();

    expectCall(calls, 'PUT', '/user/preferences').its('body').should('deep.eq', {...none, categories: ['culture'], notes: 'di tích'});
    cy.findByText(t('profile.preferences.saved')).should('be.visible');
  });

  it('saves travel types, cuisines, activities and destinations', () => {
    const calls = mockApi({
      'GET /user/preferences': empty,
      'PUT /user/preferences': {message: 'ok', preferences: empty.preferences},
    });
    visit('/profile/preferences');

    option('travelStyle', 'adventure').click().should('have.attr', 'aria-pressed', 'true');
    option('cuisine', 'cafe').click();
    option('activity', 'hiking').click();
    option('destinationType', 'island').click();
    cy.findByRole('button', {name: t('profile.save')}).click();

    expectCall(calls, 'PUT', '/user/preferences')
      .its('body')
      .should('deep.eq', {categories: [], travelStyles: ['adventure'], cuisines: ['cafe'], activities: ['hiking'], destinationTypes: ['island'], notes: ''});
  });

  it('shows the saved choices of every group when the page opens', () => {
    mockApi({'GET /user/preferences': {preferences: {...stored.preferences, cuisines: ['seafood'], destinationTypes: ['beach']}}});
    visit('/profile/preferences');

    option('cuisine', 'seafood').should('have.attr', 'aria-pressed', 'true');
    option('destinationType', 'beach').should('have.attr', 'aria-pressed', 'true');
    option('destinationType', 'island').should('have.attr', 'aria-pressed', 'false');
  });

  it('lets the user skip the step', () => {
    const calls = mockApi({
      'GET /user/preferences': empty,
      'POST /user/preferences/skip': {message: 'ok', preferences: {...empty.preferences, skipped: true}},
    });
    visit('/profile/preferences');

    cy.findByRole('button', {name: t('profile.preferences.skip')}).click();

    expectCall(calls, 'POST', '/user/preferences/skip');
    cy.location('pathname').should('eq', '/profile');
  });

  it('does not save an empty form', () => {
    const calls = mockApi({'GET /user/preferences': empty});
    visit('/profile/preferences');

    cy.findByRole('button', {name: t('profile.save')}).click();

    cy.findByText(t('profile.preferences.errors.empty')).should('be.visible');
    expectNoCall(calls, 'PUT', '/user/preferences');
  });

  it('starts from the saved preferences and lets the user unselect a group', () => {
    const calls = mockApi({'GET /user/preferences': stored, 'PUT /user/preferences': {message: 'ok', preferences: stored.preferences}});
    visit('/profile/preferences');

    category('nature').should('have.attr', 'aria-pressed', 'true');
    category('food').click().should('have.attr', 'aria-pressed', 'false');
    cy.findByRole('button', {name: t('profile.save')}).click();

    expectCall(calls, 'PUT', '/user/preferences').its('body').should('deep.eq', {...none, categories: ['nature'], notes: 'ít người'});
  });

  it('asks for confirmation before deleting', () => {
    const calls = mockApi({'GET /user/preferences': stored, 'DELETE /user/preferences': {message: 'ok', ...empty}});
    visit('/profile/preferences');

    cy.findByRole('button', {name: t('profile.preferences.delete')}).click();
    cy.findByText(t('profile.preferences.deleteTitle')).should('be.visible');
    cy.findByRole('button', {name: t('common.cancel')}).click();
    expectNoCall(calls, 'DELETE', '/user/preferences');

    cy.findByRole('button', {name: t('profile.preferences.delete')}).click();
    cy.findByRole('button', {name: t('common.delete')}).click();

    expectCall(calls, 'DELETE', '/user/preferences');
    cy.findByText(t('profile.preferences.deleted')).should('be.visible');
    category('nature').should('have.attr', 'aria-pressed', 'false');
  });
});
