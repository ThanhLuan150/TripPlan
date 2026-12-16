import {afterEach, beforeEach, describe, expect, it, vi, type MockInstance} from 'vitest';
import {tripsApi} from '@/features/trips/api/tripsApi';
import {api} from '@/lib/apiClient';

const reply = (data: unknown) => ({data}) as never;
let get: MockInstance<typeof api.get>;
let post: MockInstance<typeof api.post>;
let put: MockInstance<typeof api.put>;
let patch: MockInstance<typeof api.patch>;
let del: MockInstance<typeof api.delete>;

beforeEach(() => {
  get = vi.spyOn(api, 'get');
  post = vi.spyOn(api, 'post');
  put = vi.spyOn(api, 'put');
  patch = vi.spyOn(api, 'patch');
  del = vi.spyOn(api, 'delete');
});
afterEach(() => vi.restoreAllMocks());

const input = {name: 'Hat', category: 'clothing', quantity: 2, note: ''};

describe('tripsApi: packing list (TRIP-004)', () => {
  it('reads the list (or null when there is none) and creates / deletes it', async () => {
    get.mockResolvedValueOnce(reply({packing: {id: 'p1'}})).mockResolvedValueOnce(reply({packing: null}));
    post.mockResolvedValue(reply({created: true, packing: {id: 'p1'}}));
    del.mockResolvedValue(reply({message: 'ok'}));

    await expect(tripsApi.packing('t1')).resolves.toEqual({id: 'p1'});
    await expect(tripsApi.packing('t1')).resolves.toBeNull();
    await expect(tripsApi.createPacking('t1')).resolves.toEqual({id: 'p1'});
    await expect(tripsApi.deletePacking('t1')).resolves.toEqual({message: 'ok'});

    expect(get).toHaveBeenCalledWith('/trip-plan/t1/packing');
    expect(post).toHaveBeenCalledWith('/trip-plan/t1/packing');
    expect(del).toHaveBeenCalledWith('/trip-plan/t1/packing');
  });

  it('asks the AI for suggestions with the trip type and a note', async () => {
    const result = {packing: {id: 'p1'}, summary: {added: 3, removed: 1, kept: 2}};
    post.mockResolvedValue(reply(result));

    await expect(tripsApi.generatePacking('t1', {tripType: 'family', notes: 'baby'})).resolves.toEqual(result);

    expect(post).toHaveBeenCalledWith('/trip-plan/t1/packing/generate', {tripType: 'family', notes: 'baby'});
  });

  it('adds, edits, ticks and removes an item', async () => {
    const answer = {item: {id: 'i1'}, progress: {percent: 50}};
    post.mockResolvedValue(reply(answer));
    put.mockResolvedValue(reply(answer));
    patch.mockResolvedValue(reply(answer));
    del.mockResolvedValue(reply({progress: {percent: 0}}));

    await expect(tripsApi.addPackingItem('t1', input)).resolves.toEqual(answer);
    await expect(tripsApi.updatePackingItem('t1', 'i1', {name: 'Cap'})).resolves.toEqual(answer);
    await expect(tripsApi.setPackingItemPacked('t1', 'i1', true)).resolves.toEqual(answer);
    await expect(tripsApi.removePackingItem('t1', 'i1')).resolves.toEqual({progress: {percent: 0}});

    expect(post).toHaveBeenCalledWith('/trip-plan/t1/packing/items', input);
    expect(put).toHaveBeenCalledWith('/trip-plan/t1/packing/items/i1', {name: 'Cap'});
    expect(patch).toHaveBeenCalledWith('/trip-plan/t1/packing/items/i1/packed', {packed: true});
    expect(del).toHaveBeenCalledWith('/trip-plan/t1/packing/items/i1');
  });

  it('adds, renames and deletes an own category, unwrapping the list', async () => {
    post.mockResolvedValue(reply({packing: {id: 'p1', customCategories: [{id: 'c1', name: 'Beach'}]}}));
    put.mockResolvedValue(reply({packing: {id: 'p1', customCategories: [{id: 'c1', name: 'Sea'}]}}));
    del.mockResolvedValue(reply({packing: {id: 'p1', customCategories: []}}));

    await expect(tripsApi.addPackingCategory('t1', 'Beach')).resolves.toMatchObject({customCategories: [{name: 'Beach'}]});
    await expect(tripsApi.renamePackingCategory('t1', 'c1', 'Sea')).resolves.toMatchObject({customCategories: [{name: 'Sea'}]});
    await expect(tripsApi.removePackingCategory('t1', 'c1')).resolves.toMatchObject({customCategories: []});

    expect(post).toHaveBeenCalledWith('/trip-plan/t1/packing/categories', {name: 'Beach'});
    expect(put).toHaveBeenCalledWith('/trip-plan/t1/packing/categories/c1', {name: 'Sea'});
    expect(del).toHaveBeenCalledWith('/trip-plan/t1/packing/categories/c1');
  });
});
