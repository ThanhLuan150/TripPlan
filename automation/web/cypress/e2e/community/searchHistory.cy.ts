import {expectCall, expectNoCall, mockApi, reply, signIn, t, visit} from '../../support/helpers';

const entry = (id: string, keyword: string) => ({id, keyword, searchedAt: '2026-03-01T09:00:00.000Z'});
const plans = {
  page: 1,
  limit: 12,
  total: 1,
  items: [
    {
      _id: 'a1',
      nameTrip: 'Đà Lạt 3 ngày',
      location: 'Lâm Đồng',
      startDate: '2026-03-02T09:00:00',
      endDate: '2026-03-04T09:00:00',
      likesCount: 0,
      liked: false,
    },
  ],
};

const searchBox = () => cy.findByRole('searchbox', {name: t('trips.explore.searchLabel')});

describe('search history', () => {
  beforeEach(() => {
    signIn();
  });

  it('lists the recent keywords, newest first', () => {
    mockApi({'GET /public-trip': plans, 'GET /search-history': {limit: 20, items: [entry('1', 'Đà Lạt'), entry('2', 'Hà Giang')]}});
    visit('/explore');

    cy.findByRole('region', {name: t('trips.explore.history.title')}).within(() => {
      cy.findAllByRole('listitem').first().should('contain.text', 'Đà Lạt');
      cy.findAllByRole('listitem').last().should('contain.text', 'Hà Giang');
    });
  });

  it('shows nothing when there is no history', () => {
    mockApi({'GET /public-trip': plans, 'GET /search-history': {limit: 20, items: []}});
    visit('/explore');

    cy.findByText('Đà Lạt 3 ngày').should('be.visible');
    cy.findByText(t('trips.explore.history.title')).should('not.exist');
  });

  it('records the keyword when the user presses Enter', () => {
    const calls = mockApi({
      'GET /public-trip': plans,
      'GET /search-history': {limit: 20, items: []},
      'POST /search-history': {message: 'ok'},
    });
    visit('/explore');

    searchBox().type('  huế {enter}');

    expectCall(calls, 'POST', '/search-history').its('body').should('deep.eq', {keyword: 'huế'});
  });

  it('does not record a keyword of only symbols', () => {
    const calls = mockApi({'GET /public-trip': plans, 'GET /search-history': {limit: 20, items: []}, 'POST /search-history': {message: 'ok'}});
    visit('/explore');

    searchBox().type('@@@{enter}');

    expectNoCall(calls, 'POST', '/search-history');
  });

  it('searches a recent keyword again with one click', () => {
    const calls = mockApi({
      'GET /public-trip': plans,
      'GET /search-history': {limit: 20, items: [entry('1', 'Đà Lạt')]},
      'POST /search-history': {message: 'ok'},
    });
    visit('/explore');

    cy.findByRole('button', {name: t('trips.explore.history.use', {keyword: 'Đà Lạt'})}).click();

    searchBox().should('have.value', 'Đà Lạt');
    expectCall(calls, 'POST', '/search-history').its('body').should('deep.eq', {keyword: 'Đà Lạt'});
  });

  it('removes one keyword', () => {
    const calls = mockApi({
      'GET /public-trip': plans,
      'GET /search-history': {limit: 20, items: [entry('1', 'Đà Lạt'), entry('2', 'Hà Giang')]},
      'DELETE /search-history/1': {message: 'ok'},
    });
    visit('/explore');

    cy.findByRole('button', {name: t('trips.explore.history.remove', {keyword: 'Đà Lạt'})}).click();

    expectCall(calls, 'DELETE', '/search-history/1');
  });

  it('asks for confirmation before clearing the whole history', () => {
    const calls = mockApi({
      'GET /public-trip': plans,
      'GET /search-history': {limit: 20, items: [entry('1', 'Đà Lạt')]},
      'DELETE /search-history': {message: 'ok'},
    });
    visit('/explore');

    cy.findByRole('button', {name: t('trips.explore.history.clearAll')}).click();
    expectNoCall(calls, 'DELETE', '/search-history');
    cy.findByRole('dialog').within(() => cy.findByRole('button', {name: t('trips.explore.history.clearAction')}).click());

    expectCall(calls, 'DELETE', '/search-history');
  });

  it('still shows the plans when the history cannot be loaded', () => {
    mockApi({'GET /public-trip': plans, 'GET /search-history': reply(500, {message: 'boom'})});
    visit('/explore');

    cy.findByText('Đà Lạt 3 ngày').should('be.visible');
    cy.findByText(t('trips.explore.history.title')).should('not.exist');
  });
});
