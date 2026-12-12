import {mockApi, signIn, t, visit} from '../../support/helpers';

const TYPES = ['updates', 'tips', 'promotions', 'likes', 'comments', 'replies', 'follows', 'mentions', 'interactions'];
const allOn = Object.fromEntries(TYPES.map(type => [type, true]));
const state = (preferences: Record<string, boolean> = allOn) => ({preferences, mandatory: ['system']});
const title = (type: string) => t(`profile.notificationPreferences.types.${type}.title`);

describe('notification settings', () => {
  beforeEach(() => {
    signIn();
  });

  it('shows every optional type on by default and the required notices as always on', () => {
    mockApi({'GET /user/notification-preferences': state()});
    visit('/profile/notification-preferences');

    for (const type of TYPES) {
      cy.findByRole('switch', {name: title(type)}).should('have.attr', 'aria-checked', 'true');
    }
    cy.findByText(t('profile.notificationPreferences.alwaysOn')).should('be.visible');
    cy.findAllByRole('switch').should('have.length', TYPES.length);
  });

  it('turns a type off and saves only that type', () => {
    const calls = mockApi({
      'GET /user/notification-preferences': state(),
      'PUT /user/notification-preferences': {message: 'ok', ...state({...allOn, tips: false})},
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

  it('switches community activity notifications one by one (COMMUNITY-010)', () => {
    const calls = mockApi({
      'GET /user/notification-preferences': state(),
      'PUT /user/notification-preferences': {message: 'ok', ...state({...allOn, mentions: false})},
    });
    visit('/profile/notification-preferences');

    cy.findByText(t('profile.notificationPreferences.activity')).should('be.visible');
    cy.findByRole('switch', {name: title('mentions')}).click();

    cy.findByRole('switch', {name: title('mentions')}).should('have.attr', 'aria-checked', 'false');
    cy.findByRole('switch', {name: title('likes')}).should('have.attr', 'aria-checked', 'true');
    cy.wrap(calls).should(list => {
      expect(list.find(call => call.method === 'PUT')?.body).to.deep.eq({mentions: false});
    });
  });

  it('is reachable from the notifications screen', () => {
    mockApi({'GET /announcements': [], 'GET /user/notification-preferences': state()});
    visit('/notification');

    cy.findByRole('link', {name: t('profile.notificationPreferences.link')}).click();

    cy.location('pathname').should('eq', '/profile/notification-preferences');
  });
});
