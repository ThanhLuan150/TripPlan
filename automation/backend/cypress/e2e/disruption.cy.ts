import {external, get, post, prompts, put, saveTrip, signIn, signInAdmin} from '../support/api';

// AI-009: the Travel Disruption Recovery Assistant, over HTTP against the real backend and the real database (only the
// AI is a stub): report an event, analyse it, compare recovery scenarios, apply ONE after a confirmation, undo it.
const DEFAULTS = {enabled: true, hourlyLimit: 10, dailyLimit: 40, timeoutSeconds: 40};

const disruptions = (tripId: string) => `/trips/${tripId}/disruptions`;
const one = (id: string, rest = '') => `/disruptions/${id}${rest}`;

const REPORT = {category: 'flight', description: 'Chuyến bay trễ 4 tiếng', expectedDelayMinutes: 240};

const ai = (reply: unknown) => external({ai: {text: JSON.stringify(reply)}});

const ANALYSIS = {
  summary: 'Chuyến bay trễ nên buổi đầu tiên bị ảnh hưởng.',
  affected: [{ref: 'D1.A1', impact: 'blocked', explanation: 'Đến muộn'}, {ref: 'D9.A9', impact: 'blocked', explanation: 'Không có thật'}],
  dependencies: [],
  conflicts: ['Buổi tối bị dồn lịch'],
  remainingTime: 'Còn 2 ngày',
  verify: ['Giờ bay mới'],
};

const scenario = (kind: string, changes: unknown[], over: Record<string, unknown> = {}) => ({
  scenario: kind,
  title: `Phương án ${kind}`,
  impactSummary: 'Lịch nhẹ hơn',
  changes,
  timeImpactMinutes: -60,
  pros: ['Đỡ vội'],
  cons: ['Đổi lịch'],
  verify: ['Giờ mở cửa'],
  ...over,
});
const OPTIONS = {
  scenarios: [
    scenario('move', [{type: 'move', ref: 'D1.A1', toDay: 'D2'}]),
    scenario('skip', [{type: 'skip', ref: 'D1.A1'}]),
    // a place that is not in the trip: this one must be dropped
    scenario('replace', [{type: 'replace', ref: 'D7.A1', name: 'Nơi lạ', summary: 'Không có', points: 20}]),
  ],
};

// the names of the places of each day, as the app reads the trip
const placesOf = (tripId: string, token: string) =>
  get(`/trip-plan/get-trip/${tripId}`, token).then(res =>
    (res.body.tripDatas.dataTripDays as {challenges: {_id: string}[]}[]).map(day => day.challenges.map(c => c._id)),
  );

type Person = {user: {id: string; username: string}; token: string};

// a trip with one place on day 1, and a disruption reported about it
const reported = (then: (owner: Person, tripId: string, id: string, chaId: string) => void) => {
  signIn({fullname: 'Chủ Nhà'}).then(owner => {
    saveTrip(owner.token, 'Chuyến Đà Nẵng').then(({tripId, chaId}) => {
      post(disruptions(tripId), owner.token, {...REPORT, affectedActivityIds: [chaId]}).then(res => {
        expect(res.status).to.eq(201);
        then(owner, tripId, res.body.disruption.id as string, chaId);
      });
    });
  });
};

// ...then analysed and with its scenarios
const withOptions = (then: (owner: Person, tripId: string, id: string, chaId: string, suggestions: any[]) => void) =>
  reported((owner, tripId, id, chaId) => {
    ai(ANALYSIS);
    post(one(id, '/analyze'), owner.token).its('status').should('eq', 200);
    ai(OPTIONS);
    post(one(id, '/recovery-options'), owner.token).then(res => {
      expect(res.status).to.eq(200);
      then(owner, tripId, id, chaId, res.body.suggestions);
    });
  });

const suggestionOf = (suggestions: any[], kind: string) => suggestions.find(s => s.scenario === kind).id as string;

