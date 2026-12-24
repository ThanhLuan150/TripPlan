import {del, external, get, post, put, signIn, signInAdmin} from '../support/api';

// AI-010: AI Food & Menu Intelligence, over HTTP against the real backend, database and file storage (only the AI is a
// stub): upload a menu photo, read the dishes, check them against the preferences, ask, save, delete.
const PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const pngBytes = () => Uint8Array.from(atob(PNG_BASE64), c => c.charCodeAt(0));

const DEFAULTS = {enabled: true, hourlyLimit: 20, dailyLimit: 60, timeoutSeconds: 60, maxImageMb: 5, retentionDays: 30, preferredModel: ''};

const MENU = {
  readable: true,
  menuLanguage: 'vi',
  text: 'Phở bò 45.000đ',
  dishes: [
    {
      name: 'Phở bò',
      translatedName: '',
      description: 'tái, nạm',
      category: 'Món chính',
      cookingMethod: 'Ninh',
      price: {text: '45.000đ', amount: 45000, currency: 'VND'},
      // "nước mắm" is not printed: whatever the AI claims, it is only an estimate
      listedIngredients: [
        {name: 'bò', asWritten: 'bò', english: 'beef', flags: ['meat']},
        {name: 'nước mắm', asWritten: 'nước mắm', english: 'fish sauce', flags: ['fish']},
      ],
      inferredIngredients: [],
      uncertainties: ['Nước dùng nấu từ xương gì?', 'Món này hoàn toàn an toàn.'],
      confidence: 0.9,
    },
    {name: 'Đậu hũ', description: '', category: 'Món chay', price: null, listedIngredients: [], inferredIngredients: [], confidence: 0.4},
  ],
};

const ai = (reply: unknown) => external({ai: {text: JSON.stringify(reply)}});

interface Upload {
  status: number;
  body: any;
}

// multipart upload from the browser (cy.request cannot send files); data null = no file at all
const analyze = (token: string | undefined, data: Uint8Array | string | null = pngBytes()): Cypress.Chainable<Upload> =>
  cy.wrap(null, {log: false}).then(async () => {
    const form = new FormData();
    if (data !== null) {
      form.append('image', new Blob([data], {type: 'image/png'}), 'menu.png');
    }
    const res = await fetch(`${Cypress.config('baseUrl')}/food-intelligence/analyze`, {
      method: 'POST',
      headers: token ? {Authorization: `Bearer ${token}`} : {},
      body: form,
    });
    return {status: res.status, body: await res.json().catch(() => null)};
  });

const photo = (id: string, token: string) =>
  cy.wrap(null, {log: false}).then(async () => {
    const res = await fetch(`${Cypress.config('baseUrl')}/food-intelligence/analyses/${id}/image`, {headers: {Authorization: `Bearer ${token}`}});
    return {status: res.status, cache: res.headers.get('cache-control'), bytes: Array.from(new Uint8Array(await res.arrayBuffer()))};
  });

// a new account with one analysed menu
const analysed = (then: (token: string, body: any) => void) =>
  signIn().then(({token}) => {
    ai(MENU);
    analyze(token).then(res => {
      expect(res.status, 'analyze').to.eq(201);
      then(token, res.body);
    });
  });

describe('Food intelligence: upload and analysis', () => {
  it('reads the dishes of a photo and keeps the photo private', () => {
    analysed((token, body) => {
      const {id} = body.analysis;
      expect(body.analysis).to.include({status: 'completed', dishCount: 2, hasImage: true});
      expect(body.dishes.map((d: any) => d.name)).to.deep.eq(['Phở bò', 'Đậu hũ']);
      expect(body.dishes[0].price.amount).to.eq(45000);
      expect(body.dishes[1].price).to.eq(null);

      photo(id, token).then(file => {
        expect(file.status).to.eq(200);
        expect(file.cache).to.eq('private, no-store');
        expect(file.bytes).to.deep.eq(Array.from(pngBytes()));
      });
      get('/food-intelligence/analyses', token).then(res => expect(res.body.analyses.map((a: any) => a.id)).to.deep.eq([id]));
      signIn().then(other => {
        get(`/food-intelligence/analyses/${id}`, other.token).its('status').should('eq', 404);
        photo(id, other.token).its('status').should('eq', 404);
        get(`/food-intelligence/dishes/${body.dishes[0].id}`, other.token).its('status').should('eq', 404);
      });
      signInAdmin().then(admin => get(`/food-intelligence/analyses/${id}`, admin.token).its('status').should('eq', 404));
    });
  });

  it('never presents a guessed ingredient as printed, and promises no safety', () => {
    analysed((_token, body) => {
      const [pho, tofu] = body.dishes;
      expect(pho.listedIngredients.map((i: any) => i.name)).to.deep.eq(['bò']);
      expect(pho.inferredIngredients.map((i: any) => i.name)).to.deep.eq(['nước mắm']);
      expect(pho.uncertainties).to.deep.eq(['Nước dùng nấu từ xương gì?']);
      expect(pho.requiresConfirmation).to.eq(true);
      expect(tofu.compatibility.status).to.not.eq('safe');
    });
  });

  it('refuses a missing file and a file that is not an image', () => {
    signIn().then(({token}) => {
      analyze(undefined).its('status').should('eq', 401);
      analyze(token, null).then(res => {
        expect(res.status).to.eq(400);
        expect(res.body.code).to.eq('IMAGE_MISSING');
      });
      analyze(token, '<script>alert(1)</script>').then(res => {
        expect(res.status).to.eq(400);
        expect(res.body.code).to.eq('IMAGE_TYPE');
      });
    });
  });

  it('keeps no photo of a menu that cannot be read', () => {
    signIn().then(({token}) => {
      ai({readable: false});
      analyze(token).then(res => {
        expect(res.status).to.eq(422);
        expect(res.body.code).to.eq('MENU_UNREADABLE');
      });
      get('/food-intelligence/analyses', token).then(res => {
        expect(res.body.analyses[0]).to.include({status: 'failed', hasImage: false});
      });
    });
  });

  it('deletes the analysis with its photo', () => {
    analysed((token, body) => {
      const {id} = body.analysis;
      del(`/food-intelligence/analyses/${id}`, token).its('status').should('eq', 200);
      get(`/food-intelligence/analyses/${id}`, token).its('status').should('eq', 404);
      photo(id, token).its('status').should('eq', 404);
    });
  });
});

