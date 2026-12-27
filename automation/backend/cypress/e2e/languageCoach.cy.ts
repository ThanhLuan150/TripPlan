import {del, external, get, patch, post, put, signIn, signInAdmin} from '../support/api';

// AI-013: the language coach over HTTP against the real backend and database (only the AI is a stub).
const BASE = '/language-coach';
const DEFAULTS = {enabled: true, hourlyLimit: 60, dailyLimit: 200, timeoutSeconds: 60, maxTurns: 20, preferredModel: ''};

const says = (extra: object = {}) =>
  external({ai: {text: JSON.stringify({reply: 'Good morning, your name please?', translation: 'Chào buổi sáng.', hint: 'My name is An.', ...extra})}});
const feedback = {
  comment: 'Good try.',
  grammar: [{original: 'I has', correction: 'I have', explanation: 'Use have.'}],
  vocabulary: [{term: 'booking', meaning: 'đặt phòng'}],
};
const start = (token: string) =>
  get(`${BASE}/scenarios`, token).then(res => {
    const scenario = res.body.scenarios.find((s: any) => s.category === 'hotel');
    says();
    return post(`${BASE}/sessions`, token, {scenarioId: scenario.id, targetLanguage: 'en', sourceLanguage: 'vi'});
  });

describe('Language coach', () => {
  after(() => {
    signInAdmin().then(({token}) => put('/admin/language-coach/settings', token, DEFAULTS));
  });

  it('starts, answers, completes and reviews a session', () => {
    signIn().then(({token}) => {
      get(`${BASE}/scenarios`, token).its('body.scenarios.length').should('be.gte', 8);
      start(token).then(res => {
        expect(res.status).to.eq(201);
        const url = `${BASE}/sessions/${res.body.session.id}`;
        post(`${url}/complete`, token).its('body.code').should('eq', 'NOTHING_TO_COMPLETE');

        says({reply: 'How many nights?', feedback});
        post(`${url}/messages`, token, {content: 'I has a booking.'}).then(turn => {
          expect(turn.status).to.eq(201);
          expect(turn.body.messages[0].feedback.grammar[0].correction).to.eq('I have');
          expect(turn.body.session.turnCount).to.eq(1);
        });
        post(`${url}/complete`, token).its('body.session.status').should('eq', 'completed');
        post(`${url}/messages`, token, {content: 'More'}).its('body.code').should('eq', 'SESSION_COMPLETED');

        get(url, token).its('body.session.messages').should('have.length', 3);
        get(`${BASE}/sessions`, token, {status: 'completed'}).its('body.total').should('eq', 1);
        get(`${BASE}/progress`, token).then(progress => {
          expect(progress.body).to.include({completedSessions: 1, streak: 1});
          expect(progress.body.vocabulary[0].term).to.eq('booking');
        });
      });
    });
  });

  it('keeps a session private and lets its owner delete it', () => {
    signIn().then(({token}) => {
      start(token).then(res => {
        const url = `${BASE}/sessions/${res.body.session.id}`;
        signIn().then(other => {
          get(url, other.token).its('status').should('eq', 404);
          del(url, other.token).its('status').should('eq', 404);
        });
        del(url, token).its('status').should('eq', 200);
        get(url, token).its('status').should('eq', 404);
      });
      get(`${BASE}/sessions`).its('status').should('eq', 401);
    });
  });

  it('lets only an admin manage scenarios and switch the coach off', () => {
    signInAdmin().then(admin => {
      post('/admin/language-coach/scenarios', admin.token, {
        name: `Pharmacy ${Date.now()}`,
        category: 'emergency',
        promptTemplate: 'You are a pharmacist helping a traveler.',
      }).then(res => {
        const url = `/admin/language-coach/scenarios/${res.body.scenario.id}`;
        patch(url, admin.token, {isActive: false}).its('body.scenario.isActive').should('eq', false);
        del(url, admin.token).its('status').should('eq', 200);
      });
      get('/admin/language-coach/scenarios', admin.token).then(res => {
        const builtIn = res.body.scenarios.find((s: any) => s.builtIn);
        del(`/admin/language-coach/scenarios/${builtIn.id}`, admin.token).its('body.code').should('eq', 'SCENARIO_BUILT_IN');
      });
      put('/admin/language-coach/settings', admin.token, {enabled: false});
      signIn().then(({token}) => {
        post(`${BASE}/sessions`, token, {}).its('body.code').should('eq', 'LANGUAGE_COACH_DISABLED');
        get('/admin/language-coach', token).its('status').should('eq', 403);
      });
      get('/admin/language-coach', admin.token).its('status').should('eq', 200);
      put('/admin/language-coach/settings', admin.token, {enabled: true});
    });
  });
});