describe('Disruption recovery: report', () => {
  it('keeps a report as the user\'s own claim, and lists it for the trip', () => {
    reported((owner, tripId, id, chaId) => {
      get(one(id), owner.token).then(res => {
        expect(res.status).to.eq(200);
        expect(res.body.disruption).to.include({category: 'flight', status: 'reported', source: 'user_reported', date: '2026-12-01', expectedDelayMinutes: 240, reportedBy: 'Chủ Nhà'});
        expect(res.body.disruption.affectedActivityIds).to.deep.eq([chaId]);
        expect(res.body.suggestions).to.have.length(0);
        expect(res.body.canEdit).to.eq(true);
      });
      get(disruptions(tripId), owner.token).then(res => {
        expect(res.body.disruptions.map((d: any) => d.id)).to.deep.eq([id]);
      });
    });
  });

  it('refuses an incomplete report and an activity of another trip', () => {
    signIn().then(({token}) => {
      saveTrip(token).then(({tripId}) => {
        saveTrip(token).then(({chaId: other}) => {
          post(disruptions(tripId), token, {...REPORT, category: 'ufo'}).its('body.code').should('eq', 'INVALID_CATEGORY');
          post(disruptions(tripId), token, {...REPORT, description: '  '}).its('body.code').should('eq', 'INVALID_DESCRIPTION');
          post(disruptions(tripId), token, {...REPORT, affectedActivityIds: [other]}).its('body.code').should('eq', 'INVALID_ACTIVITY');
          post(disruptions(tripId), token, {...REPORT, date: '2027-01-01'}).its('body.code').should('eq', 'DATE_NOT_IN_TRIP');
          post(disruptions(tripId), token, {...REPORT, expectedDelayMinutes: -5}).its('body.code').should('eq', 'INVALID_DELAY');
          get(disruptions(tripId), token).its('body.disruptions').should('have.length', 0);
        });
      });
    });
  });

  it('is hidden from strangers and admins, and signing in is needed', () => {
    reported((owner, tripId, id) => {
      signIn().then(stranger => {
        get(one(id), stranger.token).its('status').should('eq', 404);
        post(one(id, '/analyze'), stranger.token).its('status').should('eq', 404);
        get(disruptions(tripId), stranger.token).its('status').should('eq', 404);
      });
      signInAdmin().then(admin => get(one(id), admin.token).its('status').should('eq', 404));
      get(one(id)).its('status').should('eq', 401);
    });
  });
});

describe('Disruption recovery: analyze and preview', () => {
  it('explains the impact from the real itinerary, drops invented places and changes nothing', () => {
    reported((owner, tripId, id, chaId) => {
      ai(ANALYSIS);
      post(one(id, '/analyze'), owner.token).then(res => {
        expect(res.status).to.eq(200);
        expect(res.body.disruption.status).to.eq('analyzed');
        const {analysis} = res.body.disruption;
        expect(analysis.affected.map((a: any) => [a.activityId, a.name, a.impact])).to.deep.eq([[chaId, 'Cầu Rồng', 'blocked']]);
        expect(analysis.remainingDays).to.eq(2);
      });
      prompts().then(sent => expect(sent.at(-1)).to.contain('Chuyến bay trễ 4 tiếng').and.to.contain('D1.A1'));
      placesOf(tripId, owner.token).should('deep.equal', [[chaId], []]);
    });
  });

  it('offers only scenarios that can be applied, each with a preview, and still changes nothing', () => {
    withOptions((owner, tripId, _id, chaId, suggestions) => {
      expect(suggestions.map(s => s.scenario).sort()).to.deep.eq(['move', 'skip']);
      for (const item of suggestions) {
        expect(item).to.include({applicable: true, stale: false, status: 'proposed', additionalCost: null});
        expect(item.preview[0].before).to.not.be.undefined;
      }
      placesOf(tripId, owner.token).should('deep.equal', [[chaId], []]);
    });
  });

  it('needs the analysis first, and answers 502 when the AI fails, keeping the report', () => {
    reported((owner, _tripId, id) => {
      post(one(id, '/recovery-options'), owner.token).then(res => {
        expect(res.status).to.eq(409);
        expect(res.body.code).to.eq('NOT_ANALYZED');
      });
      external({ai: {}});
      post(one(id, '/analyze'), owner.token).its('status').should('eq', 502);
      external({ai: {text: 'not json'}});
      post(one(id, '/analyze'), owner.token).its('body.code').should('eq', 'AI_INVALID_RESPONSE');
      get(one(id), owner.token).its('body.disruption.status').should('eq', 'reported');
    });
  });
});