describe('Food intelligence: preferences, questions and saved dishes', () => {
  it('flags incompatible dishes after the preferences change', () => {
    analysed((token, body) => {
      put('/food-intelligence/preferences', token, {preferenceType: ['vegetarian'], excludedIngredients: ['fish']}).its('status').should('eq', 200);
      get(`/food-intelligence/analyses/${body.analysis.id}`, token).then(res => {
        const [pho, tofu] = res.body.dishes;
        expect(pho.compatibility.status).to.eq('conflict');
        expect(pho.compatibility.reasons.map((r: any) => r.source)).to.include('menu').and.to.include('inferred');
        expect(pho.alternatives.map((a: any) => a.id)).to.not.include(pho.id);
        expect(tofu.compatibility.status).to.not.eq('conflict');
      });
      put('/food-intelligence/preferences', token, {preferenceType: ['carnivore']}).its('body.code').should('eq', 'INVALID_PREFERENCES');
    });
  });

  it('answers a question about a dish, and hides an answer that promises safety', () => {
    analysed((token, body) => {
      const url = `/food-intelligence/dishes/${body.dishes[0].id}/questions`;
      ai({answer: 'Theo ước tính, nước dùng có thể có nước mắm. Hãy hỏi nhà hàng.'});
      post(url, token, {question: 'Có nước mắm không?'}).then(res => {
        expect(res.status).to.eq(201);
        expect(res.body.questions).to.have.length(1);
      });
      ai({answer: 'Món này hoàn toàn an toàn cho bạn.'});
      post(url, token, {question: 'Ăn được không?'}).its('body.code').should('eq', 'AI_INVALID_RESPONSE');
      get(`/food-intelligence/dishes/${body.dishes[0].id}`, token).its('body.questions').should('have.length', 1);
    });
  });

  it('keeps a saved dish after its analysis is deleted', () => {
    analysed((token, body) => {
      const dishId = body.dishes[0].id;
      post(`/food-intelligence/dishes/${dishId}/save`, token).its('status').should('eq', 201);
      post(`/food-intelligence/dishes/${dishId}/save`, token).its('status').should('eq', 201);
      del(`/food-intelligence/analyses/${body.analysis.id}`, token).its('status').should('eq', 200);
      get('/food-intelligence/saved-dishes', token).then(res => {
        expect(res.body.dishes.map((d: any) => d.name)).to.deep.eq(['Phở bò']);
        del(`/food-intelligence/saved-dishes/${res.body.dishes[0].id}`, token).its('status').should('eq', 200);
      });
      get('/food-intelligence/saved-dishes', token).its('body.dishes').should('have.length', 0);
    });
  });
});

describe('Food intelligence: admin', () => {
  // what an admin changes is global: leave the feature as it was
  afterEach(() => {
    signInAdmin().then(admin => put('/admin/food-intelligence/settings', admin.token, DEFAULTS).its('status').should('eq', 200));
  });

  it('shows totals only', () => {
    analysed((token, body) => {
      signInAdmin().then(admin => {
        get('/admin/food-intelligence', admin.token, {days: 7}).then(res => {
          expect(res.status).to.eq(200);
          expect(res.body.stats.requests.analyses).to.be.greaterThan(0);
          const all = JSON.stringify(res.body);
          expect(all).not.to.contain('Phở bò').and.not.to.contain(body.analysis.id);
        });
      });
      get('/admin/food-intelligence', token).its('status').should('eq', 403);
    });
  });

  it('limits the requests and can switch the feature off', () => {
    analysed(token => {
      signInAdmin().then(admin => {
        put('/admin/food-intelligence/settings', admin.token, {hourlyLimit: 1}).its('status').should('eq', 200);
        analyze(token).then(res => {
          expect(res.status).to.eq(429);
          expect(res.body.code).to.eq('FOOD_RATE_LIMITED');
        });
        put('/admin/food-intelligence/settings', admin.token, {enabled: false}).its('status').should('eq', 200);
        analyze(token).its('body.code').should('eq', 'FOOD_DISABLED');
      });
    });
  });
});
