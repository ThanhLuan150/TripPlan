import {chats, del, external, get, patch, post, prompts, put, saveTrip, signIn, signInAdmin} from '../support/api';

// AI-008: the Live Travel Copilot, over HTTP against the real backend and the real database (only the AI is a stub):
// a chat about ONE trip, what the AI is given and how its answer is checked, who may open a conversation, what happens
// when the AI fails, the quota an admin sets, and what the admin can and cannot see.
const MISSING = '64b0000000000000000000ff';
const TODAY = '2026-12-01';
const DEFAULTS = {enabled: true, hourlyLimit: 30, dailyLimit: 150, timeoutSeconds: 25, preferredModel: ''};
const USER_PERMISSIONS = ['planTrips', 'chatAi', 'completeChallenges', 'viewRanking', 'deleteOwnAccount'];

type Person = {user: {id: string; username: string}; token: string};

const conversations = (rest = '') => `/travel-assistant/conversations${rest}`;
const open = (token: string | undefined, tripPlanId: unknown, extra: Record<string, unknown> = {}) =>
  post(conversations(), token, {tripPlanId, ...extra});
const ask = (token: string | undefined, id: string, message: unknown = 'Tối nay làm gì?', extra: Record<string, unknown> = {}) =>
  post(conversations(`/${id}/messages`), token, {message, today: TODAY, ...extra});

// the answer of the AI stub: a JSON object, as the Copilot asks for
const answer = (over: Record<string, unknown> = {}) => ({
  answer: 'Bạn nên đi dạo Cầu Rồng trước khi trời tối.',
  recommendations: [{title: 'Dạo Cầu Rồng', why: 'Có trong ngày 1 của bạn', ref: 'D1.A1', alternative: false}],
  references: ['D1.A1', 'D1'],
  assumptions: ['Dạo quanh cầu thường mất khoảng 1 giờ'],
  ...over,
});
const ai = (reply: unknown) => external({ai: {text: JSON.stringify(reply)}});

// a trip owned by a person, with a conversation about it
const chat = (then: (owner: Person, tripId: string, conversationId: string, chaId: string) => void, extra: Record<string, unknown> = {}) => {
  signIn({fullname: 'Chủ Nhà'}).then(owner => {
    saveTrip(owner.token, 'Chuyến Đà Nẵng').then(({tripId, chaId}) => {
      open(owner.token, tripId, extra).then(res => {
        expect(res.status).to.eq(201);
        then(owner, tripId, res.body.conversation.id as string, chaId);
      });
    });
  });
};

// the owner invites a person and the person accepts
const join = (owner: Person, person: Person, tripId: string, role: string) =>
  post(`/trip-plan/${tripId}/invitations`, owner.token, {identifier: person.user.username, role}).then(res => {
    expect(res.status).to.eq(201);
    return post(`/trip-plan/invitations/${res.body.invitation.id}/accept`, person.token).its('status').should('eq', 200);
  });

// what an admin changes is global: every test leaves the Copilot as it found it (the role is given back without checking
// the answer: it is a 409 when nothing had changed)
const restore = () =>
  signInAdmin().then(admin => {
    put('/admin/travel-assistant/settings', admin.token, DEFAULTS).its('status').should('eq', 200);
    put('/admin/roles/user/permissions', admin.token, {permissions: USER_PERMISSIONS, confirm: true});
  });

