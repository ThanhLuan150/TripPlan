import {ranking} from '../../support/fixtures';
import {expectCall, expectNoCall, mockApi, reply, signIn, t, visit} from '../../support/helpers';

const profile = (extra: Record<string, unknown> = {}) => ({
  user: {id: 'u2', fullname: 'Cúc', image: 'http://img.e2e/2', experience: 640, isSelf: false, following: false, followersCount: 4, followingCount: 1, ...extra},
});
const followersCount = () => cy.findByTestId('followers-count');

describe('follow a user', () => {
  beforeEach(() => {
    signIn();
  });

  it('is reached from the ranking', () => {
    mockApi({'GET /rankings/rankingUserHighest': {dataRanks: ranking}, 'GET /user/u2/profile': profile()});
    visit('/ranking');

    cy.findAllByRole('link', {name: 'Cúc'}).last().click();

    cy.location('pathname').should('eq', '/user/u2');
    followersCount().should('contain.text', '4');
  });

  it('opens the profile from the avatar too', () => {
    mockApi({'GET /rankings/rankingUserHighest': {dataRanks: ranking}, 'GET /user/u2/profile': profile()});
    visit('/ranking');

    cy.findAllByRole('link', {name: 'Cúc'}).first().click();

    cy.location('pathname').should('eq', '/user/u2');
  });

  it('follows, shows Following and updates the followers count', () => {
    const calls = mockApi({
      'GET /user/u2/profile': profile(),
      'POST /user/u2/follow': {message: 'Followed', following: true, followersCount: 5, followingCount: 1},
    });
    visit('/user/u2');

    cy.findByRole('button', {name: t('community.follow')}).click();

    expectCall(calls, 'POST', '/user/u2/follow');
    cy.findByRole('button', {name: t('community.unfollow')}).should('be.visible');
    cy.findByRole('button', {name: t('community.follow')}).should('not.exist');
    followersCount().should('contain.text', '5');
  });

  it('unfollows an account that is already followed', () => {
    const calls = mockApi({
      'GET /user/u2/profile': profile({following: true, followersCount: 5}),
      'DELETE /user/u2/follow': {message: 'Unfollowed', following: false, followersCount: 4, followingCount: 1},
    });
    visit('/user/u2');

    cy.findByRole('button', {name: t('community.unfollow')}).click();

    expectCall(calls, 'DELETE', '/user/u2/follow');
    cy.findByRole('button', {name: t('community.follow')}).should('be.visible');
    followersCount().should('contain.text', '4');
  });

  it('opens your own Profile page, with your followers, when the profile is yours', () => {
    const calls = mockApi({'GET /user/u2/profile': profile({isSelf: true}), 'GET /user/me/profile': profile({isSelf: true, followersCount: 9})});
    visit('/user/u2');

    cy.location('pathname').should('eq', '/profile');
    followersCount().should('contain.text', '9');
    cy.findByRole('button', {name: t('community.follow')}).should('not.exist');
    expectNoCall(calls, 'POST');
  });

  it('keeps the Follow button and explains a blocked account', () => {
    mockApi({
      'GET /user/u2/profile': profile(),
      'POST /user/u2/follow': reply(403, {message: 'This account is suspended'}),
    });
    visit('/user/u2');

    cy.findByRole('button', {name: t('community.follow')}).click();

    cy.findByText(t('community.blocked')).should('be.visible');
    cy.findByRole('button', {name: t('community.follow')}).should('be.visible');
    followersCount().should('contain.text', '4');
  });

  it('says so when the account does not exist', () => {
    mockApi({'GET /user/u2/profile': reply(404, {message: 'User not found'})});
    visit('/user/u2');

    cy.findByText(t('community.notFound')).should('be.visible');
    cy.findByRole('button', {name: t('community.follow')}).should('not.exist');
  });
});

