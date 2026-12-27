import {del, external, get, patch, post, prompts, put, signIn, signInAdmin} from '../support/api';

// AI-014: AI Landmark Recognition, over HTTP against the real backend, database and file storage (only the AI is a stub):
// upload a photo, read the candidates, ask, save, delete. Wikipedia is switched off so nothing reaches the network; the
// facts come from a source the admin approved.
const PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const pngBytes = () => Uint8Array.from(atob(PNG_BASE64), c => c.charCodeAt(0));
const BASE = '/landmark-recognition';

const DEFAULTS = {
  enabled: true,
  wikipediaEnabled: true,
  hourlyLimit: 15,
  dailyLimit: 50,
  timeoutSeconds: 60,
  maxImageMb: 5,
  retentionDays: 30,
  maxCandidates: 3,
  preferredModel: '',
};

interface Upload {
  status: number;
  body: any;
}

// multipart upload from the browser (cy.request cannot send files); data null = no file at all
const analyze = (token: string | undefined, data: Uint8Array | string | null = pngBytes()): Cypress.Chainable<Upload> =>
  cy.wrap(null, {log: false}).then(async () => {
    const form = new FormData();
    if (data !== null) {
      form.append('image', new Blob([data], {type: 'image/png'}), 'temple.png');
    }
    const res = await fetch(`${Cypress.config('baseUrl')}${BASE}/analyze`, {
      method: 'POST',
      headers: token ? {Authorization: `Bearer ${token}`} : {},
      body: form,
    });
    return {status: res.status, body: await res.json().catch(() => null)};
  });

const photo = (id: string, token: string) =>
  cy.wrap(null, {log: false}).then(async () => {
    const res = await fetch(`${Cypress.config('baseUrl')}${BASE}/${id}/image`, {headers: {Authorization: `Bearer ${token}`}});
    return {status: res.status, cache: res.headers.get('cache-control'), bytes: Array.from(new Uint8Array(await res.arrayBuffer()))};
  });

const json = (value: unknown) => ({text: JSON.stringify(value)});

let counter = 0;

// an approved source about a landmark of this test only: { name, sourceId }
const approved = (then: (name: string, sourceId: string) => void) => {
  const name = `Temple of Literature ${Date.now()}-${counter++}`;
  signInAdmin().then(({token}) => {
    post('/admin/landmarks/sources', token, {name: 'Heritage office', landmarks: [name], information: 'Built in 1070.'}).then(res => {
      expect(res.status, 'source').to.eq(200);
      then(name, res.body.source.id);
    });
  });
};

// what the AI answers to the two requests of one analysis: identify, then explain from the sources
const aiFinds = (name: string, sourceId: string) =>
  external({
    aiQueue: [
      json({
        candidates: [
          {name, englishName: name, location: 'Hanoi', confidence: 0.92, visualClues: 'Khue Van pavilion'},
          {name: 'One Pillar Pagoda', englishName: 'One Pillar Pagoda', location: 'Hanoi', confidence: 0.3, visualClues: ''},
        ],
      }),
      json({
        candidates: [
          {
            key: 'c0',
            historicalBackground: [
              {text: 'Built in 1070.', sourceIds: [sourceId]},
              {text: 'Made of gold.', sourceIds: ['invented']},
            ],
          },
        ],
      }),
    ],
  });

// a new account with one recognised photo
const recognised = (then: (token: string, body: any, sourceId: string) => void) =>
  approved((name, sourceId) => {
    signIn().then(({token}) => {
      aiFinds(name, sourceId);
      analyze(token).then(res => {
        expect(res.status, 'analyze').to.eq(201);
        then(token, res.body, sourceId);
      });
    });
  });

const settings = (changes: Record<string, unknown>) =>
  signInAdmin().then(({token}) => put('/admin/landmarks/settings', token, changes).its('status').should('eq', 200));

beforeEach(() => {
  external({reset: true});
  settings({...DEFAULTS, wikipediaEnabled: false});
});

after(() => {
  external({reset: true});
  settings(DEFAULTS);
});