describe('Travel Copilot: conversations', () => {
  it('creates, lists, opens, renames and deletes a conversation about a trip', () => {
    signIn().then(({token}) => {
      saveTrip(token, 'Chuyến Đà Nẵng').then(({tripId}) => {
        open(token, tripId).then(res => {
          expect(res.status).to.eq(201);
          expect(res.body.conversation).to.include({tripPlanId: tripId, title: '', messageCount: 0, selectedDate: null, tripAccessible: true});
          expect(res.body.conversation.trip).to.deep.include({id: tripId, name: 'Chuyến Đà Nẵng'});
          const id = res.body.conversation.id as string;

          ai(answer());
          ask(token, id, '  Tối nay nên làm gì?  ').then(sent => {
            expect(sent.status).to.eq(201);
            // the conversation is named after the first question
            expect(sent.body.conversation).to.include({title: 'Tối nay nên làm gì?', messageCount: 2});
            expect(sent.body.userMessage).to.include({role: 'user', content: 'Tối nay nên làm gì?'});
            expect(sent.body.assistantMessage).to.include({role: 'assistant', content: 'Bạn nên đi dạo Cầu Rồng trước khi trời tối.'});
          });

          get(conversations(), token).then(list => {
            expect(list.body.conversations.map((c: any) => c.id)).to.deep.eq([id]);
            expect(list.body.conversations[0]).to.include({messageCount: 2, title: 'Tối nay nên làm gì?'});
          });
          get(conversations(`/${id}`), token).then(opened => {
            expect(opened.status).to.eq(200);
            expect(opened.body.messages.map((m: any) => m.role)).to.deep.eq(['user', 'assistant']);
          });

          patch(conversations(`/${id}`), token, {title: '  Ngày đầu  '}).then(renamed => {
            expect(renamed.status).to.eq(200);
            expect(renamed.body.conversation.title).to.eq('Ngày đầu');
          });
          patch(conversations(`/${id}`), token, {title: '   '}).its('status').should('eq', 400);
          patch(conversations(`/${id}`), token, {title: 'x'.repeat(121)}).its('status').should('eq', 400);
          get(conversations(`/${id}`), token).its('body.conversation.title').should('eq', 'Ngày đầu');

          del(conversations(`/${id}`), token).its('status').should('eq', 200);
          get(conversations(`/${id}`), token).its('status').should('eq', 404);
          get(conversations(), token).its('body.conversations').should('have.length', 0);
        });
      });
    });
  });

  it('lists only the conversations of the trip that is asked for', () => {
    signIn().then(({token}) => {
      saveTrip(token, 'Một').then(({tripId: first}) => {
        saveTrip(token, 'Hai').then(({tripId: second}) => {
          open(token, first).its('body.conversation.id').then(a => {
            open(token, second).its('body.conversation.id').then(b => {
              get(conversations(), token).its('body.conversations').should('have.length', 2);
              get(conversations(), token, {tripPlanId: second}).its('body.conversations').then((list: any[]) => {
                expect(list.map(c => c.id)).to.deep.eq([b]);
              });
              get(conversations(), token, {tripPlanId: first}).its('body.conversations.0.id').should('eq', a);
              get(conversations(), token, {tripPlanId: 'nope'}).its('status').should('eq', 400);
            });
          });
        });
      });
    });
  });

  it('keeps a title and a day chosen at the start; the day must be a day of the trip', () => {
    signIn().then(({token}) => {
      saveTrip(token).then(({tripId}) => {
        open(token, tripId, {title: 'Ngày đầu', date: '2026-12-02'}).then(res => {
          expect(res.status).to.eq(201);
          expect(res.body.conversation).to.include({title: 'Ngày đầu', selectedDate: '2026-12-02'});
        });
        open(token, tripId, {date: '2027-01-01'}).then(res => {
          expect(res.status).to.eq(400);
          expect(res.body.code).to.eq('DATE_NOT_IN_TRIP');
        });
      });
    });
  });

  it('offers the days and places a message can point at, without their free text', () => {
    signIn().then(({token}) => {
      saveTrip(token, 'Chuyến Đà Nẵng').then(({tripId, chaId}) => {
        get(`/travel-assistant/trips/${tripId}/context`, token).then(res => {
          expect(res.status).to.eq(200);
          expect(res.body.role).to.eq('owner');
          expect(res.body.trip).to.deep.include({id: tripId, name: 'Chuyến Đà Nẵng', location: 'Đà Nẵng', startDate: '2026-12-01', endDate: '2026-12-02'});
          expect(res.body.itinerary.days).to.have.length(2);
          expect(res.body.itinerary.days[0].activities.map((a: any) => [a.id, a.name])).to.deep.eq([[chaId, 'Cầu Rồng']]);
          expect(res.body.itinerary.days[1].activities).to.have.length(0);
        });
        get(`/travel-assistant/trips/${MISSING}/context`, token).its('status').should('eq', 404);
        get('/travel-assistant/trips/nope/context', token).its('status').should('eq', 400);
      });
    });
  });
});

