import {answer, guide, guideHead, options} from '@/__tests__/fixtures/cultural';
import {expectCall, expectNoCall, mockApi, signIn, t, visit} from '../support/helpers';

// AI-012: the cultural guide as a person uses it: generate, read, save, come back, ask. The backend is mocked.
const BASE = '/cultural-intelligence';

const server = () =>
  mockApi({
    [`GET ${BASE}/options`]: options,
    [`GET ${BASE}/guides`]: {guides: [guideHead]},
    [`GET ${BASE}/guides/g1`]: guide,
    [`POST ${BASE}/guides/generate`]: guide,
    [`PATCH ${BASE}/guides/g1`]: {...guide, saved: true},
    [`DELETE ${BASE}/guides/g1`]: {message: 'ok'},
    [`GET ${BASE}/history`]: {queries: [], page: 1, total: 0, hasMore: false},
    [`POST ${BASE}/questions`]: answer,
  });

describe('cultural guide', () => {
  beforeEach(() => signIn());

  it('generates a guide, shows its cards and sources, and saves it', () => {
    const calls = server();
    visit('/culture');

    cy.findByRole('note').should('contain.text', t('cultural.disclaimer'));
    cy.findByRole('textbox', {name: t('cultural.form.destination')}).type('Hue');
    cy.findByRole('textbox', {name: t('cultural.form.activities')}).type('temple, market');
    cy.findByRole('button', {name: t('cultural.form.submit')}).click();

    expectCall(calls, 'POST', `${BASE}/guides/generate`)
      .its('body')
      .should('deep.include', {destination: 'Hue', countryCode: 'VN', activities: ['temple', 'market']});
    cy.location('pathname').should('eq', '/culture/guides/g1');
    cy.contains('Calm and polite.').should('be.visible');
    cy.contains('button', t('cultural.categories.dress')).click();
    cy.contains('Cover shoulders in temples.').should('be.visible');
    cy.contains('Tourism office').should('exist');

    cy.findByRole('button', {name: t('cultural.guide.save')}).click();
    expectCall(calls, 'PATCH', `${BASE}/guides/g1`).its('body').should('deep.equal', {saved: true});
    cy.findByRole('button', {name: t('cultural.guide.saved')}).should('have.attr', 'aria-pressed', 'true');
  });

  it('comes back to a saved guide and deletes it only after confirming', () => {
    const calls = server();
    visit('/culture');

    cy.findByRole('link', {name: /Hue/}).click();
    cy.location('pathname').should('eq', '/culture/guides/g1');

    visit('/culture');
    cy.findByRole('button', {name: t('cultural.guides.delete', {name: 'Hue'})}).click();
    expectNoCall(calls, 'DELETE');
    cy.findByRole('button', {name: t('cultural.guides.confirmDelete')}).click();
    expectCall(calls, 'DELETE', `${BASE}/guides/g1`);
  });

  it('asks a question and shows the answer', () => {
    const calls = server();
    visit('/culture/ask?destination=Hue&country=VN');

    cy.findByRole('button', {name: t('cultural.ask.suggestions.tipping')}).click();
    cy.findByRole('button', {name: t('cultural.ask.submit')}).click();

    expectCall(calls, 'POST', `${BASE}/questions`).its('body').should('deep.include', {destination: 'Hue', countryCode: 'VN'});
    cy.contains('Tipping is optional.').should('be.visible');
  });
});
