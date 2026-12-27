import {catalogue, head, progress, session} from '@/__tests__/fixtures/language';
import {expectCall, expectNoCall, mockApi, signIn, t, visit} from '../support/helpers';

// AI-013: the language coach as a learner uses it: start, answer, finish, review. The backend is mocked.
const BASE = '/language-coach';

const server = () =>
  mockApi({
    [`GET ${BASE}/scenarios`]: catalogue,
    [`POST ${BASE}/sessions`]: {session},
    [`GET ${BASE}/sessions/s1`]: {session},
    [`POST ${BASE}/sessions/s1/messages`]: {
      session: {...session, turnCount: 2},
      messages: [{id: 'm4', role: 'user', content: 'Two nights.', translation: '', hint: '', feedback: null, createdAt: ''}],
    },
    [`POST ${BASE}/sessions/s1/complete`]: {session: {...session, status: 'completed'}},
    [`GET ${BASE}/sessions`]: {sessions: [{...head, status: 'completed'}], page: 1, total: 1, hasMore: false},
    [`DELETE ${BASE}/sessions/s1`]: {message: 'ok'},
    [`GET ${BASE}/progress`]: progress,
  });

describe('language coach', () => {
  beforeEach(() => signIn());

  it('starts a session, answers, reads the feedback and finishes', () => {
    const calls = server();
    visit('/language-coach');

    cy.findByRole('note').should('contain.text', t('languageCoach.disclaimer'));
    cy.findByRole('button', {name: /Hotel check-in/}).click();
    cy.findByRole('button', {name: t('languageCoach.setup.start')}).click();
    expectCall(calls, 'POST', `${BASE}/sessions`).its('body').should('deep.include', {scenarioId: 'sc1', targetLanguage: 'en'});

    cy.location('pathname').should('eq', '/language-coach/sessions/s1');
    cy.contains('Good try.').should('be.visible');
    cy.findByRole('textbox', {name: t('languageCoach.session.answer')}).type('Two nights.');
    cy.findByRole('button', {name: t('languageCoach.session.send')}).click();
    expectCall(calls, 'POST', `${BASE}/sessions/s1/messages`).its('body').should('deep.equal', {content: 'Two nights.'});

    cy.findByRole('button', {name: t('languageCoach.session.finish')}).click();
    expectCall(calls, 'POST', `${BASE}/sessions/s1/complete`);
    cy.contains(t('languageCoach.session.completed')).should('be.visible');
  });

  it('reviews a finished session from the history', () => {
    server();
    cy.intercept('GET', `**${BASE}/sessions/s1`, {session: {...session, status: 'completed'}});
    visit('/language-coach/progress');

    cy.findByRole('link', {name: t('languageCoach.history.review')}).click();
    cy.location('pathname').should('eq', '/language-coach/sessions/s1');
    cy.contains('I has booking.').should('be.visible');
    cy.contains('Good try.').should('be.visible');
    cy.contains(t('languageCoach.session.completed')).should('be.visible');
    cy.findByRole('textbox', {name: t('languageCoach.session.answer')}).should('not.exist');
  });

  it('reviews the progress and deletes a session only after confirming', () => {
    const calls = server();
    visit('/language-coach/progress');

    cy.contains('booking').should('be.visible');
    cy.findByRole('link', {name: t('languageCoach.history.review')}).should('exist');
    cy.findByRole('button', {name: t('languageCoach.history.delete', {name: 'Hotel check-in'})}).click();
    expectNoCall(calls, 'DELETE');
    cy.findByRole('button', {name: t('languageCoach.history.confirmDelete')}).click();
    expectCall(calls, 'DELETE', `${BASE}/sessions/s1`);
  });
});
