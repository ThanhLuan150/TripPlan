import {adminData} from '../../support/admin';
import {expectCall, mockApi, RED_BORDER, reply, t, visit} from '../../support/helpers';

// Login form: Formik + Yup validation, the same error line and red border as
// every other form.
describe('login', () => {
  it('shows an error under each empty field, and the red border, after Submit', () => {
    mockApi();
    visit('/login');

    cy.findByRole('button', {name: t('auth.login.submit')}).click();

    cy.findByText(t('validation.usernameRequired')).should('be.visible');
    cy.findByText(t('validation.passwordRequired')).should('be.visible');
    cy.get('#username').should('have.css', 'border-top-color', RED_BORDER);
    cy.get('#password').should('have.css', 'border-top-color', RED_BORDER);
  });

  it('shows nothing for a field that was only passed through', () => {
    mockApi();
    visit('/login');

    cy.get('#username').focus();
    cy.get('#password').focus();
    cy.get('#username').focus();

    cy.findByText(t('validation.usernameRequired')).should('not.exist');
    cy.get('#username').should('not.have.css', 'border-top-color', RED_BORDER);
  });

  it('checks the length of the username when it is left, then clears the error', () => {
    mockApi();
    visit('/login');

    cy.get('#username').type('abc');
    cy.get('#password').focus();
    cy.findByText(t('validation.usernameMin')).should('be.visible');

    cy.get('#username').clear().type('traveler');
    cy.findByText(t('validation.usernameMin')).should('not.exist');
    cy.get('#username').should('not.have.css', 'border-top-color', RED_BORDER);
  });

  it('the eye button shows and hides the password', () => {
    mockApi();
    visit('/login');

    cy.get('#password').should('have.attr', 'type', 'password');
    cy.findByRole('button', {name: t('auth.showPassword')}).click();
    cy.get('#password').should('have.attr', 'type', 'text');
    cy.findByRole('button', {name: t('auth.hidePassword')}).click();
    cy.get('#password').should('have.attr', 'type', 'password');
  });

  it('signs in and opens the home page', () => {
    const calls = mockApi({
      'POST /auth/login': {accessToken: 'tok', data: {username: 'traveler', role: 'user'}},
    });
    visit('/login');

    cy.get('#username').type('traveler');
    cy.get('#password').type('secret1');
    cy.findByRole('button', {name: t('auth.login.submit')}).click();

    cy.location('pathname').should('eq', '/home');
    expectCall(calls, 'POST', '/auth/login').its('body').should('deep.equal', {username: 'traveler', password: 'secret1'});
    cy.window().its('localStorage').invoke('getItem', 'AccessToken').should('eq', 'tok');
  });

  it('offers the skippable preferences setup to an account without preferences, then goes home', () => {
    const none = {categories: [], travelStyles: [], cuisines: [], activities: [], destinationTypes: []};
    const empty = {preferences: {...none, notes: '', updatedAt: null, skipped: false}};
    const calls = mockApi({
      'POST /auth/login': {accessToken: 'tok', data: {username: 'traveler', role: 'user'}},
      'GET /user/preferences': empty,
      'POST /user/preferences/skip': {message: 'ok', preferences: {...empty.preferences, skipped: true}},
    });
    visit('/login');

    cy.get('#username').type('traveler');
    cy.get('#password').type('secret1');
    cy.findByRole('button', {name: t('auth.login.submit')}).click();

    cy.location('pathname').should('eq', '/profile/preferences');
    cy.findByText(t('profile.preferences.setupIntro')).should('be.visible');
    cy.findByRole('button', {name: t('profile.preferences.skip')}).click();

    expectCall(calls, 'POST', '/user/preferences/skip');
    cy.location('pathname').should('eq', '/home');
  });

  it('an admin lands in the admin panel', () => {
    mockApi({...adminData, 'POST /auth/login': {accessToken: 'tok', data: {username: 'boss', role: 'admin'}}});
    visit('/login');

    cy.get('#username').type('boss12');
    cy.get('#password').type('secret1');
    cy.findByRole('button', {name: t('auth.login.submit')}).click();

    cy.location('pathname').should('eq', '/admin/dashboard');
  });

  [
    ['wrong password', reply(401, {message: 'Wrong password'}), 'auth.login.wrongCredentials'],
    ['unknown user', reply(404, {message: 'Not found'}), 'auth.login.wrongCredentials'],
    ['server error', reply(500, {message: 'boom'}), 'auth.login.failed'],
  ].forEach(([label, response, message]) => {
    it(`explains a failed sign-in: ${label as string}`, () => {
      mockApi({'POST /auth/login': response});
      visit('/login');

      cy.get('#username').type('traveler');
      cy.get('#password').type('secret1');
      cy.findByRole('button', {name: t('auth.login.submit')}).click();

      cy.findByText(t(message as string)).should('be.visible');
      cy.location('pathname').should('eq', '/login');
    });
  });

  it('tells a suspended user why and until when', () => {
    mockApi({
      'POST /auth/login': reply(403, {message: 'The account has been suspended', code: 'ACCOUNT_SUSPENDED', reason: 'Spam links', until: '2099-01-01T10:00:00.000Z'}),
    });
    visit('/login');

    cy.get('#username').type('traveler');
    cy.get('#password').type('secret1');
    cy.findByRole('button', {name: t('auth.login.submit')}).click();

    cy.findByRole('alert').should('contain.text', t('auth.suspended.title')).and('contain.text', 'Spam links').and('contain.text', t('auth.suspended.kept'));
    cy.location('pathname').should('eq', '/login');
  });

  it('an indefinite suspension says it has no end date', () => {
    mockApi({'POST /auth/login': reply(403, {code: 'ACCOUNT_SUSPENDED', reason: '', until: null})});
    visit('/login');

    cy.get('#username').type('traveler');
    cy.get('#password').type('secret1');
    cy.findByRole('button', {name: t('auth.login.submit')}).click();

    cy.findByRole('alert').should('contain.text', t('auth.suspended.indefinite'));
  });

  it('links to the other auth pages', () => {
    mockApi();
    visit('/login');

    cy.findByRole('link', {name: t('auth.login.forgot')}).click();
    cy.location('pathname').should('eq', '/forgot-password');

    visit('/login');
    cy.findByRole('link', {name: t('auth.login.signUp')}).click();
    cy.location('pathname').should('eq', '/registration');
  });
});
