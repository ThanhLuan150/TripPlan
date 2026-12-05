import {announcements, homeContent, ranking, videos} from '../support/fixtures';
import {mockApi, signIn, t, visit} from '../support/helpers';

const api = {
  'GET /home': homeContent,
  'GET /videos': videos,
  'GET /rankings/rankingUserHighest': {dataRanks: ranking},
  'GET /announcements': announcements,
  'GET /trip-plan/get-trip': {dataTrip: []},
  'GET /public-trip': {page: 1, limit: 10, total: 0, items: []},
  'GET /user/preferences': {preferences: {categories: [], travelStyles: [], cuisines: [], activities: [], destinationTypes: [], notes: '', updatedAt: null, skipped: true}},
};

describe('home page', () => {
  beforeEach(() => {
    signIn();
  });

  it('greets the user by name and links to the account', () => {
    mockApi(api);
    visit('/home');

    cy.findByRole('heading', {name: /Lan Nguyễn/}).should('be.visible');
    cy.findAllByRole('link', {name: t('nav.account')}).first().should('have.attr', 'href', '/profile');
  });

  it('shows the banners and the suggestions of the admin', () => {
    mockApi(api);
    visit('/home');

    cy.findByRole('img', {name: 'Banner 1'}).should('exist');
    cy.findByRole('button', {name: t('home.planFor', {place: 'Đà Lạt'})}).should('be.visible');
  });

  it('a suggestion with a province starts a plan for it; one without is not clickable', () => {
    mockApi(api);
    visit('/home');

    cy.findByRole('button', {name: 'Biển xanh'}).should('be.disabled');
    cy.findByRole('button', {name: t('home.planFor', {place: 'Đà Lạt'})}).click();

    cy.location('pathname').should('eq', '/assistant/trips/new');
    // the form is pre-filled with the province
    cy.get('#province').should('have.value', 'Lâm Đồng');
  });

  it('the search box starts a plan for that destination', () => {
    mockApi(api);
    visit('/home');

    cy.findByRole('combobox', {name: t('home.search')}).type('Đà Lạt{enter}');

    cy.location('pathname').should('eq', '/assistant/trips/new');
    cy.get('#province').should('have.value', 'Đà Lạt');
  });

  it('the search box suggests provinces and the community posts about the place', () => {
    mockApi(api);
    visit('/home');

    cy.findByRole('combobox', {name: t('home.search')}).type('hue');
    cy.findByRole('option', {name: /Thừa Thiên Huế/}).should('be.visible');
    cy.findByRole('option', {name: new RegExp(t('home.searchPosts', {place: 'hue'}))}).click();

    cy.location('pathname').should('eq', '/explore');
    cy.location('search').should('eq', '?q=hue');
  });

  it('badges the notifications that were not opened yet', () => {
    mockApi(api);
    visit('/home');

    cy.findByLabelText(t('home.unread', {count: 2})).should('have.text', '2');
  });

  it('opening the notifications clears the badge', () => {
    mockApi(api);
    visit('/home');
    cy.findByLabelText(t('home.unread', {count: 2})).click();

    cy.location('pathname').should('eq', '/notification');
    cy.findByText('Chào mừng Aloca').should('be.visible');
    visit('/home');
    cy.findByRole('heading', {name: /Lan Nguyễn/}).should('be.visible');
    cy.findByLabelText(t('home.unread', {count: 2})).should('not.exist');
  });

  it('plays a featured video in the app, without leaving the page', () => {
    mockApi(api);
    visit('/home');

    cy.findByRole('button', {name: t('videos.play', {title: 'Fansipan'})}).click();

    cy.findByRole('dialog', {name: 'Fansipan'})
      .findByTitle('Fansipan')
      .should('have.attr', 'src')
      .and('match', /^https:\/\/(?:www\.)?youtube-nocookie\.com\/embed\/aaaaaaaaaaa(?:[?#].*)?$/);
    cy.get('body').type('{esc}');
    cy.findByRole('dialog').should('not.exist');
    cy.location('pathname').should('eq', '/home');
  });

  it('shows the top players', () => {
    mockApi(api);
    visit('/home');

    cy.findAllByText('Tuấn').first().should('be.visible');
    cy.findAllByText('Bảo').first().should('be.visible');
  });

  it('tells when the admin has not published anything yet', () => {
    mockApi({
      'GET /home': {banners: [], suggestions: []},
      'GET /videos': [],
      'GET /rankings/rankingUserHighest': {dataRanks: []},
      'GET /announcements': [],
      'GET /trip-plan/get-trip': {dataTrip: []},
      'GET /public-trip': {page: 1, limit: 10, total: 0, items: []},
      'GET /user/preferences': api['GET /user/preferences'],
    });
    visit('/home');

    // (the banner text is hidden on phone-sized screens by design)
    cy.findByText(t('home.bannersEmpty')).should('exist');
    cy.findByText(t('home.suggestionsEmpty')).should('be.visible');
    cy.findByText(t('home.videosEmpty')).should('be.visible');
    cy.findByText(t('home.rankingEmpty')).should('be.visible');
  });

  it('the main navigation moves between the screens', () => {
    mockApi(api);
    visit('/home');
    const nav = () => cy.findAllByRole('navigation', {name: t('nav.main')}).filter(':visible').first();

    nav().findByRole('link', {name: t('nav.ranking')}).click();
    cy.location('pathname').should('eq', '/ranking');
    nav().findByRole('link', {name: t('nav.account')}).click();
    cy.location('pathname').should('eq', '/profile');
    nav().findByRole('link', {name: t('nav.home')}).click();
    cy.location('pathname').should('eq', '/home');
  });

  it('shows the trips to continue and links to one', () => {
    mockApi({
      ...api,
      'GET /trip-plan/get-trip': {dataTrip: [{_id: 't1', nameTrip: 'Đà Lạt 3 ngày', location: 'Lâm Đồng', startDate: '2999-01-01', endDate: '2999-01-03', status: 'new'}]},
    });
    visit('/home');

    cy.findByRole('link', {name: /Đà Lạt 3 ngày/}).should('have.attr', 'href', '/assistant/trips/t1');
  });

  it('invites a new user to create a plan and to set up the preferences', () => {
    mockApi(api);
    visit('/home');

    cy.findByText(t('home.myTripsEmptyTitle')).closest('a').should('have.attr', 'href', '/assistant/trips/new');
    cy.findByRole('link', {name: t('home.forYouSetup')}).should('have.attr', 'href', '/profile/preferences');
  });

  it('shows the community posts and the AI recommendations of the preferences', () => {
    mockApi({
      ...api,
      'GET /public-trip': {page: 1, limit: 10, total: 1, items: [{_id: 'p1', nameTrip: 'Săn mây', location: 'Hà Giang', startDate: '', endDate: '', postContent: 'Đẹp lắm', likesCount: 4, commentsCount: 2, author: {id: 'u1', fullname: 'Lan', image: ''}}]},
      'GET /user/preferences': {preferences: {categories: ['food'], travelStyles: [], cuisines: [], activities: [], destinationTypes: ['beach'], notes: '', updatedAt: 'x', skipped: false}},
    });
    visit('/home');

    cy.findByText('Săn mây').closest('a').should('have.attr', 'href', '/trip/p1');
    cy.findByRole('link', {name: t('home.forYouCta')}).should('have.attr', 'href', '/assistant/recommend');
    cy.findByText(t('profile.preferences.category.food')).should('be.visible');
  });

  it('explains what Aloca does', () => {
    mockApi(api);
    visit('/home');

    cy.findByText(t('home.about.title')).should('be.visible');
    cy.findByText(t('home.about.chat.title')).closest('a').should('have.attr', 'href', '/assistant/chat');
  });

});
