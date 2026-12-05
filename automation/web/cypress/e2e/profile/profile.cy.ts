import {adminData} from '../../support/admin';
import {user} from '../../support/fixtures';
import {mockApi, signIn, t, visit} from '../../support/helpers';

describe('profile', () => {
  it("shows the user's name, e-mail and points", () => {
    signIn('user', {...user, experience: 40});
    mockApi();
    visit('/profile');

    cy.findByRole('heading', {name: 'Lan Nguyễn'}).should('be.visible');
    cy.findByText('lan@x.vn').should('be.visible');
    cy.findByText(t('profile.points', {count: 40})).should('be.visible');
  });

  it('shows the initial of the name when there is no photo', () => {
    signIn('user', {fullname: undefined, image: undefined, username: 'minh'});
    mockApi();
    visit('/profile');

    cy.findAllByText('M').first().should('be.visible');
  });

  it('links to the other screens', () => {
    signIn();
    mockApi();
    visit('/profile');

    cy.findByRole('link', {name: t('profile.edit')}).should('have.attr', 'href', '/profile/edit');
    cy.findByRole('link', {name: t('profile.notifications')}).should('have.attr', 'href', '/notification');
    cy.findByRole('link', {name: t('profile.plans')}).should('have.attr', 'href', '/assistant/trips');
    cy.findByRole('link', {name: t('profile.whatIs')}).should('have.attr', 'href', '/what-aloca');
    cy.findByRole('link', {name: t('profile.hotline')}).should('have.attr', 'href', 'tel:19001009');
  });

  it('only an admin sees the link to the admin panel', () => {
    signIn('user');
    mockApi();
    visit('/profile');

    cy.findByRole('heading', {name: 'Lan Nguyễn'}).should('be.visible');
    cy.findByRole('link', {name: t('profile.adminPanel')}).should('not.exist');
  });

  it('an admin can open the admin panel from here', () => {
    signIn('admin');
    mockApi(adminData);
    visit('/profile');

    cy.findByRole('link', {name: t('profile.adminPanel')}).click();

    cy.location('pathname').should('eq', '/admin/dashboard');
  });

  it('changes the language of the app', () => {
    signIn();
    mockApi();
    visit('/profile');
    cy.findByRole('button', {name: t('profile.logout')}).should('be.visible');

    // the language dropdown lists every language by its own name
    cy.findAllByRole('button', {name: t('common.language')}).first().click();
    cy.findByRole('listbox', {name: t('common.language')}).findByRole('button', {name: /English/}).click();

    cy.findByRole('button', {name: 'Sign out'}).should('be.visible');
  });

  it('logs out: clears the session and goes to the landing page', () => {
    signIn();
    mockApi();
    visit('/profile');

    cy.findByRole('button', {name: t('profile.logout')}).click();

    cy.location('pathname').should('eq', '/');
    cy.window().its('localStorage').invoke('getItem', 'user').should('be.null');
    // and the private pages are closed again
    visit('/home');
    cy.location('pathname').should('eq', '/');
  });
});

describe('profile statistics', () => {
  const me = (stats: Record<string, number>, extra: Record<string, unknown> = {}) => ({
    user: {id: 'me', fullname: 'Lan Nguyễn', experience: 40, isSelf: true, following: false, followersCount: stats.followers ?? 0, followingCount: stats.following ?? 0, stats, ...extra},
  });

  it('shows only the numbers that have data', () => {
    signIn();
    mockApi({'GET /user/me/profile': me({trips: 5, posts: 2, favorites: 0, followers: 7, following: 0})});
    visit('/profile');

    cy.findByTestId('stat-trips').should('contain.text', '5');
    cy.findByTestId('stat-posts').should('contain.text', '2');
    cy.findByTestId('followers-count').should('contain.text', '7');
    cy.findByTestId('stat-favorites').should('not.exist');
    cy.findByTestId('following-count').should('not.exist');
  });

  it('tells a new account that there is no activity yet', () => {
    signIn();
    mockApi({'GET /user/me/profile': me({trips: 0, posts: 0, favorites: 0, followers: 0, following: 0})});
    visit('/profile');

    cy.findByRole('heading', {name: 'Lan Nguyễn'}).should('be.visible');
    cy.findByTestId('stats-empty').should('be.visible');
  });
});
