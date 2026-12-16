import {del, external, get, patch, post, prompts, put, saveTrip, signIn, signInAdmin} from '../support/api';

// TRIP-004: the packing list and travel checklist of a trip, over HTTP against the real backend and the real database
// (only the AI is a stub): one personal list per person and trip, items with progress, own categories, AI suggestions
// that never touch what the person added or packed, who can open it, and the numbers the admin sees.
const MISSING = '64b0000000000000000000ff';

type Person = {user: {id: string; username: string}; token: string};

const url = (tripId: string, rest = '') => `/trip-plan/${tripId}/packing${rest}`;
const list = (token: string | undefined, tripId: string) => get(url(tripId), token);
const create = (token: string | undefined, tripId: string) => post(url(tripId), token);
const addItem = (token: string | undefined, tripId: string, body: Record<string, unknown>) => post(url(tripId, '/items'), token, body);
const setPacked = (token: string | undefined, tripId: string, itemId: string, packed: unknown) =>
  patch(url(tripId, `/items/${itemId}/packed`), token, {packed});

// the answer the AI stub gives: at least 3 usable items
const suggestion = (extra: Record<string, unknown> = {}) => ({
  items: [
    {name: 'Áo mưa', category: 'clothing', quantity: 2, reason: 'Mùa mưa'},
    {name: 'Kem chống nắng', category: 'toiletries', quantity: 1, reason: 'Nắng gắt'},
    {name: 'Thuốc cảm', category: 'medical', quantity: 1, reason: ''},
    {name: 'Sạc dự phòng', category: 'electronics', quantity: 1, reason: ''},
  ],
  notes: ['Tháng 12 ở Đà Nẵng hay mưa (ước đoán theo mùa)'],
  ...extra,
});
const ai = (answer: unknown) => external({ai: {text: JSON.stringify(answer)}});
const generate = (token: string | undefined, tripId: string, body: Record<string, unknown> = {}) => post(url(tripId, '/generate'), token, body);
const namesOf = (res: any) => (res.body.packing.items as any[]).map(i => i.name).sort();

// an owner with an "edit" member and a "view" member (both through an accepted invitation)
const group = (then: (owner: Person, editor: Person, viewer: Person, tripId: string) => void) => {
  signIn({fullname: 'Chủ Nhà'}).then(owner => {
    signIn({fullname: 'Lan Anh'}).then(editor => {
      signIn({fullname: 'Minh Khoa'}).then(viewer => {
        saveTrip(owner.token, 'Chuyến Đà Nẵng').then(({tripId}) => {
          post(`/trip-plan/${tripId}/invitations`, owner.token, {identifier: editor.user.username, role: 'edit'}).then(res =>
            post(`/trip-plan/invitations/${res.body.invitation.id}/accept`, editor.token),
          );
          post(`/trip-plan/${tripId}/invitations`, owner.token, {identifier: viewer.user.username, role: 'view'}).then(res =>
            post(`/trip-plan/invitations/${res.body.invitation.id}/accept`, viewer.token),
          );
          then(owner, editor, viewer, tripId);
        });
      });
    });
  });
};