describe('lists of an account', () => {
  const person = (id: string, fullname: string, extra: Record<string, unknown> = {}) => ({id, fullname, image: null, experience: 10, followersCount: 2, following: false, ...extra});
  const people = (items: unknown[], extra: Record<string, unknown> = {}) => ({items, page: 1, limit: 10, total: items.length, ...extra});
  const own = () => profile({id: 'me1', isSelf: true, followersCount: 5, followingCount: 6, stats: {trips: 9, posts: 3, followers: 5, following: 6}});

  beforeEach(() => {
    signIn();
  });

  it('opens the followers from the number on the profile', () => {
    mockApi({
      'GET /user/u2/profile': profile({followersCount: 4}),
      'GET /user/u2/followers': people([person('a1', 'Bình'), person('a2', 'Cúc', {following: true})]),
    });
    visit('/user/u2');

    followersCount().click();

    cy.location('pathname').should('eq', '/user/u2/followers');
    cy.findByText('Bình').should('be.visible');
    cy.findByRole('button', {name: t('community.unfollow') + ' Cúc'}).should('be.visible');
  });

  it('switches between followers and following, and follows from a row', () => {
    const calls = mockApi({
      'GET /user/u2/profile': profile({followersCount: 4, followingCount: 1}),
      'GET /user/u2/followers': people([person('a1', 'Bình')]),
      'GET /user/u2/following': people([person('b1', 'Dũng')]),
      'POST /user/b1/follow': {message: 'Followed', following: true, followersCount: 3, followingCount: 1},
    });
    visit('/user/u2/followers');

    cy.findByRole('link', {name: new RegExp(t('community.following'))}).click();
    cy.location('pathname').should('eq', '/user/u2/following');
    cy.findByText('Dũng').should('be.visible');
    cy.findByRole('button', {name: t('community.follow') + ' Dũng'}).click();

    expectCall(calls, 'POST', '/user/b1/follow');
    cy.findByRole('button', {name: t('community.unfollow') + ' Dũng'}).should('be.visible');
  });

  it('opens your own lists, the trips and the posts from your profile numbers', () => {
    mockApi({
      'GET /user/me/profile': {user: own().user},
      'GET /user/me1/followers': people([person('a1', 'Bình')]),
      'GET /user/me1/posts': {page: 1, limit: 12, total: 0, items: []},
    });
    visit('/profile');

    cy.findByTestId('stat-trips').should('have.attr', 'href', '/assistant/trips');
    cy.findByTestId('following-count').should('have.attr', 'href', '/user/me1/following');
    cy.findByTestId('stat-posts').click();
    cy.location('pathname').should('eq', '/user/me1/posts');
    cy.findByText(t('community.posts.empty')).should('be.visible');
  });

  it('says the list is empty', () => {
    mockApi({'GET /user/u2/profile': profile(), 'GET /user/u2/followers': people([])});
    visit('/user/u2/followers');

    cy.findByText(t('community.follows.empty_followers')).should('be.visible');
  });

  it('shows the public posts of an account from its posts number', () => {
    const post = (id: string, name: string) => ({
      _id: id, nameTrip: name, location: 'Lâm Đồng', startDate: '2026-03-02T09:00:00', endDate: '2026-03-04T09:00:00',
      transportCostTotal: 0, foodCostTotal: 0, otherCostTotal: 0, likesCount: 0, liked: false, saved: false,
      postContent: 'Giới thiệu', postedAt: '2026-03-05T09:00:00.000Z', author: {id: 'u2', fullname: 'Cúc', image: ''},
    });
    const calls = mockApi({
      'GET /user/u2/profile': profile({stats: {posts: 2, followers: 4, following: 1}}),
      'GET /user/u2/posts': {page: 1, limit: 12, total: 2, items: [post('p1', 'Đà Lạt 3 ngày'), post('p2', 'Huế 2 ngày')]},
    });
    visit('/user/u2');

    cy.findByTestId('stat-posts').click();

    cy.location('pathname').should('eq', '/user/u2/posts');
    cy.findByRole('link', {name: 'Đà Lạt 3 ngày'}).should('be.visible');
    cy.findByRole('link', {name: 'Huế 2 ngày'}).should('be.visible');
    expectCall(calls, 'GET', '/user/u2/posts').its('query').should('deep.include', {page: '1'});
  });
});
