import {mockApi, signIn, t, visit} from '../../support/helpers';

const state = (preferences = {updates: true, tips: true, promotions: true}) => ({preferences, mandatory: ['system']});
const title = (type: string) => t(`profile.notificationPreferences.types.${type}.title`);

describe('notification settings', () => {
  beforeEach(() => {
    signIn();
  });

  it('shows every optional type on by default and the required notices as always on', () => {
    mockApi({'GET /user/notification-preferences': state()});
    visit('/profile/notification-preferences');

    for (const type of ['updates', 'tips', 'promotions']) {
      cy.findByRole('switch', {name: title(type)}).should('have.attr', 'aria-checked', 'true');
    }
    cy.findByText(t('profile.notificationPreferences.alwaysOn')).should('be.visible');
    cy.findAllByRole('switch').should('have.length', 3);
  });

  it('turns a type off and saves only that type', () => {
    const calls = mockApi({
      'GET /user/notification-preferences': state(),
      'PUT /user/notification-preferences': {message: 'ok', ...state({updates: true, tips: false, promotions: true})},
    });
    visit('/profile/notification-preferences');

    cy.findByRole('switch', {name: title('tips')}).click();

    cy.findByRole('switch', {name: title('tips')}).should('have.attr', 'aria-checked', 'false');
    cy.findByText(t('profile.notificationPreferences.saved')).should('be.visible');
    cy.wrap(calls).should(list => {
      const put = list.find(call => call.method === 'PUT');
      expect(put?.body).to.deep.eq({tips: false});
    });
  });

  it('is reachable from the notifications screen', () => {
    mockApi({'GET /announcements': [], 'GET /user/notification-preferences': state()});
    visit('/notification');

    cy.findByRole('link', {name: t('profile.notificationPreferences.link')}).click();

    cy.location('pathname').should('eq', '/profile/notification-preferences');
  });
});