describe('Packing list: the list and its items', () => {
  it('has no list until it is created; creating is idempotent', () => {
    signIn().then(({token}) => {
      saveTrip(token).then(({tripId}) => {
        list(token, tripId).then(res => {
          expect(res.status).to.eq(200);
          expect(res.body.packing).to.eq(null);
        });
        create(token, tripId).then(first => {
          expect(first.status).to.eq(201);
          expect(first.body.created).to.eq(true);
          expect(first.body.packing.items).to.deep.eq([]);
          expect(first.body.packing.progress).to.include({total: 0, packed: 0, percent: 0, complete: false});
          create(token, tripId).then(second => {
            expect(second.status).to.eq(200);
            expect(second.body.created).to.eq(false);
            expect(second.body.packing.id).to.eq(first.body.packing.id);
          });
        });
        list(token, tripId).its('body.packing.tripId').should('eq', tripId);
      });
    });
  });

  it('adds an item by hand (the list is made on the first item), with defaults and with every field', () => {
    signIn().then(({token}) => {
      saveTrip(token).then(({tripId}) => {
        addItem(token, tripId, {name: '  Hộ   chiếu '}).then(res => {
          expect(res.status).to.eq(201);
          expect(res.body.item).to.include({name: 'Hộ chiếu', category: 'other', quantity: 1, note: '', packed: false, source: 'manual'});
          expect(res.body.progress).to.include({total: 1, packed: 0, percent: 0});
        });
        addItem(token, tripId, {name: 'Áo thun', category: 'clothing', quantity: 3, note: 'cotton'}).then(res => {
          expect(res.body.item).to.include({category: 'clothing', quantity: 3, note: 'cotton'});
        });
        list(token, tripId).its('body.packing.items').should('have.length', 2);
      });
    });
  });

  it('refuses a bad item: no name, too long, bad quantity, long note, unknown category, a repeated name', () => {
    signIn().then(({token}) => {
      saveTrip(token).then(({tripId}) => {
        const bad = (body: Record<string, unknown>, code: string, status = 400) =>
          addItem(token, tripId, body).then(res => {
            expect(res.status, JSON.stringify(body).slice(0, 60)).to.eq(status);
            expect(res.body.code).to.eq(code);
          });
        bad({}, 'INVALID_NAME');
        bad({name: '   '}, 'INVALID_NAME');
        bad({name: 'x'.repeat(81)}, 'INVALID_NAME');
        bad({name: 'Pin', quantity: 0}, 'INVALID_QUANTITY');
        bad({name: 'Pin', quantity: 100}, 'INVALID_QUANTITY');
        bad({name: 'Pin', quantity: 1.5}, 'INVALID_QUANTITY');
        bad({name: 'Pin', note: 'x'.repeat(201)}, 'INVALID_NOTE');
        bad({name: 'Pin', category: 'nonsense'}, 'INVALID_CATEGORY');
        // nothing was saved by the refused requests
        list(token, tripId).its('body.packing').should('eq', null);

        addItem(token, tripId, {name: 'Áo khoác'}).its('status').should('eq', 201);
        // the same name, whatever the case, accents or spaces
        bad({name: 'ao  KHOAC'}, 'ITEM_EXISTS', 409);
      });
    });
  });

  it('edits an item; a request with nothing to change is refused; an unknown item is 404', () => {
    signIn().then(({token}) => {
      saveTrip(token).then(({tripId}) => {
        addItem(token, tripId, {name: 'Áo thun', quantity: 1}).then(created => {
          const id = created.body.item.id as string;
          put(url(tripId, `/items/${id}`), token, {name: 'Áo dài tay', category: 'clothing', quantity: 2, note: 'ấm'}).then(res => {
            expect(res.status).to.eq(200);
            expect(res.body.item).to.include({name: 'Áo dài tay', category: 'clothing', quantity: 2, note: 'ấm'});
          });
          put(url(tripId, `/items/${id}`), token, {}).then(res => {
            expect(res.status).to.eq(400);
            expect(res.body.code).to.eq('NOTHING_TO_UPDATE');
          });
          put(url(tripId, `/items/${MISSING}`), token, {name: 'x'}).then(res => {
            expect(res.status).to.eq(404);
            expect(res.body.code).to.eq('ITEM_NOT_FOUND');
          });
        });
      });
    });
  });

  it('marks and unmarks an item as packed; the progress counts the whole list and each category', () => {
    signIn().then(({token}) => {
      saveTrip(token).then(({tripId}) => {
        addItem(token, tripId, {name: 'Hộ chiếu', category: 'documents'}).then(first => {
          addItem(token, tripId, {name: 'Áo thun', category: 'clothing'});
          addItem(token, tripId, {name: 'Quần short', category: 'clothing'});
          addItem(token, tripId, {name: 'Sạc điện thoại', category: 'electronics'});
          const id = first.body.item.id as string;

          setPacked(token, tripId, id, true).then(res => {
            expect(res.status).to.eq(200);
            expect(res.body.item.packed).to.eq(true);
            expect(res.body.item.packedAt).to.be.a('string');
            expect(res.body.progress).to.include({total: 4, packed: 1, percent: 25, complete: false});
            expect(res.body.progress.byCategory).to.deep.include({category: 'documents', total: 1, packed: 1});
            expect(res.body.progress.byCategory).to.deep.include({category: 'clothing', total: 2, packed: 0});
          });
          // the state is stored: it is still packed when the list is read again
          list(token, tripId).its('body.packing.items').then(items => {
            expect((items as any[]).find(i => i.id === id).packed).to.eq(true);
          });
          setPacked(token, tripId, id, false).then(res => {
            expect(res.body.item.packed).to.eq(false);
            expect(res.body.item.packedAt).to.eq(null);
            expect(res.body.progress).to.include({packed: 0, percent: 0});
          });
          setPacked(token, tripId, id, 'yes').then(res => {
            expect(res.status).to.eq(400);
            expect(res.body.code).to.eq('INVALID_PACKED');
          });
        });
      });
    });
  });

  it('is complete when everything is packed', () => {
    signIn().then(({token}) => {
      saveTrip(token).then(({tripId}) => {
        addItem(token, tripId, {name: 'Hộ chiếu'}).then(res => {
          setPacked(token, tripId, res.body.item.id, true).its('body.progress').should('include', {percent: 100, complete: true});
        });
      });
    });
  });

  it('deletes an item and recounts; deleting the list removes everything (and is idempotent)', () => {
    signIn().then(({token}) => {
      saveTrip(token).then(({tripId}) => {
        addItem(token, tripId, {name: 'Áo thun'}).then(a => {
          addItem(token, tripId, {name: 'Mũ'});
          del(url(tripId, `/items/${a.body.item.id}`), token).then(res => {
            expect(res.status).to.eq(200);
            expect(res.body.progress.total).to.eq(1);
          });
          del(url(tripId, `/items/${a.body.item.id}`), token).its('status').should('eq', 404);
        });
        del(url(tripId), token).its('status').should('eq', 200);
        list(token, tripId).its('body.packing').should('eq', null);
        del(url(tripId), token).its('status').should('eq', 200);
        // a new list starts empty
        create(token, tripId).its('body.packing.items').should('deep.eq', []);
      });
    });
  });
});