describe('Travel Copilot: what the AI is given and how its answer is checked', () => {
  it('answers from the trip: verified references and recommendations, and the AI\'s assumptions kept apart', () => {
    chat((owner, tripId, id, chaId) => {
      ai(answer());
      ask(owner.token, id, 'Tối nay nên làm gì?', {date: '2026-12-01'}).then(res => {
        expect(res.status).to.eq(201);
        const meta = res.body.assistantMessage.metadata;
        expect(meta).to.include({structured: true, grounded: true, date: '2026-12-01'});
        expect(meta.references.map((r: any) => r.ref)).to.deep.eq(['D1.A1', 'D1']);
        expect(meta.references[0]).to.include({type: 'activity', id: chaId, label: 'Cầu Rồng', day: 1});
        expect(meta.recommendations).to.have.length(1);
        expect(meta.recommendations[0]).to.include({title: 'Dạo Cầu Rồng', why: 'Có trong ngày 1 của bạn', alternative: false});
        expect(meta.recommendations[0].ref.ref).to.eq('D1.A1');
        // what the AI supposed is not a fact: it is listed as an assumption
        expect(meta.assumptions).to.deep.eq(['Dạo quanh cầu thường mất khoảng 1 giờ']);
        expect(meta.sources.map((s: any) => s.type)).to.include('itinerary');
      });
    });
  });

  it('gives the AI this trip as data, the question as the message, the earlier turns as history, and asks for JSON', () => {
    chat((owner, tripId, id) => {
      saveTrip(owner.token, 'Chuyến bí mật khác').then(() => {
        ai(answer());
        ask(owner.token, id, 'Tối nay nên làm gì?', {date: '2026-12-01'}).its('status').should('eq', 201);
        ask(owner.token, id, 'Còn ngày mai?', {date: '2026-12-02'}).its('status').should('eq', 201);

        prompts().then(sent => expect(sent).to.deep.eq(['Tối nay nên làm gì?', 'Còn ngày mai?']));
        chats().then(opened => {
          expect(opened).to.have.length(2);
          const [first, second] = opened;
          // the trip, with short handles the AI can cite; the places of the trip only
          expect(first.systemInstruction).to.contain('Cầu Rồng').and.to.contain('D1.A1').and.to.contain('2026-12-01');
          expect(first.systemInstruction).not.to.contain('Chuyến bí mật khác');
          expect(first).to.include({responseMimeType: 'application/json'});
          expect(first.timeoutMs).to.eq(25000);
          expect(first.history ?? null).to.eq(null);
          // the second turn carries the first one
          expect(JSON.stringify(second.history)).to.contain('Tối nay nên làm gì?').and.to.contain('Bạn nên đi dạo Cầu Rồng');
        });
      });
    });
  });

  it('drops what the AI invented and keeps the real references', () => {
    chat((owner, tripId, id) => {
      ai(answer({references: ['D1.A1', 'D9', 'D1.A7', 'x'], recommendations: [{title: 'Một nơi lạ', why: 'Vì thế', ref: 'D8.A1', alternative: true}]}));
      ask(owner.token, id).then(res => {
        const meta = res.body.assistantMessage.metadata;
        expect(meta.references.map((r: any) => r.ref)).to.deep.eq(['D1.A1']);
        expect(meta.recommendations[0].ref).to.eq(null);
        expect(meta.recommendations[0].alternative).to.eq(true);
      });
    });
  });

  it('an answer tied to nothing in the trip is not "grounded"', () => {
    chat((owner, tripId, id) => {
      ai(answer({references: [], recommendations: []}));
      ask(owner.token, id)
        .its('body.assistantMessage.metadata')
        .then(meta => {
          expect(meta.structured).to.eq(true);
          expect(meta.grounded).to.eq(false);
          expect(meta.references).to.deep.eq([]);
        });
    });
  });

  it('keeps a plain-text answer, but marks it as not checked', () => {
    chat((owner, tripId, id) => {
      external({ai: {text: 'Chỉ là một đoạn văn bản.'}});
      ask(owner.token, id).then(res => {
        expect(res.status).to.eq(201);
        expect(res.body.assistantMessage.content).to.eq('Chỉ là một đoạn văn bản.');
        expect(res.body.assistantMessage.metadata).to.include({structured: false, grounded: false});
        expect(res.body.assistantMessage.metadata.references).to.deep.eq([]);
      });
    });
  });

  it('lets the person point at a place of the trip, and refuses a place that is not in it', () => {
    chat((owner, tripId, id, chaId) => {
      ai(answer());
      ask(owner.token, id, 'Mất bao lâu?', {references: [{type: 'activity', id: chaId}]}).then(res => {
        expect(res.status).to.eq(201);
        expect(res.body.userMessage.metadata.references.map((r: any) => r.id)).to.deep.eq([chaId]);
      });
      // a place of this person's other trip is not part of this one
      saveTrip(owner.token, 'Chuyến khác').then(({chaId: other}) => {
        ask(owner.token, id, 'Còn chỗ này?', {references: [{type: 'activity', id: other}]}).then(res => {
          expect(res.status).to.eq(400);
          expect(res.body.code).to.eq('INVALID_REFERENCE');
        });
      });
      ask(owner.token, id, 'Còn chỗ này?', {references: [{type: 'activity', id: MISSING}]})
        .its('body.code')
        .should('eq', 'INVALID_REFERENCE');
    });
  });

  it('checks the message and the day before the AI is asked', () => {
    chat((owner, tripId, id) => {
      external({prompts: []});
      ask(owner.token, id, '   ').then(res => {
        expect(res.status).to.eq(400);
        expect(res.body.code).to.eq('INVALID_MESSAGE');
      });
      ask(owner.token, id, 'x'.repeat(1001)).then(res => {
        expect(res.status).to.eq(400);
        expect(res.body.code).to.eq('MESSAGE_TOO_LONG');
      });
      ask(owner.token, id, 'hi', {date: '2030-01-01'}).its('body.code').should('eq', 'DATE_NOT_IN_TRIP');
      prompts().then(sent => expect(sent).to.have.length(0));
      ask(owner.token, id, 'x'.repeat(1000)).its('status').should('eq', 201);
      get(conversations(`/${id}`), owner.token).its('body.messages').should('have.length', 2);
    });
  });
});

