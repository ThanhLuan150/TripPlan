import {expectCall, expectNoCall, mockApi, reply, signIn, t, visit} from '../../support/helpers';

const DEST = 'Hà Giang';
const entry = (id: string, destination: string) => ({id, destination, viewedAt: '2026-03-01T09:00:00.000Z'});

const reviewsPage = () => ({
  destination: DEST,
  summary: {average: null, count: 0},
  page: 1,
  limit: 10,
  total: 0,
  items: [],
  myReview: null,
});

describe('recent destinations: recording', () => {
  it('records the visit when a signed-in user opens a destination', () => {
    signIn();
    const calls = mockApi({'GET /destination-reviews': reviewsPage(), 'POST /recent-destinations': {message: 'ok'}});
    visit(`/destination/${encodeURIComponent(DEST)}`);

    cy.findByRole('heading', {name: t('reviews.pageTitle', {place: DEST})}).should('be.visible');
    cy.wrap(calls).should(list => {
      const recorded = list.filter(call => call.method === 'POST' && call.path === '/recent-destinations');
      expect(recorded).to.have.length(1);
      expect(recorded[0].body).to.deep.eq({destination: DEST});
    });
  });

  it('records nothing for a visitor who is not signed in', () => {
    const calls = mockApi({'GET /destination-reviews': reviewsPage()});
    visit(`/destination/${encodeURIComponent(DEST)}`);

    cy.findByRole('heading', {name: t('reviews.pageTitle', {place: DEST})}).should('be.visible');
    expectNoCall(calls, 'POST', '/recent-destinations');
  });

  it('still shows the page when recording fails', () => {
    signIn();
    mockApi({'GET /destination-reviews': reviewsPage(), 'POST /recent-destinations': reply(500, {message: 'boom'})});
    visit(`/destination/${encodeURIComponent(DEST)}`);

    cy.findByRole('heading', {name: t('reviews.pageTitle', {place: DEST})}).should('be.visible');
    cy.findByRole('alert').should('not.exist');
  });
});

describe('recent destinations: the list', () => {
  beforeEach(() => {
    signIn();
  });

  it('lists the destinations newest first and opens one', () => {
    mockApi({'GET /recent-destinations': {limit: 20, items: [entry('1', 'Đà Nẵng'), entry('2', DEST)]}});
    visit('/recent-destinations');

    cy.findByRole('heading', {name: t('recent.title')}).should('be.visible');
    cy.findAllByRole('listitem').first().should('contain.text', 'Đà Nẵng');
    cy.findByRole('link', {name: new RegExp(DEST)}).should('have.attr', 'href', `/destination/${encodeURIComponent(DEST)}`);
  });

  it('shows an empty state with a way to explore', () => {
    mockApi({'GET /recent-destinations': {limit: 20, items: []}});
    visit('/recent-destinations');

    cy.findByText(t('recent.empty')).should('be.visible');
    cy.findByRole('link', {name: t('recent.goExplore')}).should('have.attr', 'href', '/explore');
  });

  it('removes one entry', () => {
    const calls = mockApi({
      'GET /recent-destinations': {limit: 20, items: [entry('1', 'Đà Nẵng'), entry('2', DEST)]},
      'DELETE /recent-destinations/1': {message: 'ok'},
    });
    visit('/recent-destinations');

    cy.findByRole('button', {name: t('recent.remove', {place: 'Đà Nẵng'})}).click();

    expectCall(calls, 'DELETE', '/recent-destinations/1');
  });

  it('asks for confirmation before clearing the history', () => {
    const calls = mockApi({
      'GET /recent-destinations': {limit: 20, items: [entry('1', DEST)]},
      'DELETE /recent-destinations': {message: 'ok'},
    });
    visit('/recent-destinations');

    cy.findByRole('button', {name: t('recent.clearAll')}).click();
    expectNoCall(calls, 'DELETE', '/recent-destinations');
    cy.findByRole('dialog').within(() => cy.findByRole('button', {name: t('recent.clearAction')}).click());

    expectCall(calls, 'DELETE', '/recent-destinations');
  });

  it('shows an error that can be retried', () => {
    mockApi({'GET /recent-destinations': reply(500, {message: 'boom'})});
    visit('/recent-destinations');

    cy.findByRole('alert').should('contain.text', t('recent.error'));
    cy.findByRole('button', {name: t('common.retry')}).should('be.visible');
  });
});
