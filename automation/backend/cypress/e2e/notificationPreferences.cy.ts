import {get, put, signIn} from '../support/api';

const url = '/user/notification-preferences';
const TYPES = ['updates', 'tips', 'promotions', 'likes', 'comments', 'replies', 'follows', 'mentions', 'interactions'];
const allOn = Object.fromEntries(TYPES.map(type => [type, true]));

describe('Notification preferences', () => {
  it('requires sign-in', () => {
    get(url).its('status').should('eq', 401);
    put(url, undefined, {tips: false}).its('status').should('eq', 401);
  });

  it('gives a new account the defaults: every optional type on, "system" required', () => {
    signIn().then(({token}) => {
      get(url, token).then(res => {
        expect(res.status).to.eq(200);
        expect(res.body.preferences).to.deep.eq(allOn);
        expect(res.body.mandatory).to.deep.eq(['system']);
      });
    });
  });

  it('turns each optional type off and on, and keeps the choice', () => {
    signIn().then(({token}) => {
      for (const type of TYPES) {
        put(url, token, {[type]: false}).then(res => {
          expect(res.status).to.eq(200);
          expect(res.body.preferences[type]).to.eq(false);
        });
        get(url, token).its('body.preferences').its(type).should('eq', false);
        put(url, token, {[type]: true}).its('body.preferences').should('deep.eq', allOn);
      }
    });
  });

  it('does not let the required system notifications be turned off, and rejects bad input', () => {
    signIn().then(({token}) => {
      for (const body of [{}, {system: false}, {tips: 'no'}, {push: true}]) {
        put(url, token, body).its('status').should('eq', 400);
      }
      get(url, token).its('body.preferences').should('deep.eq', allOn);
    });
  });

  it('applies the preferences to the notifications list', () => {
    signIn().then(({token}) => {
      put(url, token, {updates: false, tips: false, promotions: false}).its('status').should('eq', 200);
      get('/announcements', token).then(res => {
        expect(res.status).to.eq(200);
        // only required (system) notifications remain
        (res.body as {category: string}[]).forEach(item => expect(item.category).to.eq('system'));
      });
      put(url, token, allOn);
    });
  });
});
