import {external, get, post, put, signIn, signInAdmin} from '../support/api';

// AI-011: the accessibility assistant over HTTP against the real backend and database (only the AI is a stub).
// Map data is switched off for the run, so nothing leaves the machine and only verified facts exist.
const DEFAULTS = {enabled: true, openDataEnabled: true, hourlyLimit: 20, dailyLimit: 60, timeoutSeconds: 60, cacheDays: 7, preferredModel: ''};
const AI = {summary: 'Step-free entrance is recorded.', requirements: [], custom: [], difficulties: []};

let counter = 0;

// an admin records a place with a ramp, from a verified source
const recorded = (then: (placeId: string, admin: string) => void) =>
  signInAdmin().then(({token}) => {
    const n = `${Date.now()}-${counter++}`;
    put('/admin/accessibility/settings', token, {openDataEnabled: false});
    post('/admin/accessibility/sources', token, {name: `City office ${n}`, url: 'https://example.org'}).then(source => {
      expect(source.status).to.eq(200);
      post('/admin/accessibility/destinations', token, {name: `Museum ${n}`, province: 'Đà Nẵng'}).then(place => {
        const {id} = place.body.destination;
        put(`/admin/accessibility/destinations/${id}/facts`, token, {
          facts: [{category: 'wheelchair', status: 'yes', note: 'Ramp', sourceId: source.body.source.id}],
        }).then(saved => {
          expect(saved.status).to.eq(200);
          then(id, token);
        });
      });
    });
  });

describe('Accessibility assistant', () => {
  after(() => {
    signInAdmin().then(({token}) => put('/admin/accessibility/settings', token, DEFAULTS));
  });

  it('keeps preferences private to their owner', () => {
    signIn().then(({token}) => {
      put('/accessibility/preferences', token, {requirements: ['wheelchair'], customRequirements: ['Benches']})
        .its('status')
        .should('eq', 200);
      get('/accessibility/preferences', token).its('body').should('deep.include', {requirements: ['wheelchair'], customRequirements: ['Benches']});
      signIn().then(other => get('/accessibility/preferences', other.token).its('body.requirements').should('have.length', 0));
      get('/accessibility/preferences').its('status').should('eq', 401);
    });
  });

  it('assesses a place from recorded facts only, and says what is missing', () => {
    recorded(id => {
      signIn().then(({token}) => {
        external({ai: {text: JSON.stringify(AI)}});
        post('/accessibility/assessments', token, {destinationId: id, requirements: ['wheelchair', 'quiet']}).then(res => {
          expect(res.status).to.eq(201);
          const status = Object.fromEntries(res.body.requirements.map((r: any) => [r.key, r.status]));
          expect(status).to.deep.eq({wheelchair: 'met', quiet: 'unknown'});
          expect(res.body.analysis.missing.map((m: any) => m.key)).to.include('quiet');
          get(`/accessibility/assessments/${res.body.id}`, token).its('status').should('eq', 200);
          signIn().then(other => get(`/accessibility/assessments/${res.body.id}`, other.token).its('status').should('eq', 404));
        });
      });
    });
  });

  it('claims nothing about a place nobody has information on', () => {
    signInAdmin().then(admin => put('/admin/accessibility/settings', admin.token, {openDataEnabled: false}));
    signIn().then(({token}) => {
      post('/accessibility/assessments', token, {name: `Unknown ${Date.now()}`, requirements: ['wheelchair']}).then(res => {
        expect(res.status).to.eq(201);
        expect(res.body).to.include({overall: 'unknown', confidence: 0, aiStatus: 'not_needed'});
      });
    });
  });

  it('compares places and rejects a single one', () => {
    recorded(first => {
      recorded(second => {
        signIn().then(({token}) => {
          put('/accessibility/preferences', token, {requirements: ['wheelchair'], customRequirements: []});
          external({ai: {text: JSON.stringify(AI)}});
          post('/accessibility/compare', token, {destinationIds: [first, second]}).then(res => {
            expect(res.status).to.eq(200);
            expect(res.body.assessments).to.have.length(2);
            expect(res.body.criteria[0].results).to.deep.eq(['met', 'met']);
          });
          post('/accessibility/compare', token, {destinationIds: [first]}).its('body.code').should('eq', 'INVALID_COMPARISON');
        });
      });
    });
  });

  it('is switched off by an admin, and counts without naming anyone', () => {
    signInAdmin().then(admin => {
      put('/admin/accessibility/settings', admin.token, {enabled: false});
      signIn().then(({token}) => {
        post('/accessibility/assessments', token, {name: 'Any', requirements: ['wheelchair']}).its('body.code').should('eq', 'ACCESSIBILITY_DISABLED');
        get('/admin/accessibility', token).its('status').should('eq', 403);
      });
      get('/admin/accessibility', admin.token).then(res => {
        expect(res.status).to.eq(200);
        expect(JSON.stringify(res.body)).not.to.contain('customRequirements');
      });
      put('/admin/accessibility/settings', admin.token, {enabled: true});
    });
  });
});
