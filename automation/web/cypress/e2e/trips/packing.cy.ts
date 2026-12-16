import {tripDetail, trips} from '../../support/fixtures';
import {expectCall, expectNoCall, mockApi, signIn, t, visit} from '../../support/helpers';

// TRIP-004: the packing list and travel checklist on the trip page, in the browser (the backend is mocked): create the
// list, add an item, mark / unmark it as packed (the progress follows), AI suggestions, own categories.
type Item = {
  id: string; name: string; category: string; quantity: number; note: string; packed: boolean;
  packedAt: string | null; source: 'ai' | 'manual'; createdAt: string;
};

const noSpending = {
  currency: 'VND', count: 0, total: 0, budget: null, remaining: null, percentUsed: null, status: 'none',
  comparison: [], byCategory: [], byDay: [],
};
const base = {
  'GET /trip-plan/get-trip/t1': {tripDatas: tripDetail},
  'GET /trip-plan/get-trip': {dataTrip: trips},
  'GET /trip-plan/t1/expenses': {currency: 'VND', total: 0, expenses: []},
  'GET /trip-plan/t1/expenses/summary': noSpending,
};

const item = (id: string, name: string, category: string, extra: Partial<Item> = {}): Item => ({
  id, name, category, quantity: 1, note: '', packed: false, packedAt: null, source: 'manual',
  createdAt: '2026-03-01T00:00:00.000Z', ...extra,
});

// A small stand-in for the backend: it keeps the list and answers like the real API does (progress included).
const backend = (start: {exists: boolean; items?: Item[]; customCategories?: {id: string; name: string}[]} = {exists: false}) => {
  const state = {
    exists: start.exists,
    items: start.items ?? [],
    customCategories: start.customCategories ?? [],
    aiNotes: [] as string[],
    aiGeneratedAt: null as string | null,
    next: 1,
  };
  const progress = () => {
    const total = state.items.length;
    const packed = state.items.filter(i => i.packed).length;
    const ids = [...['clothing', 'toiletries', 'medical', 'documents', 'electronics', 'accessories', 'other'], ...state.customCategories.map(c => c.id)];
    const byCategory = ids
      .map(category => {
        const inside = state.items.filter(i => i.category === category);
        return {category, total: inside.length, packed: inside.filter(i => i.packed).length};
      })
      .filter(row => row.total > 0 || state.customCategories.some(c => c.id === row.category));
    return {total, packed, percent: total ? Math.round((packed * 100) / total) : 0, complete: total > 0 && packed === total, byCategory};
  };
  const list = () =>
    state.exists
      ? {id: 'p1', tripId: 't1', customCategories: state.customCategories, aiNotes: state.aiNotes, aiGeneratedAt: state.aiGeneratedAt, items: state.items, progress: progress()}
      : null;
  const find = (path: string) => state.items.find(i => path.includes(`/items/${i.id}`))!;

  const routes = {
    ...base,
    'GET /trip-plan/t1/packing': () => ({packing: list()}),
    'POST /trip-plan/t1/packing': () => {
      state.exists = true;
      return {created: true, packing: list()};
    },
    'DELETE /trip-plan/t1/packing': () => {
      state.exists = false;
      state.items = [];
      return {message: 'ok'};
    },
    'POST /trip-plan/t1/packing/items': (call: {body: Partial<Item>}) => {
      const created = item(`i${state.next++}`, call.body.name!, call.body.category!, {quantity: call.body.quantity, note: call.body.note});
      state.items = [...state.items, created];
      return {item: created, progress: progress()};
    },
    'PATCH /trip-plan/t1/packing/items/i1/packed': (call: {path: string; body: {packed: boolean}}) => {
      const target = find(call.path);
      target.packed = call.body.packed;
      target.packedAt = call.body.packed ? '2026-03-02T08:00:00.000Z' : null;
      return {item: target, progress: progress()};
    },
    'DELETE /trip-plan/t1/packing/items/i1': (call: {path: string}) => {
      state.items = state.items.filter(i => i !== find(call.path));
      return {progress: progress()};
    },
    'POST /trip-plan/t1/packing/generate': () => {
      const added = [item('a1', 'Áo mưa', 'clothing', {source: 'ai'}), item('a2', 'Thuốc cảm', 'medical', {source: 'ai'})];
      state.exists = true;
      state.items = [...state.items.filter(i => i.source !== 'ai' || i.packed), ...added];
      state.aiNotes = ['Mùa mưa: nên mang áo mưa'];
      state.aiGeneratedAt = '2026-03-02T08:00:00.000Z';
      return {packing: list(), summary: {added: 2, removed: 0, kept: 0}};
    },
    'POST /trip-plan/t1/packing/categories': (call: {body: {name: string}}) => {
      state.customCategories = [...state.customCategories, {id: 'c1', name: call.body.name}];
      return {packing: list()};
    },
    'DELETE /trip-plan/t1/packing/categories/c1': () => {
      state.items = state.items.map(i => (i.category === 'c1' ? {...i, category: 'other'} : i));
      state.customCategories = [];
      return {packing: list()};
    },
  };
  return {state, routes};
};

