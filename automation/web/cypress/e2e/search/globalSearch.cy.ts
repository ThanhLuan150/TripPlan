import {announcements, homeContent, ranking, videos} from '../../support/fixtures';
import {expectCall, expectNoCall, mockApi, reply, signIn, t, visit} from '../../support/helpers';

// UX-006 Global search (the backend is mocked: its privacy rules are checked by automation/backend).
const trip = {id: 't1', nameTrip: 'Huế 3 ngày', location: 'Huế', imageUrl: '', visibility: 'private', description: 'ăn bún bò', role: 'owner'};
const post = {id: 'p1', nameTrip: 'Huế mộng mơ', location: 'Huế', content: 'rất đẹp', image: '', audience: 'public', author: {id: 'u2', fullname: 'Lan Anh', image: ''}, mine: false};
const person = {id: 'u2', fullname: 'Lan Anh', username: 'lan', image: '', experience: 120, following: false};
const place = {id: 'c1', source: 'trip', name: 'Hồ Tây', city: 'Hà Nội', country: 'Việt Nam', kind: 'park', tripId: 't1', tripName: 'Huế 3 ngày', tripAccess: 'own'};
const destination = {id: 'destination:Huế', source: 'destination', name: 'Huế', city: 'Huế', country: 'Việt Nam', kind: 'destination'};
const empty = {items: [], total: 0};
const explore = {'GET /public-trip': {page: 1, limit: 12, total: 0, items: []}};
const home = {
  'GET /home': homeContent,
  'GET /videos': videos,
  'GET /rankings/rankingUserHighest': {dataRanks: ranking},
  'GET /announcements': announcements,
  'GET /trip-plan/get-trip': {dataTrip: []},
  'GET /public-trip': {page: 1, limit: 10, total: 0, items: []},
  'GET /user/preferences': {preferences: {categories: [], travelStyles: [], cuisines: [], activities: [], destinationTypes: [], notes: '', updatedAt: null, skipped: true}},
};

const results = (groups: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  q: 'huế',
  type: 'all',
  page: 1,
  limit: 5,
  counts: Object.fromEntries(Object.entries(groups).map(([key, value]) => [key, (value as {total: number}).total])),
  groups,
  ...extra,
});
const everything = results({
  trips: {items: [trip], total: 1},
  posts: {items: [post], total: 1},
  users: {items: [person], total: 1},
  places: {items: [destination, place], total: 2},
});
const box = () => cy.findByRole('combobox', {name: t('search.box.label')});
const chip = (type: string) => cy.findByRole('button', {name: new RegExp(`^${t(`search.types.${type}`)}`)});

