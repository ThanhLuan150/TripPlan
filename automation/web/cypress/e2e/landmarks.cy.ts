import {candidate, detail, history, saved, turn} from '@/__tests__/fixtures/landmarks';
import {expectCall, expectNoCall, mockApi, reply, signIn, t, visit} from '../support/helpers';

// AI-014: landmark recognition as a person uses it: upload, read the result, ask, save, delete. The backend is mocked.
const BASE = '/landmark-recognition';
const PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

const server = (overrides: Record<string, unknown> = {}) =>
  mockApi({
    [`GET ${BASE}/history`]: history,
    [`POST ${BASE}/analyze`]: detail,
    [`GET ${BASE}/r1`]: detail,
    [`GET ${BASE}/r1/image`]: 'photo',
    [`POST ${BASE}/r1/questions`]: {turn: {...turn, id: 'q3'}},
    [`POST ${BASE}/r1/save`]: {saved},
    [`DELETE ${BASE}/r1`]: {message: 'ok'},
    [`GET ${BASE}/saved`]: {landmarks: [saved]},
    [`DELETE ${BASE}/saved/v1`]: {message: 'ok'},
    ...overrides,
  });

const choosePhoto = () =>
  cy.findByLabelText(t('landmarks.upload.choose')).selectFile(
    {contents: Cypress.Buffer.from(PNG_BASE64, 'base64'), fileName: 'temple.png', mimeType: 'image/png'},
    {force: true},
  );

describe('landmark recognition', () => {
  beforeEach(() => signIn());

  it('uploads a photo and shows every candidate with its confidence', () => {
    const calls = server();
    visit('/landmarks');

    choosePhoto();
    cy.findByRole('img', {name: t('landmarks.upload.preview')}).should('be.visible');
    cy.findByRole('button', {name: t('landmarks.upload.analyze')}).click();

    expectCall(calls, 'POST', `${BASE}/analyze`);
    cy.location('pathname').should('eq', '/landmarks/r1');
    cy.contains(t('landmarks.result.certain')).should('be.visible');
    cy.contains('a', candidate.landmarkName).should('contain.text', '92');
    cy.contains('a', 'One Pillar Pagoda').should('contain.text', '40');
  });

  it('says why a photo could not be analysed', () => {
    server({[`POST ${BASE}/analyze`]: reply(429, {code: 'LANDMARK_RATE_LIMITED', retryAfterSeconds: 60})});
    visit('/landmarks');

    choosePhoto();
    cy.findByRole('button', {name: t('landmarks.upload.analyze')}).click();
    cy.findByRole('alert').should('be.visible');
    cy.location('pathname').should('eq', '/landmarks');
  });

  it('shows the details with their sources, saves and answers a question', () => {
    const calls = server();
    visit('/landmarks/r1');

    cy.contains('a', candidate.landmarkName).click();
    cy.location('pathname').should('eq', '/landmarks/r1/c1');
    cy.contains('Built in 1070.').should('be.visible');
    cy.contains('a', 'Temple article').should('have.attr', 'href', 'https://en.wikipedia.org/wiki/T');
    cy.contains(t('landmarks.chat.notFound')).should('exist');

    cy.findByRole('button', {name: t('landmarks.saved.add')}).click();
    expectCall(calls, 'POST', `${BASE}/r1/save`).its('body').should('deep.equal', {candidateId: 'c1'});

    cy.findByRole('textbox', {name: t('landmarks.chat.label')}).type('Who built it?');
    cy.findByRole('button', {name: t('landmarks.chat.send')}).click();
    expectCall(calls, 'POST', `${BASE}/r1/questions`).its('body').should('deep.equal', {candidateId: 'c1', question: 'Who built it?'});
  });

  it('deletes a recognition of the history only after confirming', () => {
    const calls = server();
    visit('/landmarks');

    cy.get(`button[aria-label^="${t('landmarks.history.delete', {date: ''})}"]`).first().click();
    expectNoCall(calls, 'DELETE');
    cy.findByRole('button', {name: t('landmarks.history.deleteConfirm')}).click();
    expectCall(calls, 'DELETE', `${BASE}/r1`);
  });

  it('removes a landmark from the collection only after confirming', () => {
    const calls = server();
    visit('/landmarks/saved');

    cy.findByRole('button', {name: t('landmarks.saved.removeNamed', {name: saved.landmarkName})}).click();
    expectNoCall(calls, 'DELETE');
    cy.findByRole('button', {name: t('landmarks.saved.removeConfirm')}).click();
    expectCall(calls, 'DELETE', `${BASE}/saved/v1`);
  });
});