describe('packing list on the trip page', () => {
  beforeEach(() => {
    signIn();
  });

  it('creates the list, adds an item and marks it as packed, then unmarks it: the progress follows', () => {
    const {routes} = backend();
    const calls = mockApi(routes);
    visit('/assistant/trips/t1');

    // no list yet
    cy.findByTestId('packing-empty').should('be.visible');
    cy.findByRole('button', {name: t('trips.packing.add')}).should('not.exist');
    cy.findByRole('button', {name: t('trips.packing.create')}).click();
    expectCall(calls, 'POST', '/trip-plan/t1/packing');
    cy.findByText(t('trips.packing.progress.none')).should('be.visible');

    // the form refuses an empty name, then adds a passport in "documents"
    cy.findByRole('button', {name: t('trips.packing.add')}).click();
    cy.findByRole('button', {name: t('trips.packing.form.save')}).click();
    cy.findByText(t('trips.packing.errors.nameRequired')).should('be.visible');
    expectNoCall(calls, 'POST', '/trip-plan/t1/packing/items');
    cy.findByLabelText(t('trips.packing.form.name')).type('Hộ chiếu');
    cy.findByRole('button', {name: t('trips.packing.form.category')}).click();
    cy.findByRole('listbox', {name: t('trips.packing.form.category')}).findByRole('button', {name: t('trips.packing.categories.documents')}).click();
    cy.findByRole('button', {name: t('trips.packing.form.save')}).click();
    expectCall(calls, 'POST', '/trip-plan/t1/packing/items')
      .its('body')
      .should('deep.include', {name: 'Hộ chiếu', category: 'documents', quantity: 1});
    cy.findByRole('checkbox', {name: 'Hộ chiếu'}).should('not.be.checked');
    cy.findByTestId('packing-percent').should('have.text', '0%');

    // marked as prepared: 100 %, then back to 0 %
    cy.findByRole('checkbox', {name: 'Hộ chiếu'}).check();
    expectCall(calls, 'PATCH', '/trip-plan/t1/packing/items/i1/packed').its('body').should('deep.eq', {packed: true});
    cy.findByRole('checkbox', {name: 'Hộ chiếu'}).should('be.checked');
    cy.findByTestId('packing-percent').should('have.text', '100%');
    cy.findByText(t('trips.packing.progress.complete')).should('be.visible');
    cy.findByRole('checkbox', {name: 'Hộ chiếu'}).uncheck();
    expectCall(calls, 'PATCH', '/trip-plan/t1/packing/items/i1/packed', 2).its('body').should('deep.eq', {packed: false});
    cy.findByTestId('packing-percent').should('have.text', '0%');
  });

  it('shows the items by category with the progress, and can hide what is already packed', () => {
    const {routes} = backend({
      exists: true,
      items: [item('i1', 'Áo thun', 'clothing', {quantity: 3}), item('i2', 'Hộ chiếu', 'documents', {packed: true})],
    });
    mockApi(routes);
    visit('/assistant/trips/t1');

    cy.findByTestId('packing-group-clothing').should('contain.text', 'Áo thun').and('contain.text', '×3');
    cy.findByTestId('packing-group-documents').should('contain.text', 'Hộ chiếu');
    cy.findByTestId('packing-percent').should('have.text', '50%');
    cy.findByText(t('trips.packing.progress.count', {packed: 1, total: 2})).should('be.visible');

    cy.findByRole('checkbox', {name: t('trips.packing.onlyOpen')}).check();
    cy.findByRole('checkbox', {name: 'Hộ chiếu'}).should('not.exist');
    cy.findByRole('checkbox', {name: 'Áo thun'}).should('be.visible');
  });

  it('deletes an item at once, without a confirmation', () => {
    const {routes} = backend({exists: true, items: [item('i1', 'Áo thun', 'clothing')]});
    const calls = mockApi(routes);
    visit('/assistant/trips/t1');

    cy.findByRole('button', {name: `${t('trips.packing.remove')}: Áo thun`}).click();

    cy.findByRole('dialog').should('not.exist');
    expectCall(calls, 'DELETE', '/trip-plan/t1/packing/items/i1');
    cy.findByRole('checkbox', {name: 'Áo thun'}).should('not.exist');
  });

  it('asks the AI for suggestions, shows them with its notes, and asks before replacing them', () => {
    const {routes} = backend();
    const calls = mockApi(routes);
    visit('/assistant/trips/t1');

    cy.findByRole('group', {name: t('trips.packing.ai.title')}).should('be.visible');
    cy.findByRole('button', {name: t('trips.packing.ai.tripType')}).click();
    cy.findByRole('listbox', {name: t('trips.packing.ai.tripType')}).findByRole('button', {name: t('trips.packing.ai.types.family')}).click();
    cy.findByLabelText(t('trips.packing.ai.notes')).type('đi cùng em bé');
    cy.findByRole('button', {name: t('trips.packing.ai.generate')}).click();

    expectCall(calls, 'POST', '/trip-plan/t1/packing/generate').its('body').should('deep.eq', {tripType: 'family', notes: 'đi cùng em bé'});
    cy.findByText(t('trips.packing.ai.done', {added: 2, removed: 0})).should('be.visible');
    cy.findByRole('checkbox', {name: 'Áo mưa'}).should('be.visible');
    cy.findByTestId('packing-group-medical').should('contain.text', 'Thuốc cảm');
    cy.findByTestId('packing-ai-notes').should('contain.text', 'Mùa mưa: nên mang áo mưa');

    // suggestions that are not packed would be replaced: the person is asked first
    cy.findByRole('button', {name: t('trips.packing.ai.regenerate')}).click();
    cy.findByRole('dialog').should('contain.text', t('trips.packing.ai.regenerateText'));
    cy.findByRole('button', {name: t('common.cancel')}).click();
    cy.then(() => expect(calls.filter(c => c.path === '/trip-plan/t1/packing/generate')).to.have.length(1));
    cy.findByRole('button', {name: t('trips.packing.ai.regenerate')}).click();
    cy.findByRole('dialog').findByRole('button', {name: t('trips.packing.ai.regenerate')}).click();
    expectCall(calls, 'POST', '/trip-plan/t1/packing/generate', 2);
  });

  it('adds an own category and deletes it after a confirmation', () => {
    const {routes} = backend({exists: true, items: [item('i1', 'Áo thun', 'clothing')]});
    const calls = mockApi(routes);
    visit('/assistant/trips/t1');

    cy.findByLabelText(t('trips.packing.categoryManager.title')).type('Đồ đi biển');
    cy.findByRole('button', {name: t('trips.packing.categoryManager.add')}).click();
    expectCall(calls, 'POST', '/trip-plan/t1/packing/categories').its('body').should('deep.eq', {name: 'Đồ đi biển'});
    cy.findByTestId('packing-group-c1').should('contain.text', 'Đồ đi biển').and('contain.text', t('trips.packing.emptyCategory'));

    cy.findByRole('button', {name: `${t('trips.packing.categoryManager.delete')}: Đồ đi biển`}).click();
    cy.findByRole('dialog').should('contain.text', t('trips.packing.categoryManager.deleteText', {name: 'Đồ đi biển'}));
    cy.findByRole('dialog').findByRole('button', {name: t('common.delete')}).click();
    expectCall(calls, 'DELETE', '/trip-plan/t1/packing/categories/c1');
    cy.findByTestId('packing-group-c1').should('not.exist');
  });

  it('deletes the whole list after a confirmation and goes back to the empty state', () => {
    const {routes} = backend({exists: true, items: [item('i1', 'Áo thun', 'clothing')]});
    const calls = mockApi(routes);
    visit('/assistant/trips/t1');

    cy.findByRole('button', {name: t('trips.packing.deleteList')}).click();
    cy.findByRole('dialog').findByRole('button', {name: t('common.delete')}).click();

    expectCall(calls, 'DELETE', '/trip-plan/t1/packing');
    cy.findByTestId('packing-empty').should('be.visible');
  });
});