describe('Disruption recovery: apply and undo', () => {
  it('applies only with a confirmation, keeps the original in the history and undoes it', () => {
    withOptions((owner, tripId, id, chaId, suggestions) => {
      const suggestionId = suggestionOf(suggestions, 'move');

      post(one(id, '/apply'), owner.token, {suggestionId}).then(res => {
        expect(res.status).to.eq(400);
        expect(res.body.code).to.eq('CONFIRMATION_REQUIRED');
      });
      placesOf(tripId, owner.token).should('deep.equal', [[chaId], []]);

      post(one(id, '/apply'), owner.token, {suggestionId, confirm: true}).then(res => {
        expect(res.status).to.eq(200);
        expect(res.body.disruption.status).to.eq('applied');
        expect(res.body.history).to.have.length(1);
        expect(res.body.history[0].days.map((d: any) => [d.before.length, d.after.length])).to.deep.eq([[1, 0], [0, 1]]);
      });
      placesOf(tripId, owner.token).should('deep.equal', [[], [chaId]]);
      post(one(id, '/apply'), owner.token, {suggestionId, confirm: true}).its('body.code').should('eq', 'ALREADY_APPLIED');
      post(one(id, '/analyze'), owner.token).its('body.code').should('eq', 'ALREADY_APPLIED');

      post(one(id, '/undo'), owner.token, {}).its('body.code').should('eq', 'CONFIRMATION_REQUIRED');
      post(one(id, '/undo'), owner.token, {confirm: true}).then(res => {
        expect(res.status).to.eq(200);
        expect(res.body.disruption.status).to.eq('undone');
        expect(res.body.history[0].undoneAt).to.not.eq(null);
      });
      placesOf(tripId, owner.token).should('deep.equal', [[chaId], []]);
      post(one(id, '/undo'), owner.token, {confirm: true}).its('body.code').should('eq', 'NOTHING_TO_UNDO');

      get(`/trip-plan/${tripId}/history`, owner.token).then(res => {
        const actions = res.body.items.map((item: any) => item.action);
        expect(actions).to.include('applyRecovery').and.to.include('undoRecovery');
      });
    });
  });

  it('brings a skipped place back on undo', () => {
    withOptions((owner, tripId, id, chaId, suggestions) => {
      post(one(id, '/apply'), owner.token, {suggestionId: suggestionOf(suggestions, 'skip'), confirm: true}).its('status').should('eq', 200);
      placesOf(tripId, owner.token).should('deep.equal', [[], []]);
      post(one(id, '/undo'), owner.token, {confirm: true}).its('status').should('eq', 200);
      placesOf(tripId, owner.token).should('deep.equal', [[chaId], []]);
    });
  });

  it('refuses options made for an itinerary that changed since', () => {
    withOptions((owner, tripId, id, _chaId, suggestions) => {
      get(`/trip-plan/get-trip/${tripId}`, owner.token).then(trip => {
        const dayId = trip.body.tripDatas.dataTripDays[1]._id;
        post(`/trip-plan/${tripId}/places`, owner.token, {name: 'Bà Nà Hills', dayId}).its('status').should('eq', 201);
      });
      post(one(id, '/apply'), owner.token, {suggestionId: suggestionOf(suggestions, 'move'), confirm: true}).then(res => {
        expect(res.status).to.eq(409);
        expect(res.body.code).to.eq('ITINERARY_CHANGED');
      });
      get(one(id), owner.token).then(res => {
        expect(res.body.suggestions.every((s: any) => s.stale && !s.applicable)).to.eq(true);
        expect(res.body.history).to.have.length(0);
      });
    });
  });
});

describe('Disruption recovery: admin', () => {
  // what an admin changes is global: leave the assistant as it was
  afterEach(() => {
    signInAdmin().then(admin => put('/admin/disruptions/settings', admin.token, DEFAULTS).its('status').should('eq', 200));
  });

  it('shows totals only, never what somebody wrote', () => {
    reported((_owner, _tripId, id) => {
      signInAdmin().then(admin => {
        get('/admin/disruptions', admin.token, {days: 7}).then(res => {
          expect(res.status).to.eq(200);
          expect(res.body.stats.disruptions).to.be.greaterThan(0);
          expect(res.body.categories.map((c: any) => c.category)).to.include('flight');
          const all = JSON.stringify(res.body);
          expect(all).not.to.contain('Chuyến bay trễ 4 tiếng').and.not.to.contain('Cầu Rồng').and.not.to.contain(id);
        });
      });
    });
    signIn().then(({token}) => get('/admin/disruptions', token).its('status').should('eq', 403));
  });

  it('limits the AI requests per hour and can switch the assistant off', () => {
    reported((owner, _tripId, id) => {
      signInAdmin().then(admin => {
        put('/admin/disruptions/settings', admin.token, {hourlyLimit: 1}).its('status').should('eq', 200);
        ai(ANALYSIS);
        post(one(id, '/analyze'), owner.token).its('status').should('eq', 200);
        post(one(id, '/analyze'), owner.token).then(res => {
          expect(res.status).to.eq(429);
          expect(res.body.code).to.eq('DISRUPTION_RATE_LIMITED');
        });
        put('/admin/disruptions/settings', admin.token, {enabled: false}).its('status').should('eq', 200);
        post(one(id, '/analyze'), owner.token).its('body.code').should('eq', 'DISRUPTION_DISABLED');
      });
    });
  });
});