describe('Travel Copilot: when the AI fails nothing is saved, and the same question can be sent again', () => {
  afterEach(restore);

  it('a provider error is a 502 that can be retried; nothing was stored', () => {
    chat((owner, tripId, id) => {
      external({ai: {error: 'provider down'}});
      ask(owner.token, id).then(res => {
        expect(res.status).to.eq(502);
        expect(res.body).to.include({code: 'AI_ERROR', retryable: true});
      });
      get(conversations(`/${id}`), owner.token).its('body.messages').should('have.length', 0);

      ai(answer());
      ask(owner.token, id).its('status').should('eq', 201);
      get(conversations(`/${id}`), owner.token).its('body.messages').should('have.length', 2);
    });
  });

  it('an answer the provider did not give (safety filter) is 502 AI_NO_ANSWER', () => {
    chat((owner, tripId, id) => {
      external({ai: {}});
      ask(owner.token, id).then(res => {
        expect(res.status).to.eq(502);
        expect(res.body).to.include({code: 'AI_NO_ANSWER', retryable: true});
      });
      get(conversations(`/${id}`), owner.token).its('body.messages').should('have.length', 0);
    });
  });

  it('JSON without an answer is not an answer: 502 AI_INVALID_RESPONSE', () => {
    chat((owner, tripId, id) => {
      ai(answer({answer: ''}));
      ask(owner.token, id).then(res => {
        expect(res.status).to.eq(502);
        expect(res.body.code).to.eq('AI_INVALID_RESPONSE');
      });
      get(conversations(`/${id}`), owner.token).its('body.messages').should('have.length', 0);
    });
  });

  it('a failed request does not use up the quota', () => {
    signInAdmin().then(admin => {
      put('/admin/travel-assistant/settings', admin.token, {hourlyLimit: 1, dailyLimit: 5}).its('status').should('eq', 200);
      chat((owner, tripId, id) => {
        external({ai: {error: 'provider down'}});
        ask(owner.token, id).its('status').should('eq', 502);
        ai(answer());
        ask(owner.token, id).its('status').should('eq', 201);
      });
    });
  });
});