describe('Packing list: own categories', () => {
  it('adds, renames and deletes a category; its items move to "other"', () => {
    signIn().then(({token}) => {
      saveTrip(token).then(({tripId}) => {
        post(url(tripId, '/categories'), token, {name: '  Đồ đi biển '}).then(res => {
          expect(res.status).to.eq(201);
          const [own] = res.body.packing.customCategories;
          expect(own.name).to.eq('Đồ đi biển');

          addItem(token, tripId, {name: 'Kính bơi', category: own.id}).then(item => {
            expect(item.status).to.eq(201);
            expect(item.body.item.category).to.eq(own.id);
          });
          put(url(tripId, `/categories/${own.id}`), token, {name: 'Đồ biển'}).its('body.packing.customCategories.0.name').should('eq', 'Đồ biển');

          del(url(tripId, `/categories/${own.id}`), token).then(gone => {
            expect(gone.status).to.eq(200);
            expect(gone.body.packing.customCategories).to.deep.eq([]);
            const moved = (gone.body.packing.items as any[]).find(i => i.name === 'Kính bơi');
            expect(moved.category).to.eq('other');
          });
          del(url(tripId, `/categories/${own.id}`), token).then(again => {
            expect(again.status).to.eq(404);
            expect(again.body.code).to.eq('CATEGORY_NOT_FOUND');
          });
        });
      });
    });
  });

  it('refuses a bad name, a repeated name and an 11th category', () => {
    signIn().then(({token}) => {
      saveTrip(token).then(({tripId}) => {
        post(url(tripId, '/categories'), token, {}).its('body.code').should('eq', 'INVALID_CATEGORY_NAME');
        post(url(tripId, '/categories'), token, {name: 'x'.repeat(41)}).its('status').should('eq', 400);
        post(url(tripId, '/categories'), token, {name: 'Biển'}).its('status').should('eq', 201);
        post(url(tripId, '/categories'), token, {name: ' BIỂN '}).then(res => {
          expect(res.status).to.eq(409);
          expect(res.body.code).to.eq('CATEGORY_EXISTS');
        });
        for (let n = 1; n < 10; n++) {
          post(url(tripId, '/categories'), token, {name: `Nhóm ${n}`}).its('status').should('eq', 201);
        }
        post(url(tripId, '/categories'), token, {name: 'Nhóm 10'}).then(res => {
          expect(res.status).to.eq(400);
          expect(res.body.code).to.eq('LIMIT');
        });
      });
    });
  });
});

