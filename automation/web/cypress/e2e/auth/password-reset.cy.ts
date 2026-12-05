import {expectCall, expectNoCall, mockApi, reply, t, visit} from '../../support/helpers';

describe('forgot password', () => {
  it('needs an e-mail, and links back to sign-in', () => {
    mockApi();
    visit('/forgot-password');

    cy.findByRole('button', {name: t('auth.forgot.submit')}).click();

    cy.findByText(t('validation.emailRequired')).should('be.visible');
    cy.findByRole('link', {name: t('auth.backToLogin')}).should('have.attr', 'href', '/login');
  });

  it('e-mails a link and tells the user to check the inbox', () => {
    const calls = mockApi({'POST /auth/forgot-password': {message: 'ok'}});
    visit('/forgot-password');

    cy.get('#email').type('lan@x.vn');
    cy.findByRole('button', {name: t('auth.forgot.submit')}).click();

    cy.findByText(t('auth.forgot.checkTitle')).should('be.visible');
    cy.location('pathname').should('eq', '/forgot-password');
    expectCall(calls, 'POST', '/auth/forgot-password').its('body').should('deep.equal', {email: 'lan@x.vn'});
  });

  it('can send the link again', () => {
    const calls = mockApi({'POST /auth/forgot-password': {message: 'ok'}});
    visit('/forgot-password');

    cy.get('#email').type('lan@x.vn');
    cy.findByRole('button', {name: t('auth.forgot.submit')}).click();
    cy.findByRole('button', {name: t('auth.forgot.resend')}).click();

    expectCall(calls, 'POST', '/auth/forgot-password', 2);
  });

  it('explains an unknown e-mail', () => {
    mockApi({'POST /auth/forgot-password': reply(401, {message: 'The email is not exist'})});
    visit('/forgot-password');

    cy.get('#email').type('lan@x.vn');
    cy.findByRole('button', {name: t('auth.forgot.submit')}).click();

    cy.findByText(t('auth.forgot.failed')).should('be.visible');
  });
});

describe('new password', () => {
  const fill = (password = 'newpass1', confirm = password) => {
    cy.get('#password').type(password);
    cy.get('#confirmPassword').type(confirm);
    cy.findByRole('button', {name: t('auth.newPassword.submit')}).click();
  };

  it('without the token of the e-mailed link, asks for a new link', () => {
    const calls = mockApi();
    visit('/new-password');

    cy.findByText(t('auth.newPassword.invalidTitle')).should('be.visible');
    cy.get('a[href="/forgot-password"]').should('be.visible');
    expectNoCall(calls, 'POST');
  });

  it('lists the empty fields after Submit', () => {
    mockApi();
    visit('/new-password?token=abc123');

    cy.findByRole('button', {name: t('auth.newPassword.submit')}).click();

    cy.findByText(t('validation.passwordRequired')).should('be.visible');
    cy.findByText(t('validation.confirmRequired')).should('be.visible');
  });

  it('refuses different passwords', () => {
    mockApi();
    visit('/new-password?token=abc123');

    fill('newpass1', 'newpass2');

    cy.findByText(t('auth.newPassword.mismatch')).should('be.visible');
  });

  it('saves the new password with the link token and goes to sign-in', () => {
    const calls = mockApi({'POST /auth/reset-password': {message: 'ok'}});
    visit('/new-password?token=abc123');

    fill();

    cy.location('pathname').should('eq', '/login');
    expectCall(calls, 'POST', '/auth/reset-password')
      .its('body')
      .should('deep.equal', {token: 'abc123', password: 'newpass1', confirmPassword: 'newpass1'});
  });

  it('explains an expired or used link', () => {
    mockApi({'POST /auth/reset-password': reply(401, {message: 'The reset link is invalid or has expired'})});
    visit('/new-password?token=abc123');

    fill();

    cy.findByText(t('auth.newPassword.expired')).should('be.visible');
  });
});
