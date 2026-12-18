import {afterEach, beforeEach, describe, expect, it, vi, type MockInstance} from 'vitest';
import {api} from '@/lib/apiClient';
import {searchApi} from '@/features/search/api/searchApi';
import {placeLink, postLink, searchLink, suggestionLink, tripLink, userLink} from '@/features/search/links';
import type {PlaceHit, PostHit, TripHit, UserHit} from '@/features/search/types';

const reply = (data: unknown) => ({data}) as never;
let get: MockInstance<typeof api.get>;

beforeEach(() => {
  get = vi.spyOn(api, 'get');
});
afterEach(() => vi.restoreAllMocks());

describe('searchApi', () => {
  it('searches one type with the page and the page size', async () => {
    get.mockResolvedValue(reply({q: 'huế', groups: {}}));

    await expect(searchApi.search('huế', 'posts', 3)).resolves.toEqual({q: 'huế', groups: {}});
    expect(get).toHaveBeenCalledWith('/search', {params: {q: 'huế', type: 'posts', page: 3, limit: 10}});
  });

  it('searches every type on page 1 by default', async () => {
    get.mockResolvedValue(reply({}));

    await searchApi.search('huế');

    expect(get).toHaveBeenCalledWith('/search', {params: {q: 'huế', type: 'all', page: 1, limit: 10}});
  });

  it('suggests and lists popular keywords', async () => {
    get.mockResolvedValueOnce(reply({items: [{type: 'trips', id: 't1', label: 'Huế', subtitle: ''}]}));
    get.mockResolvedValueOnce(reply({items: [{keyword: 'Đà Nẵng'}]}));

    expect(await searchApi.suggest('hu')).toHaveLength(1);
    expect(await searchApi.popular()).toEqual([{keyword: 'Đà Nẵng'}]);
    expect(get).toHaveBeenNthCalledWith(1, '/search/suggest', {params: {q: 'hu'}});
    expect(get).toHaveBeenNthCalledWith(2, '/search/popular');
  });
});

describe('search links', () => {
  it('opens every kind of result on its own page', () => {
    expect(tripLink({id: 't1'} as TripHit)).toBe('/assistant/trips/t1');
    expect(postLink({id: 'p1'} as PostHit)).toBe('/trip/p1');
    expect(userLink({id: 'u1'} as UserHit)).toBe('/user/u1');
    expect(placeLink({source: 'destination', name: 'Đà Lạt'} as PlaceHit)).toBe(`/destination/${encodeURIComponent('Đà Lạt')}`);
    expect(placeLink({source: 'trip', name: 'Hồ', tripId: 't1', tripAccess: 'own'} as PlaceHit)).toBe('/assistant/trips/t1');
    expect(placeLink({source: 'trip', name: 'Hồ', tripId: 't1', tripAccess: 'member'} as PlaceHit)).toBe('/assistant/trips/t1');
    expect(placeLink({source: 'trip', name: 'Hồ', tripId: 't2', tripAccess: 'public'} as PlaceHit)).toBe('/trip/t2');
  });

  it('opens a suggestion and builds the search page address', () => {
    expect(suggestionLink({type: 'trips', id: 't1', label: 'x', subtitle: ''})).toBe('/assistant/trips/t1');
    expect(suggestionLink({type: 'places', id: 'destination:Huế', label: 'Huế', subtitle: ''})).toBe(`/destination/${encodeURIComponent('Huế')}`);
    expect(suggestionLink({type: 'places', id: 'c1', label: 'Hồ Tây', subtitle: ''})).toBe(`/search?q=${encodeURIComponent('Hồ Tây')}&type=places`);
    expect(searchLink('a b')).toBe('/search?q=a%20b');
    expect(searchLink('a', 'users')).toBe('/search?q=a&type=users');
    expect(searchLink('a', 'all')).toBe('/search?q=a');
  });
});

describe('tripsApi.setDescription', () => {
  it('puts the text on the trip', async () => {
    const {tripsApi} = await import('@/features/trips/api/tripsApi');
    const put = vi.spyOn(api, 'put').mockResolvedValue({data: {description: 'x'}} as never);

    await expect(tripsApi.setDescription('t1', 'x')).resolves.toEqual({description: 'x'});
    expect(put).toHaveBeenCalledWith('/trip-plan/t1/description', {description: 'x'});
  });
});