describe('Packing list: AI suggestions', () => {
  it('writes the suggestions, marked as AI, with the notes; the prompt carries the trip, the type and the note', () => {
    signIn().then(({token}) => {
      saveTrip(token, 'Chuyến Đà Nẵng').then(({tripId}) => {
        ai(suggestion());
        generate(token, tripId, {tripType: 'family', notes: 'đi cùng em bé'}).then(res => {
          expect(res.status).to.eq(200);
          expect(res.body.summary).to.deep.eq({added: 4, removed: 0, kept: 0});
          const {packing} = res.body;
          expect(packing.items).to.have.length(4);
          packing.items.forEach((i: any) => expect(i).to.include({source: 'ai', packed: false}));
          expect(packing.items.find((i: any) => i.name === 'Áo mưa')).to.include({category: 'clothing', quantity: 2, note: 'Mùa mưa'});
          expect(packing.aiNotes).to.deep.eq(['Tháng 12 ở Đà Nẵng hay mưa (ước đoán theo mùa)']);
          expect(packing.aiGeneratedAt).to.be.a('string');
        });
        prompts().then(sent => {
          const prompt = sent[sent.length - 1];
          expect(prompt).to.contain('Chuyến Đà Nẵng');
          expect(prompt).to.contain('Đà Nẵng');
          expect(prompt).to.contain('2026-12-01');
          // the planned activities of the itinerary (saveTrip plans "Cầu Rồng" on day 1) and the number of days
          expect(prompt).to.contain('Cầu Rồng');
          expect(prompt).to.contain('2 ngày');
          expect(prompt).to.contain('family');
          expect(prompt).to.contain('đi cùng em bé');
          // no weather service exists: the AI is told to use the typical climate and say it is a guess
          expect(prompt).to.contain('ước đoán theo mùa');
        });
        list(token, tripId).its('body.packing.items').should('have.length', 4);
      });
    });
  });

  it('regenerates: keeps what was added by hand and what is packed, replaces the other suggestions', () => {
    signIn().then(({token}) => {
      saveTrip(token).then(({tripId}) => {
        addItem(token, tripId, {name: 'Máy ảnh', category: 'electronics'});
        ai(suggestion());
        generate(token, tripId).then(first => {
          const packedAi = (first.body.packing.items as any[]).find(i => i.name === 'Áo mưa');
          setPacked(token, tripId, packedAi.id, true).its('status').should('eq', 200);
        });

        ai({items: [
          {name: 'Ô gấp', category: 'accessories', quantity: 1},
          {name: 'Khăn tắm', category: 'toiletries', quantity: 1},
          {name: 'Áo mưa', category: 'clothing', quantity: 1}, // already on the list (packed): not added twice
          {name: 'Máy ảnh', category: 'electronics', quantity: 1}, // already added by hand: not added twice
        ]});
        generate(token, tripId).then(second => {
          expect(second.status).to.eq(200);
          // 2 new ones; 3 unpacked suggestions replaced; the packed suggestion and the manual item kept
          expect(second.body.summary).to.deep.eq({added: 2, removed: 3, kept: 2});
          expect(namesOf(second)).to.deep.eq(['Khăn tắm', 'Máy ảnh', 'Ô gấp', 'Áo mưa'].sort());
          const items = second.body.packing.items as any[];
          expect(items.find(i => i.name === 'Áo mưa')).to.include({packed: true, source: 'ai'});
          expect(items.find(i => i.name === 'Máy ảnh')).to.include({source: 'manual'});
        });
      });
    });
  });

  it('turns an item into the person\'s own when it is edited, so a new suggestion does not replace it', () => {
    signIn().then(({token}) => {
      saveTrip(token).then(({tripId}) => {
        ai(suggestion());
        generate(token, tripId).then(first => {
          const target = (first.body.packing.items as any[]).find(i => i.name === 'Thuốc cảm');
          put(url(tripId, `/items/${target.id}`), token, {note: 'Loại không buồn ngủ'}).its('body.item.source').should('eq', 'manual');
        });
        ai(suggestion({items: [
          {name: 'Ô gấp', category: 'accessories'},
          {name: 'Khăn tắm', category: 'toiletries'},
          {name: 'Dép', category: 'clothing'},
        ]}));
        generate(token, tripId).then(second => {
          expect(namesOf(second)).to.include('Thuốc cảm');
          expect((second.body.packing.items as any[]).find(i => i.name === 'Thuốc cảm')).to.include({source: 'manual', note: 'Loại không buồn ngủ'});
        });
      });
    });
  });

  it('saves nothing when the AI fails, answers with something unreadable, or with too little', () => {
    signIn().then(({token}) => {
      saveTrip(token).then(({tripId}) => {
        ai(suggestion());
        generate(token, tripId).its('status').should('eq', 200);
        list(token, tripId).then(before => {
          external({ai: {error: 'boom'}});
          generate(token, tripId).its('status').should('be.gte', 500);

          external({ai: {text: 'sorry, no JSON here'}});
          generate(token, tripId).then(res => {
            expect(res.status).to.eq(502);
            expect(res.body.code).to.eq('AI_INVALID_RESPONSE');
          });
          // not a list, a category that does not exist, fewer than 3 usable items
          [
            {items: 'none'},
            {items: [{name: 'A', category: 'weapons'}, {name: 'B', category: 'nonsense'}, {name: 'C', category: 'x'}]},
            {items: [{name: 'Chỉ một món', category: 'other'}]},
          ].forEach(body => {
            ai(body);
            generate(token, tripId).its('status').should('eq', 502);
          });

          list(token, tripId).its('body.packing.items').should('deep.eq', before.body.packing.items);
        });
      });
    });
  });

  it('checks the options before asking the AI', () => {
    signIn().then(({token}) => {
      saveTrip(token).then(({tripId}) => {
        generate(token, tripId, {tripType: 'space'}).then(res => {
          expect(res.status).to.eq(400);
          expect(res.body.code).to.eq('INVALID_TRIP_TYPE');
        });
        generate(token, tripId, {notes: 'x'.repeat(301)}).then(res => {
          expect(res.status).to.eq(400);
          expect(res.body.code).to.eq('INVALID_NOTES');
        });
        list(token, tripId).its('body.packing').should('eq', null);
      });
    });
  });
});