describe('Travel Copilot: who can open a conversation', () => {
  it('needs a token', () => {
    chat((owner, tripId, id) => {
      const calls: [string, string][] = [
        ['GET', conversations()],
        ['POST', conversations()],
        ['GET', conversations(`/${id}`)],
        ['PATCH', conversations(`/${id}`)],
        ['DELETE', conversations(`/${id}`)],
        ['POST', conversations(`/${id}/messages`)],
        ['GET', `/travel-assistant/trips/${tripId}/context`],
      ];
      for (const [method, url] of calls) {
        cy.request({method, url, failOnStatusCode: false}).its('status').should('eq', 401);
      }
    });
  });

  it('a stranger cannot start a conversation about somebody else\'s trip, nor read the outline of it', () => {
    chat((owner, tripId) => {
      signIn().then(stranger => {
        open(stranger.token, tripId).its('status').should('eq', 404);
        get(`/travel-assistant/trips/${tripId}/context`, stranger.token).its('status').should('eq', 404);
        open(stranger.token, MISSING).its('status').should('eq', 404);
        open(stranger.token, 'nope').its('status').should('eq', 404);
        open(stranger.token, undefined).its('status').should('eq', 404);
      });
    });
  });

  it('a conversation is private to the person who started it: others, members of the trip and admins get 404', () => {
    chat((owner, tripId, id) => {
      ai(answer());
      ask(owner.token, id).its('status').should('eq', 201);
      signIn({fullname: 'Lan Anh'}).then(editor => {
        signIn({fullname: 'Minh Khoa'}).then(stranger => {
          signInAdmin().then(admin => {
            join(owner, editor, tripId, 'edit');
            for (const who of [editor, stranger, admin]) {
              get(conversations(`/${id}`), who.token).its('status').should('eq', 404);
              patch(conversations(`/${id}`), who.token, {title: 'Của tôi'}).its('status').should('eq', 404);
              ask(who.token, id).its('status').should('eq', 404);
              del(conversations(`/${id}`), who.token).its('status').should('eq', 404);
              get(conversations(), who.token).its('body.conversations').should('have.length', 0);
            }
            // nothing changed
            get(conversations(`/${id}`), owner.token).then(res => {
              expect(res.body.conversation.title).to.eq('Tối nay làm gì?');
              expect(res.body.messages).to.have.length(2);
            });
          });
        });
      });
    });
  });

  it('members of the trip (view and edit) each have conversations of their own, and the owner cannot read them', () => {
    chat((owner, tripId) => {
      signIn({fullname: 'Lan Anh'}).then(editor => {
        signIn({fullname: 'Minh Khoa'}).then(viewer => {
          join(owner, editor, tripId, 'edit');
          join(owner, viewer, tripId, 'view');
          ai(answer());
          const people: [Person, string][] = [
            [editor, 'edit'],
            [viewer, 'view'],
          ];
          for (const [person, role] of people) {
            get(`/travel-assistant/trips/${tripId}/context`, person.token).its('body.role').should('eq', role);
            open(person.token, tripId).then(res => {
              expect(res.status).to.eq(201);
              const id = res.body.conversation.id as string;
              ask(person.token, id).its('status').should('eq', 201);
              get(conversations(`/${id}`), owner.token).its('status').should('eq', 404);
            });
          }
          // the owner sees the one conversation of their own
          get(conversations(), owner.token).its('body.conversations').should('have.length', 1);
        });
      });
    });
  });

  it('losing access to the trip closes the conversation: it cannot be read or continued, only renamed and deleted', () => {
    signIn({fullname: 'Chủ Nhà'}).then(owner => {
      signIn({fullname: 'Minh Khoa'}).then(viewer => {
        saveTrip(owner.token, 'Chuyến Đà Nẵng').then(({tripId}) => {
          join(owner, viewer, tripId, 'view');
          ai(answer());
          open(viewer.token, tripId).then(created => {
            const id = created.body.conversation.id as string;
            ask(viewer.token, id).its('status').should('eq', 201);

            del(`/trip-plan/${tripId}/members/${viewer.user.id}`, owner.token).its('status').should('eq', 200);

            get(conversations(`/${id}`), viewer.token).then(res => {
              expect(res.status).to.eq(403);
              expect(res.body.code).to.eq('TRIP_ACCESS_LOST');
              // nothing of the trip leaks
              expect(JSON.stringify(res.body)).not.to.contain('Cầu Rồng');
            });
            ask(viewer.token, id).its('status').should('eq', 403);
            get(`/travel-assistant/trips/${tripId}/context`, viewer.token).its('status').should('eq', 404);
            get(conversations(), viewer.token)
              .its('body.conversations.0')
              .then(item => {
                expect(item).to.include({id, tripAccessible: false});
                expect(item.trip).to.eq(null);
              });
            patch(conversations(`/${id}`), viewer.token, {title: 'Chuyến cũ'}).its('status').should('eq', 200);
            del(conversations(`/${id}`), viewer.token).its('status').should('eq', 200);
          });
        });
      });
    });
  });

  it('a deleted trip closes its conversations too', () => {
    chat((owner, tripId, id) => {
      del(`/trip-plan/${tripId}`, owner.token).its('status').should('eq', 200);

      ask(owner.token, id).its('status').should('eq', 403);
      open(owner.token, tripId).its('status').should('eq', 404);
    });
  });
});

