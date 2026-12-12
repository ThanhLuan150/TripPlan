import {expectCall, expectNoCall, mockApi, reply, signIn, t, visit} from '../../support/helpers';

const person = (id: string, fullname: string, extra: Record<string, unknown> = {}) => ({
  id,
  fullname,
  image: null,
  experience: 120,
  followersCount: 4,
  following: false,
  ...extra,
});
const page = (items: unknown[], extra: Record<string, unknown> = {}) => ({items, page: 1, limit: 10, total: items.length, ...extra});
const box = () => cy.findByRole('searchbox', {name: t('community.people.searchLabel')});

describe('search people', () => {
  beforeEach(() => {
    signIn();
  });

  it('is reached from Explore', () => {
    mockApi({'GET /public-trip': {page: 1, limit: 12, total: 0, items: []}});
    visit('/explore');

    cy.findByRole('link', {name: t('community.people.link')}).click();

    cy.location('pathname').should('eq', '/people');
    cy.findByText(t('community.people.hint')).should('be.visible');
  });

  it('waits for 2 characters before asking the server', () => {
    const calls = mockApi();
    visit('/people');

    box().type('l');

    cy.findByText(t('community.people.hint')).should('be.visible');
    cy.wait(600);
    expectNoCall(calls, 'GET', '/user/search');
  });

  it('searches by itself and lists people with the follow state', () => {
    const calls = mockApi({
      'GET /user/search': page([person('u2', 'Lan Anh'), person('u3', 'Lan Chi', {following: true})]),
    });
    visit('/people');

    box().type('lan');

    cy.findByText('Lan Anh').should('be.visible');
    expectCall(calls, 'GET', '/user/search').its('query').should('deep.include', {q: 'lan', page: '1'});
    cy.findByRole('button', {name: `${t('community.follow')} Lan Anh`}).should('have.attr', 'aria-pressed', 'false');
    cy.findByRole('button', {name: `${t('community.unfollow')} Lan Chi`}).should('have.attr', 'aria-pressed', 'true');
    cy.findByRole('link', {name: /Lan Anh/}).should('have.attr', 'href', '/user/u2');
  });

  it('follows from the list', () => {
    const calls = mockApi({
      'GET /user/search': page([person('u2', 'Lan Anh')]),
      'POST /user/u2/follow': {message: 'Followed', following: true, followersCount: 5, followingCount: 1},
    });
    visit('/people');

    box().type('lan');
    cy.findByRole('button', {name: `${t('community.follow')} Lan Anh`}).click();

    expectCall(calls, 'POST', '/user/u2/follow');
    cy.findByRole('button', {name: `${t('community.unfollow')} Lan Anh`}).should('be.visible');
    cy.contains(`5 ${t('community.followers')}`).should('be.visible');
  });

  it('says nobody was found', () => {
    mockApi({'GET /user/search': page([])});
    visit('/people');

    box().type('zzz');

    cy.findByText(t('community.people.empty', {q: 'zzz'})).should('be.visible');
  });

  it('pages the results', () => {
    const calls = mockApi({
      'GET /user/search': (call: {query: Record<string, string>}) =>
        page([person(`p${call.query.page}`, `Person ${call.query.page}`)], {page: Number(call.query.page), total: 25}),
    });
    visit('/people');

    box().type('per');
    cy.findByText('Person 1').should('be.visible');
    cy.findByRole('button', {name: t('community.people.next')}).click();

    cy.findByText('Person 2').should('be.visible');
    expectCall(calls, 'GET', '/user/search', 2).its('query').should('deep.include', {q: 'per', page: '2'});
  });

  it('shows an error and retries', () => {
    let first = true;
    mockApi({
      'GET /user/search': () => {
        if (first) {
          first = false;
          return reply(500, {message: 'boom'});
        }
        return page([person('u2', 'Lan Anh')]);
      },
    });
    visit('/people');

    box().type('lan');
    cy.findByRole('button', {name: t('common.retry')}).click();

    cy.findByText('Lan Anh').should('be.visible');
  });

  it('has the People and Posts chips, and a back arrow', () => {
    mockApi({'GET /user/search': page([person('u2', 'Lan Anh')]), 'GET /public-trip': {page: 1, limit: 12, total: 0, items: []}});
    visit('/explore');
    cy.findByRole('link', {name: t('community.people.link')}).click();

    box().type('lan');
    cy.findByText('Lan Anh').should('be.visible');
    cy.findByRole('link', {name: t('community.people.filterPosts')}).should('have.attr', 'href', '/explore?q=lan');

    cy.findByRole('button', {name: t('common.back')}).click();
    cy.location('pathname').should('eq', '/explore');
  });

  it('keeps recent searches, searches one again and removes it', () => {
    const calls = mockApi({'GET /user/search': page([person('u2', 'Lan Anh')])});
    visit('/people');

    box().type('lan anh{enter}');
    cy.findByText('Lan Anh').should('be.visible');
    cy.findByRole('button', {name: t('community.people.clear')}).click();

    cy.findByText(t('community.people.recent')).should('be.visible');
    cy.findByText('lan anh').click();
    expectCall(calls, 'GET', '/user/search', 2).its('query').should('deep.include', {q: 'lan anh'});

    cy.findByRole('button', {name: t('community.people.clear')}).click();
    cy.findByRole('button', {name: t('community.people.recentRemove', {keyword: 'lan anh'})}).click();
    cy.findByText(t('community.people.hint')).should('be.visible');
  });
});