describe('Packing list: who can open it', () => {
  it('gives every person who can open the trip a list of their own; nobody sees another\'s', () => {
    group((owner, editor, viewer, tripId) => {
      addItem(owner.token, tripId, {name: 'Đồ của chủ'}).its('status').should('eq', 201);
      // the view-only member may keep a list too: it is personal, not a change to the trip
      addItem(viewer.token, tripId, {name: 'Đồ của khách'}).its('status').should('eq', 201);
      list(editor.token, tripId).its('body.packing').should('eq', null);
      addItem(editor.token, tripId, {name: 'Đồ của Lan'}).its('status').should('eq', 201);

      list(owner.token, tripId).its('body.packing.items').then(items => expect((items as any[]).map(i => i.name)).to.deep.eq(['Đồ của chủ']));
      list(viewer.token, tripId).its('body.packing.items').then(items => expect((items as any[]).map(i => i.name)).to.deep.eq(['Đồ của khách']));
      list(editor.token, tripId).its('body.packing.items').then(items => expect((items as any[]).map(i => i.name)).to.deep.eq(['Đồ của Lan']));

      // the same name is fine on two different lists
      addItem(editor.token, tripId, {name: 'Đồ của chủ'}).its('status').should('eq', 201);
    });
  });

  it('cannot touch the item of another person, even with its id', () => {
    group((owner, editor, viewer, tripId) => {
      addItem(owner.token, tripId, {name: 'Đồ của chủ'}).then(created => {
        const id = created.body.item.id as string;
        create(editor.token, tripId).its('status').should('eq', 201);
        setPacked(editor.token, tripId, id, true).its('status').should('eq', 404);
        put(url(tripId, `/items/${id}`), editor.token, {name: 'Sửa lén'}).its('status').should('eq', 404);
        del(url(tripId, `/items/${id}`), editor.token).its('status').should('eq', 404);
        list(owner.token, tripId).its('body.packing.items.0').should('include', {name: 'Đồ của chủ', packed: false});
      });
    });
  });

  it('answers 401 without a token and 404 to somebody who is not on the trip (or a trip that does not exist)', () => {
    signIn().then(owner => {
      signIn().then(stranger => {
        saveTrip(owner.token).then(({tripId}) => {
          addItem(owner.token, tripId, {name: 'Hộ chiếu'});
          list(undefined, tripId).its('status').should('eq', 401);
          list(stranger.token, tripId).its('status').should('eq', 404);
          create(stranger.token, tripId).its('status').should('eq', 404);
          addItem(stranger.token, tripId, {name: 'x'}).its('status').should('eq', 404);
          generate(stranger.token, tripId).its('status').should('eq', 404);
          post(url(tripId, '/categories'), stranger.token, {name: 'x'}).its('status').should('eq', 404);
          del(url(tripId), stranger.token).its('status').should('eq', 404);
          list(owner.token, MISSING).its('status').should('eq', 404);
        });
      });
    });
  });
});

describe('Packing list: admin', () => {
  it('sees only counts (lists, lists with AI suggestions, items), never the content of a list', () => {
    signInAdmin().then(admin => {
      signIn().then(user => {
        saveTrip(user.token).then(({tripId}) => {
          get('/admin/ai', admin.token).then(before => {
            expect(before.body.features).to.include.keys('packingLists', 'packingAiLists', 'packingItems');

            ai(suggestion());
            generate(user.token, tripId).its('status').should('eq', 200);
            addItem(user.token, tripId, {name: 'Món riêng tư'}).its('status').should('eq', 201);

            get('/admin/ai', admin.token).then(after => {
              expect(after.body.features.packingLists).to.eq(before.body.features.packingLists + 1);
              expect(after.body.features.packingAiLists).to.eq(before.body.features.packingAiLists + 1);
              expect(after.body.features.packingItems).to.eq(before.body.features.packingItems + 5);
              expect(JSON.stringify(after.body)).not.to.contain('Món riêng tư');
            });
          });
          // an admin who is not on the trip cannot open somebody's list, and a user cannot read the admin numbers
          list(admin.token, tripId).its('status').should('eq', 404);
          get('/admin/ai', user.token).its('status').should('eq', 403);
        });
      });
    });
  });
});