describe('Travel Copilot: the admin', () => {
  afterEach(restore);

  it('sees usage and failures as numbers only, never a conversation, a message or a trip', () => {
    signInAdmin().then(admin => {
      chat((owner, tripId, id) => {
        ai(answer());
        ask(owner.token, id, 'CÂU-HỎI-RIÊNG-TƯ').its('status').should('eq', 201);
        external({ai: {error: 'provider down'}});
        ask(owner.token, id, 'câu hỏi lỗi').its('status').should('eq', 502);

        get('/admin/travel-assistant', admin.token).then(res => {
          expect(res.status).to.eq(200);
          expect(res.body.settings).to.include(DEFAULTS);
          expect(res.body.stats.requests.total).to.be.at.least(2);
          expect(res.body.stats.requests.ok).to.be.at.least(1);
          expect(res.body.stats.requests.failed).to.be.at.least(1);
          expect(res.body.stats.messages).to.be.at.least(2);
          expect(res.body.daily).to.have.length(14);
          expect(res.body.failures.map((f: any) => f.code)).to.include('AI_ERROR');
          const text = JSON.stringify(res.body);
          for (const secret of ['CÂU-HỎI-RIÊNG-TƯ', 'Tối nay làm gì?', 'Chuyến Đà Nẵng', 'Cầu Rồng']) {
            expect(text).not.to.contain(secret);
          }
        });
        // the admin cannot read it either
        get(conversations(`/${id}`), admin.token).its('status').should('eq', 404);
      });
    });
  });

  it('is for admins only, and takes a period of 7, 14 or 30 days', () => {
    signIn().then(user => {
      signInAdmin().then(admin => {
        get('/admin/travel-assistant').its('status').should('eq', 401);
        get('/admin/travel-assistant', user.token).its('status').should('eq', 403);
        put('/admin/travel-assistant/settings', undefined, {enabled: false}).its('status').should('eq', 401);
        put('/admin/travel-assistant/settings', user.token, {enabled: false}).its('status').should('eq', 403);
        get('/admin/travel-assistant', admin.token, {days: 30}).its('body.daily').should('have.length', 30);
        get('/admin/travel-assistant', admin.token, {days: 7}).its('body.period.days').should('eq', 7);
        get('/admin/travel-assistant', admin.token, {days: 5}).then(res => {
          expect(res.status).to.eq(400);
          expect(res.body.code).to.eq('INVALID_PERIOD');
        });
      });
    });
  });

  it('changes the quota, the timeout and the model, and the change is logged', () => {
    signInAdmin().then(admin => {
      get('/admin/travel-assistant', admin.token)
        .its('body.provider.models')
        .then((models: string[]) => {
          const model = models[0];
          put('/admin/travel-assistant/settings', admin.token, {hourlyLimit: 10, dailyLimit: 40, timeoutSeconds: 15, preferredModel: model}).then(res => {
            expect(res.status).to.eq(200);
            expect(res.body.settings).to.include({hourlyLimit: 10, dailyLimit: 40, timeoutSeconds: 15, preferredModel: model, enabled: true});
          });
          get('/admin/travel-assistant', admin.token).its('body.settings.hourlyLimit').should('eq', 10);
          get('/admin/logs', admin.token).then(logs => expect(JSON.stringify(logs.body)).to.contain('updateTravelAssistant'));
          // saving the same again changes nothing
          put('/admin/travel-assistant/settings', admin.token, {hourlyLimit: 10}).its('body.message').should('eq', 'Settings unchanged');
        });
    });
  });

  it('refuses settings that make no sense, and saves nothing', () => {
    signInAdmin().then(admin => {
      const bad: [unknown, string][] = [
        [{}, 'NO_SETTINGS'],
        [{enabled: 'yes'}, 'INVALID_SETTINGS'],
        [{hourlyLimit: 0}, 'INVALID_SETTINGS'],
        [{hourlyLimit: 1001}, 'INVALID_SETTINGS'],
        [{hourlyLimit: 2.5}, 'INVALID_SETTINGS'],
        [{timeoutSeconds: 4}, 'INVALID_SETTINGS'],
        [{timeoutSeconds: 61}, 'INVALID_SETTINGS'],
        [{preferredModel: 'gpt-9'}, 'INVALID_MODEL'],
        [{hourlyLimit: 50, dailyLimit: 10}, 'INVALID_LIMITS'],
      ];
      for (const [body, code] of bad) {
        put('/admin/travel-assistant/settings', admin.token, body).then(res => {
          expect(res.status, JSON.stringify(body)).to.eq(400);
          expect(res.body.code).to.eq(code);
        });
      }
      get('/admin/travel-assistant', admin.token).its('body.settings.hourlyLimit').should('eq', 30);
    });
  });

  it('the quota reaches the users: over the hourly limit is a 429 that says when to try again', () => {
    signInAdmin().then(admin => {
      put('/admin/travel-assistant/settings', admin.token, {hourlyLimit: 2, dailyLimit: 10}).its('status').should('eq', 200);
      chat((owner, tripId, id) => {
        ai(answer());
        ask(owner.token, id).its('status').should('eq', 201);
        ask(owner.token, id).its('status').should('eq', 201);
        external({prompts: []});
        ask(owner.token, id).then(res => {
          expect(res.status).to.eq(429);
          expect(res.body).to.include({code: 'COPILOT_RATE_LIMITED', scope: 'hour', limit: 2});
          expect(res.body.retryAfterSeconds).to.be.greaterThan(0);
        });
        // the AI was not asked
        prompts().then(sent => expect(sent).to.have.length(0));
        get(conversations(`/${id}`), owner.token).its('body.messages').should('have.length', 4);
        // each person counts on their own
        signIn().then(other => {
          saveTrip(other.token).then(({tripId: otherTrip}) => {
            open(other.token, otherTrip).then(created => {
              ask(other.token, created.body.conversation.id as string).its('status').should('eq', 201);
            });
          });
        });
        get('/admin/travel-assistant', admin.token).its('body.stats.requests.rateLimited').should('be.at.least', 1);
      });
    });
  });

  it('switching it off stops new conversations and messages, but the history can still be read, renamed and deleted', () => {
    signInAdmin().then(admin => {
      chat((owner, tripId, id) => {
        ai(answer());
        ask(owner.token, id).its('status').should('eq', 201);
        put('/admin/travel-assistant/settings', admin.token, {enabled: false}).its('status').should('eq', 200);

        open(owner.token, tripId).then(res => {
          expect(res.status).to.eq(503);
          expect(res.body.code).to.eq('COPILOT_DISABLED');
        });
        ask(owner.token, id).its('body.code').should('eq', 'COPILOT_DISABLED');
        get(conversations(`/${id}`), owner.token).its('status').should('eq', 200);
        patch(conversations(`/${id}`), owner.token, {title: 'Vẫn của tôi'}).its('status').should('eq', 200);

        put('/admin/travel-assistant/settings', admin.token, {enabled: true}).its('status').should('eq', 200);
        ask(owner.token, id).its('status').should('eq', 201);
        del(conversations(`/${id}`), owner.token).its('status').should('eq', 200);
      });
    });
  });

  it('follows the permission of the free chat: with "chatAi" taken away from users the Copilot is closed', () => {
    signInAdmin().then(admin => {
      chat((owner, tripId) => {
        const without = USER_PERMISSIONS.filter(item => item !== 'chatAi');
        put('/admin/roles/user/permissions', admin.token, {permissions: without, confirm: true}).its('status').should('eq', 200);
        open(owner.token, tripId).its('status').should('eq', 403);
        get(conversations(), owner.token).its('status').should('eq', 403);
        put('/admin/roles/user/permissions', admin.token, {permissions: USER_PERMISSIONS, confirm: true}).its('status').should('eq', 200);
        open(owner.token, tripId).its('status').should('eq', 201);
      });
    });
  });
});
