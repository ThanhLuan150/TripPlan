import {del, external, get, patch, post, put, signIn, signInAdmin} from '../support/api';

// AI-012: the cultural assistant over HTTP against the real backend and database (only the AI is a stub).
const BASE = '/cultural-intelligence';
const DEFAULTS = {enabled: true, showUnsourced: true, blockedTerms: [], hourlyLimit: 20, dailyLimit: 60, timeoutSeconds: 60, cacheDays: 30, preferredModel: ''};

const guideAi = (sourceId: string) =>
  JSON.stringify({
    overview: 'Calm and polite.',
    categories: [
      {
        key: 'dress',
        items: [
          {text: 'Cover shoulders in temples.', type: 'law', sourceIds: [sourceId]},
          {text: 'Shorts are fined.', type: 'law', sourceIds: []},
        ],
      },
    ],
    scenarios: [],
    mistakes: [],
    personal: [],
  });

// an admin approves an official source; its id is what the stubbed AI cites
const approved = (then: (sourceId: string, admin: string) => void) =>
  signInAdmin().then(({token}) => {
    post('/admin/cultural/sources', token, {
      name: `Tourism office ${Date.now()}`,
      url: 'https://example.org',
      kind: 'official',
      countryCode: 'VN',
      information: 'Shoulders must be covered in temples.',
    }).then(res => {
      expect(res.status).to.eq(200);
      then(res.body.source.id, token);
    });
  });

describe('Cultural intelligence', () => {
  after(() => {
    signInAdmin().then(({token}) => put('/admin/cultural/settings', token, DEFAULTS));
  });

  it('generates a guide with attributed sources, saves it and keeps it private', () => {
    approved((sourceId, admin) => {
      signIn().then(({token}) => {
        external({ai: {text: guideAi(sourceId)}});
        post(`${BASE}/guides/generate`, token, {destination: `Hue ${Date.now()}`, language: 'en'}).then(res => {
          expect(res.status).to.eq(201);
          const [backed, claimed] = res.body.content.categories[0].items;
          expect(backed).to.include({type: 'law', basis: 'official'});
          // a rule no official source states is not presented as law
          expect(claimed).to.include({type: 'recommendation', basis: 'ai', verifyLocally: true});
          expect(res.body.sourceReferences.map((s: any) => s.id)).to.deep.eq([sourceId]);

          const url = `${BASE}/guides/${res.body.id}`;
          patch(url, token, {saved: true}).its('body.saved').should('eq', true);
          get(`${BASE}/guides`, token, {saved: 'true'}).its('body.guides').should('have.length', 1);
          signIn().then(other => get(url, other.token).its('status').should('eq', 404));

          // revoking the source takes its backing away at the next read
          patch(`/admin/cultural/sources/${sourceId}`, admin, {status: 'revoked'}).its('status').should('eq', 200);
          get(url, token).its('body.content.categories.0.items.0').should('include', {type: 'recommendation', basis: 'ai'});

          del(url, token).its('status').should('eq', 200);
          get(url, token).its('status').should('eq', 404);
        });
      });
    });
  });

  it('answers a question, keeps the history private and lets its owner delete it', () => {
    signIn().then(({token}) => {
      external({ai: {text: JSON.stringify({answer: 'Tipping is optional.', items: []})}});
      post(`${BASE}/questions`, token, {destination: 'Hue', question: 'Is tipping expected?', language: 'en'}).then(res => {
        expect(res.status).to.eq(201);
        get(`${BASE}/history`, token).its('body.total').should('eq', 1);
        signIn().then(other => {
          get(`${BASE}/history`, other.token).its('body.total').should('eq', 0);
          del(`${BASE}/history/${res.body.id}`, other.token).its('status').should('eq', 404);
        });
        del(`${BASE}/history/${res.body.id}`, token).its('status').should('eq', 200);
      });
      get(`${BASE}/history`).its('status').should('eq', 401);
    });
  });

  it('is switched off by an admin, and nobody else reaches the admin side', () => {
    signInAdmin().then(admin => {
      put('/admin/cultural/settings', admin.token, {enabled: false});
      signIn().then(({token}) => {
        post(`${BASE}/guides/generate`, token, {destination: 'Hue'}).its('body.code').should('eq', 'CULTURAL_DISABLED');
        get('/admin/cultural', token).its('status').should('eq', 403);
      });
      get('/admin/cultural', admin.token).its('status').should('eq', 200);
      put('/admin/cultural/settings', admin.token, {enabled: true});
    });
  });
});