describe('global search', () => {
  beforeEach(() => {
    signIn();
  });

  it('is reached from the search box of the top bar, which opens the results on Enter', () => {
    const calls = mockApi({...explore, 'GET /search': everything});
    visit('/explore');

    box().type('  huế {enter}');

    cy.location('pathname').should('eq', '/search');
    cy.location('search').should('eq', `?q=${encodeURIComponent('huế')}`);
    expectCall(calls, 'GET', '/search').its('query').should('deep.include', {q: 'huế', type: 'all', page: '1'});
  });

  it('shows a category for every kind of result and opens each one', () => {
    mockApi({'GET /search': everything});
    visit(`/search?q=${encodeURIComponent('huế')}`);

    for (const type of ['trips', 'posts', 'users', 'places']) {
      cy.findByRole('heading', {name: t(`search.types.${type}`)}).should('be.visible');
    }
    cy.findByRole('link', {name: /^Huế 3 ngày/}).should('have.attr', 'href', '/assistant/trips/t1');
    cy.findByRole('link', {name: /Huế mộng mơ/}).should('have.attr', 'href', '/trip/p1');
    cy.findByRole('link', {name: /@lan/}).should('have.attr', 'href', '/user/u2');
    cy.findByRole('link', {name: /Hồ Tây/}).should('have.attr', 'href', '/assistant/trips/t1');
    cy.findByRole('link', {name: new RegExp(t('search.kinds.destination'))}).should('have.attr', 'href', `/destination/${encodeURIComponent('Huế')}`);
  });

  it('records the answered keyword in the search history', () => {
    const calls = mockApi({'GET /search': everything});
    visit(`/search?q=${encodeURIComponent('huế')}`);

    expectCall(calls, 'POST', '/search-history').its('body').should('deep.eq', {keyword: 'huế'});
  });

  it('filters by type: one category with its own results', () => {
    const calls = mockApi({
      'GET /search': ({query}: {query: Record<string, string>}) =>
        query.type === 'users' ? results({users: {items: [person], total: 1}}, {type: 'users', limit: 10}) : everything,
    });
    visit(`/search?q=${encodeURIComponent('huế')}`);

    chip('users').click();

    cy.location('search').should('contain', 'type=users');
    expectCall(calls, 'GET', '/search').its('query').should('deep.include', {type: 'all'});
    cy.findByRole('link', {name: /@lan/}).should('be.visible');
    cy.findByRole('heading', {name: t('search.types.trips')}).should('not.exist');
    chip('users').should('have.attr', 'aria-pressed', 'true');
  });

  it('pages the results of one type', () => {
    const calls = mockApi({
      'GET /search': ({query}: {query: Record<string, string>}) =>
        results({trips: {items: [{...trip, id: `t${query.page}`, nameTrip: `Huế trang ${query.page}`}], total: 25}}, {type: 'trips', page: Number(query.page), limit: 10}),
    });
    visit(`/search?q=${encodeURIComponent('huế')}&type=trips`);

    cy.findByRole('link', {name: /Huế trang 1/}).should('be.visible');
    cy.findByRole('button', {name: t('community.people.next')}).click();

    cy.findByRole('link', {name: /Huế trang 2/}).should('be.visible');
    expectCall(calls, 'GET', '/search', 2).its('query').should('deep.include', {type: 'trips', page: '2'});
  });

  it('says so when there is no result, and when the search fails (with a retry)', () => {
    mockApi({'GET /search': results({trips: empty, posts: empty, users: empty, places: empty})});
    visit(`/search?q=zzzz`);

    cy.findByText(t('search.empty', {q: 'zzzz'})).should('be.visible');
    cy.findByText(t('search.emptyHint')).should('be.visible');
  });

  it('shows an error with a retry when the server fails', () => {
    mockApi({'GET /search': reply(500, {message: 'down'})});
    visit(`/search?q=${encodeURIComponent('huế')}`);

    cy.findByText(t('search.failed')).should('be.visible');
    cy.findByRole('button', {name: t('common.retry')}).should('be.visible');
  });

  it('suggests while typing, after a pause, and opens a suggestion', () => {
    const calls = mockApi({
      'GET /search/suggest': {items: [{type: 'trips', id: 't1', label: 'Huế 3 ngày', subtitle: 'Huế'}]},
      'GET /trip-plan/get-trip/t1': {},
    });
    visit('/search');

    box().type('hu');

    cy.findByRole('option', {name: /Huế 3 ngày/}).should('be.visible');
    expectCall(calls, 'GET', '/search/suggest').its('query').should('deep.include', {q: 'hu'});
    cy.findByRole('option', {name: /Huế 3 ngày/}).click();
    cy.location('pathname').should('eq', '/assistant/trips/t1');
  });

  it('does not ask for suggestions under 2 characters', () => {
    const calls = mockApi();
    visit('/search');

    box().type('h');
    cy.wait(600);

    expectNoCall(calls, 'GET', '/search/suggest');
    expectNoCall(calls, 'GET', '/search');
  });

  it('without a keyword it lists the search history and the popular keywords', () => {
    mockApi({
      'GET /search-history': {limit: 20, items: [{id: 's1', keyword: 'Sa Pa', searchedAt: '2026-01-01T00:00:00Z'}]},
      'GET /search/popular': {items: [{keyword: 'Phú Quốc'}]},
    });
    visit('/search');

    cy.findByRole('link', {name: /Sa Pa/}).should('have.attr', 'href', `/search?q=${encodeURIComponent('Sa Pa')}`);
    cy.findByRole('link', {name: 'Phú Quốc'}).should('be.visible');
  });

  it('removes one keyword of the history', () => {
    const calls = mockApi({
      'GET /search-history': {limit: 20, items: [{id: 's1', keyword: 'Sa Pa', searchedAt: '2026-01-01T00:00:00Z'}]},
      'DELETE /search-history/s1': {message: 'ok'},
    });
    visit('/search');

    cy.findByRole('button', {name: t('search.history.remove', {keyword: 'Sa Pa'})}).click();

    expectCall(calls, 'DELETE', '/search-history/s1');
  });

  it('clears the whole history only after the user confirms (no browser dialog)', () => {
    const calls = mockApi({
      'GET /search-history': {limit: 20, items: [{id: 's1', keyword: 'Sa Pa', searchedAt: '2026-01-01T00:00:00Z'}]},
      'DELETE /search-history': {message: 'ok'},
    });
    visit('/search');
    cy.window().then(win => cy.stub(win, 'confirm').as('confirm'));

    cy.findByRole('button', {name: t('search.history.clearAll')}).click();
    expectNoCall(calls, 'DELETE', '/search-history');
    cy.findByRole('dialog').within(() => cy.findByRole('button', {name: t('common.cancel')}).click());
    expectNoCall(calls, 'DELETE', '/search-history');

    cy.findByRole('button', {name: t('search.history.clearAll')}).click();
    cy.findByRole('dialog').within(() => cy.findByRole('button', {name: t('search.history.clearAction')}).click());

    expectCall(calls, 'DELETE', '/search-history');
    cy.get('@confirm').should('not.have.been.called');
  });

  it('is offered by the home search too', () => {
    mockApi({...home, 'GET /search': everything});
    visit('/home');

    cy.findByRole('combobox', {name: t('home.search')}).type('Phú Quốc');
    cy.findByRole('option', {name: new RegExp(t('home.searchGlobal', {place: 'Phú Quốc'}))}).click();

    cy.location('pathname').should('eq', '/search');
    cy.location('search').should('eq', `?q=${encodeURIComponent('Phú Quốc')}`);
  });
});

describe('top bar layout', () => {
  // the top bar must fit at every common desktop width: no sideways scroll, the logo and the search box whole
  for (const width of [768, 1024, 1280, 1440, 1920]) {
    it(`fits at ${width}px`, () => {
      signIn();
      cy.viewport(width, 800);
      mockApi({...explore});
      visit('/explore');

      box().should('be.visible').invoke('outerWidth').should('be.gte', 150);
      cy.document().then(doc => {
        expect(doc.documentElement.scrollWidth, 'no horizontal scroll').to.be.lte(doc.documentElement.clientWidth);
      });
      cy.get('header').then($header => {
        const bar = $header[0].getBoundingClientRect();
        $header.find('a, button, input').each((_, el) => {
          const r = el.getBoundingClientRect();
          if (r.width > 0) {
            expect(r.right, `${el.tagName} ${el.getAttribute('aria-label') ?? ''} inside the bar`).to.be.lte(bar.right + 1);
          }
        });
      });
    });
  }
});
