import {afterEach, beforeEach, describe, expect, it, vi, type MockInstance} from 'vitest';
import {api} from '@/lib/apiClient';
import {recentApi} from '@/features/destinations/recent';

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

describe('recentApi', () => {
  it('records a visit with only the destination name', async () => {
    post.mockResolvedValue(reply({message: 'ok'}));

    await expect(recentApi.record('Hà Giang')).resolves.toEqual({message: 'ok'});
    expect(post).toHaveBeenCalledWith('/recent-destinations', {destination: 'Hà Giang'});
  });

  it('lists the own history', async () => {
    get.mockResolvedValue(reply({limit: 20, items: [{id: 'r1', destination: 'Hà Nội', viewedAt: '2026-03-01T09:00:00.000Z'}]}));

    const result = await recentApi.list();

    expect(get).toHaveBeenCalledWith('/recent-destinations');
    expect(result.items[0].destination).toBe('Hà Nội');
  });

  it('removes one entry and clears all', async () => {
    del.mockResolvedValue(reply({message: 'ok'}));

    await recentApi.remove('r1');
    await recentApi.clear();

    expect(del).toHaveBeenNthCalledWith(1, '/recent-destinations/r1');
    expect(del).toHaveBeenNthCalledWith(2, '/recent-destinations');
  });
});