describe('Landmark recognition: upload and analysis', () => {
  it('returns every candidate, states only sourced facts and keeps the photo private', () => {
    recognised((token, body, sourceId) => {
      const {id} = body.recognition;
      expect(body.recognition).to.include({status: 'completed', hasImage: true});
      expect(body.certain).to.eq(true);
      expect(body.candidates.map((c: any) => c.confidenceLevel)).to.deep.eq(['high', 'low']);
      expect(body.candidates[0].details.historicalBackground).to.deep.eq([{text: 'Built in 1070.', sourceIds: [sourceId]}]);
      expect(body.candidates[0].sourceReferences.map((s: any) => s.id)).to.deep.eq([sourceId]);
      expect(body.candidates[1].hasDetails).to.eq(false);

      photo(id, token).then(file => {
        expect(file.status).to.eq(200);
        expect(file.cache).to.eq('private, no-store');
        expect(file.bytes).to.deep.eq(Array.from(pngBytes()));
      });
      signIn().then(other => {
        get(`${BASE}/${id}`, other.token).its('status').should('eq', 404);
        photo(id, other.token).its('status').should('eq', 404);
        del(`${BASE}/${id}`, other.token).its('status').should('eq', 404);
      });
    });
  });

  it('claims nothing when the landmark is unknown', () => {
    signIn().then(({token}) => {
      external({ai: json({candidates: []})});
      analyze(token).then(res => {
        expect(res.status).to.eq(201);
        expect(res.body.recognition.status).to.eq('unknown');
        expect(res.body.certain).to.eq(false);
        expect(res.body.candidates).to.deep.eq([]);
      });
      prompts().should('have.length', 1);
    });
  });

  it('refuses a missing file, a file that is not an image and a visitor', () => {
    signIn().then(({token}) => {
      analyze(token, null).then(res => expect(res.body.code).to.eq('IMAGE_MISSING'));
      analyze(token, 'not an image').then(res => expect(res.body.code).to.eq('IMAGE_TYPE'));
      analyze(undefined).its('status').should('eq', 401);
      prompts().should('have.length', 0);
    });
  });

  it('keeps a failed request in the history without the photo', () => {
    signIn().then(({token}) => {
      external({ai: {text: 'not json'}});
      analyze(token).then(res => {
        expect(res.status).to.eq(502);
        expect(res.body.code).to.eq('AI_INVALID_RESPONSE');
      });
      get(`${BASE}/history`, token).then(res => {
        expect(res.body.recognitions).to.have.length(1);
        expect(res.body.recognitions[0]).to.include({status: 'failed', hasImage: false, errorCode: 'AI_INVALID_RESPONSE'});
      });
    });
  });
});

describe('Landmark recognition: details, questions, history and collection', () => {
  it('answers from the sources only', () => {
    recognised((token, body, sourceId) => {
      const {id} = body.recognition;
      const candidateId = body.candidates[0].id;

      external({ai: json({answer: 'In 1070.', sourceIds: [sourceId]})});
      post(`${BASE}/${id}/questions`, token, {question: 'When was it built?', candidateId}).then(res => {
        expect(res.status).to.eq(201);
        expect(res.body.turn).to.include({answer: 'In 1070.', grounded: true});
      });
      external({ai: json({answer: 'It cost a fortune.', sourceIds: []})});
      post(`${BASE}/${id}/questions`, token, {question: 'How much did it cost?', candidateId}).then(res => {
        expect(res.body.turn).to.include({answer: '', grounded: false});
      });
      get(`${BASE}/${id}`, token).then(res => expect(res.body.conversation).to.have.length(2));
    });
  });

  it('keeps a saved landmark after its recognition is deleted', () => {
    recognised((token, body) => {
      const {id} = body.recognition;
      post(`${BASE}/${id}/save`, token, {candidateId: body.candidates[0].id}).then(res => {
        expect(res.status).to.eq(201);
        const savedId = res.body.saved.id;

        get(`${BASE}/history`, token).then(list => expect(list.body.recognitions.map((r: any) => r.id)).to.deep.eq([id]));
        del(`${BASE}/${id}`, token).its('status').should('eq', 200);
        get(`${BASE}/${id}`, token).its('status').should('eq', 404);
        get(`${BASE}/history`, token).then(list => expect(list.body.recognitions).to.deep.eq([]));
        get(`${BASE}/saved`, token).then(list => expect(list.body.landmarks.map((l: any) => l.id)).to.deep.eq([savedId]));
        del(`${BASE}/saved/${savedId}`, token).its('status').should('eq', 200);
        get(`${BASE}/saved`, token).then(list => expect(list.body.landmarks).to.deep.eq([]));
      });
    });
  });

  it('stops backing statements when the admin revokes the source', () => {
    recognised((token, body, sourceId) => {
      signInAdmin().then(admin => {
        patch(`/admin/landmarks/sources/${sourceId}`, admin.token, {status: 'revoked'}).its('status').should('eq', 200);
        get(`${BASE}/${body.recognition.id}`, token).then(res => {
          expect(res.body.candidates[0].sourceReferences).to.deep.eq([]);
          expect(res.body.candidates[0].hasDetails).to.eq(false);
        });
      });
    });
  });
});

describe('Landmark recognition: admin controls', () => {
  it('limits the requests per hour and switches the feature off', () => {
    settings({hourlyLimit: 1});
    signIn().then(({token}) => {
      external({ai: json({candidates: []})});
      analyze(token).its('status').should('eq', 201);
      analyze(token).then(res => {
        expect(res.status).to.eq(429);
        expect(res.body.code).to.eq('LANDMARK_RATE_LIMITED');
      });
      settings({enabled: false});
      analyze(token).then(res => {
        expect(res.status).to.eq(503);
        expect(res.body.code).to.eq('LANDMARK_DISABLED');
      });
    });
  });

  it('shows the admin counts only, and only to an admin', () => {
    recognised(token => {
      get('/admin/landmarks', token).its('status').should('eq', 403);
      signInAdmin().then(admin => {
        get('/admin/landmarks', admin.token).then(res => {
          expect(res.status).to.eq(200);
          expect(res.body.stats.requests.analyses).to.be.at.least(1);
          expect(JSON.stringify(res.body)).to.not.contain('Temple of Literature');
        });
      });
    });
  });
});
