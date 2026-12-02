import {afterEach, beforeEach, describe, expect, it, vi, type MockInstance} from 'vitest';
import {api} from '@/lib/apiClient';
import {searchHistoryApi} from '@/features/trips/api/searchHistoryApi';

const reply = (data: unknown) => ({data}) as never;
let get: MockInstance<typeof api.get>;
let post: MockInstance<typeof api.post>;
let del: MockInstance<typeof api.delete>;

beforeEach(() => {
  get = vi.spyOn(api, 'get');
  post = vi.spyOn(api, 'post');
  del = vi.spyOn(api, 'delete');
});

afterEach(() => vi.restoreAllMocks());

describe('searchHistoryApi', () => {
  it('records a search with only the keyword', async () => {
    post.mockResolvedValue(reply({message: 'ok'}));

    await expect(searchHistoryApi.record('Đà Lạt')).resolves.toEqual({message: 'ok'});
    expect(post).toHaveBeenCalledWith('/search-history', {keyword: 'Đà Lạt'});
  });

  it('lists the own history', async () => {
    get.mockResolvedValue(reply({limit: 20, items: [{id: 's1', keyword: 'Huế', searchedAt: '2026-03-01T09:00:00.000Z'}]}));

    const result = await searchHistoryApi.list();

    expect(get).toHaveBeenCalledWith('/search-history');
    expect(result.items[0].keyword).toBe('Huế');
  });

  it('removes one keyword and clears all', async () => {
    del.mockResolvedValue(reply({message: 'ok'}));

    await searchHistoryApi.remove('s1');
    await searchHistoryApi.clear();

    expect(del).toHaveBeenNthCalledWith(1, '/search-history/s1');
    expect(del).toHaveBeenNthCalledWith(2, '/search-history');
  });
});
