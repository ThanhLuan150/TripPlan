import {PackingItem, PackingList} from '../src/api';
import {
  categoryNameError,
  emptyPackingForm,
  formOfItem,
  packingAiErrorKey,
  packingErrorKey,
  packingErrors,
  packingHintError,
  progressOf,
  toPackingInput,
  withPacked,
} from '../src/lib/packing';

const form = (over = {}) => ({...emptyPackingForm(), name: 'Passport', ...over});
const item = (id: string, category: string, packed = false): PackingItem => ({
  id,
  name: id,
  category,
  quantity: 1,
  note: '',
  packed,
  packedAt: packed ? '2026-03-01T00:00:00.000Z' : null,
  source: 'manual',
  createdAt: '2026-03-01T00:00:00.000Z',
});

describe('packing form', () => {
  it('starts on "other" (or the given category) with one piece', () => {
    expect(emptyPackingForm()).toEqual({name: '', category: 'other', quantity: '1', note: ''});
    expect(emptyPackingForm('clothing').category).toBe('clothing');
  });

  it('is filled from an item', () => {
    const jacket = {...item('i1', 'clothing'), name: 'Jacket', quantity: 2, note: 'warm'};
    expect(formOfItem(jacket)).toEqual({name: 'Jacket', category: 'clothing', quantity: '2', note: 'warm'});
  });

  it('accepts a valid form', () => {
    expect(packingErrors(form())).toEqual({});
    expect(packingErrors(form({name: 'x'.repeat(80), quantity: '99', note: 'y'.repeat(200)}))).toEqual({});
  });

  it('asks for a name and limits it to 80 characters', () => {
    expect(packingErrors(form({name: ''})).name).toBe('trips.packing.errors.nameRequired');
    expect(packingErrors(form({name: '   '})).name).toBe('trips.packing.errors.nameRequired');
    expect(packingErrors(form({name: 'x'.repeat(81)})).name).toBe('trips.packing.errors.nameLong');
  });

  it.each(['', ' ', '0', '-1', '100', '1.5', 'abc'])('rejects the quantity "%s"', quantity => {
    expect(packingErrors(form({quantity})).quantity).toBe('trips.packing.errors.quantityInvalid');
  });

  it.each(['1', '2', '99'])('accepts the quantity "%s"', quantity => {
    expect(packingErrors(form({quantity})).quantity).toBeUndefined();
  });

  it('limits the note to 200 characters', () => {
    expect(packingErrors(form({note: 'y'.repeat(201)})).note).toBe('trips.packing.errors.noteLong');
  });

  it('builds the request body: one-spaced name, number quantity, trimmed note', () => {
    expect(toPackingInput({name: '  Sun   hat ', category: 'c1', quantity: '3', note: ' wide '})).toEqual({
      name: 'Sun hat',
      category: 'c1',
      quantity: 3,
      note: 'wide',
    });
  });

  it('checks the name of an own category (1 to 40 characters) and what the AI is told (up to 300)', () => {
    expect(categoryNameError('Beach')).toBeNull();
    expect(categoryNameError('x'.repeat(40))).toBeNull();
    expect(categoryNameError('  ')).toBe('trips.packing.errors.categoryNameInvalid');
    expect(categoryNameError('x'.repeat(41))).toBe('trips.packing.errors.categoryNameInvalid');
    expect(packingHintError('')).toBeNull();
    expect(packingHintError('x'.repeat(300))).toBeNull();
    expect(packingHintError('x'.repeat(301))).toBe('trips.packing.errors.hintLong');
  });
});

describe('packing progress', () => {
  it('is empty for no items', () => {
    expect(progressOf([], [])).toEqual({total: 0, packed: 0, percent: 0, complete: false, byCategory: []});
  });

  it('counts the packed items, the rounded percent and each category that has items', () => {
    const result = progressOf([item('a', 'clothing', true), item('b', 'clothing'), item('c', 'documents')], []);
    expect(result).toMatchObject({total: 3, packed: 1, percent: 33, complete: false});
    expect(result.byCategory).toEqual([
      {category: 'clothing', total: 2, packed: 1},
      {category: 'documents', total: 1, packed: 0},
    ]);
  });

  it('is complete when everything is packed, and keeps empty own categories', () => {
    expect(progressOf([item('a', 'other', true)], [])).toMatchObject({percent: 100, complete: true});
    expect(progressOf([item('a', 'c1', true)], ['c1', 'c2']).byCategory).toEqual([
      {category: 'c1', total: 1, packed: 1},
      {category: 'c2', total: 0, packed: 0},
    ]);
  });

  const list = (items: PackingItem[]): PackingList => ({
    id: 'p1',
    tripId: 't1',
    customCategories: [{id: 'c1', name: 'Beach'}],
    aiNotes: [],
    aiGeneratedAt: null,
    items,
    progress: progressOf(items, ['c1']),
  });

  it('marks and unmarks one item and recounts, without touching the original', () => {
    const before = list([item('a', 'clothing'), item('b', 'c1')]);
    const after = withPacked(before, 'a', true);
    expect(after.items[0].packed).toBe(true);
    expect(after.items[0].packedAt).toEqual(expect.any(String));
    expect(after.items[1].packed).toBe(false);
    expect(after.progress).toMatchObject({packed: 1, percent: 50});
    expect(before.items[0].packed).toBe(false);

    const back = withPacked(after, 'a', false);
    expect(back.items[0]).toMatchObject({packed: false, packedAt: null});
    expect(back.progress.percent).toBe(0);
  });
});

describe('packing error keys', () => {
  const failure = (status?: number, code?: string) => ({response: status ? {status, data: code ? {code} : {}} : undefined});

  it('explains the AI failures: unusable answer, outage, anything else', () => {
    expect(packingAiErrorKey(failure(502, 'AI_INVALID_RESPONSE'))).toBe('trips.packing.ai.invalid');
    expect(packingAiErrorKey(failure(502))).toBe('trips.packing.ai.invalid');
    expect(packingAiErrorKey(failure(503, 'AI_UNAVAILABLE'))).toBe('trips.packing.ai.unavailable');
    expect(packingAiErrorKey(failure(500))).toBe('trips.packing.ai.failed');
    expect(packingAiErrorKey(new Error('network'))).toBe('trips.packing.ai.failed');
  });

  it('explains what the backend refused in the app words, or says nothing', () => {
    expect(packingErrorKey(failure(409, 'ITEM_EXISTS'))).toBe('trips.packing.errors.duplicate');
    expect(packingErrorKey(failure(400, 'LIMIT'))).toBe('trips.packing.errors.limit');
    expect(packingErrorKey(failure(409, 'CATEGORY_EXISTS'))).toBe('trips.packing.errors.categoryExists');
    expect(packingErrorKey(failure(400, 'SOMETHING_ELSE'))).toBeNull();
    expect(packingErrorKey(failure(500))).toBeNull();
    expect(packingErrorKey(new Error('x'))).toBeNull();
  });
});
