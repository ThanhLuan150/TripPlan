import {beforeEach, describe, expect, it, vi} from 'vitest';
import {accessibilityApi} from '@/features/accessibility/api/accessibilityApi';
import {api} from '@/lib/apiClient';

beforeEach(() => vi.restoreAllMocks());

describe('accessibilityApi', () => {
  it('calls the accessibility routes', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue({data: {categories: ['c'], destinations: ['d']}});
    const post = vi.spyOn(api, 'post').mockResolvedValue({data: 'post'});
    const put = vi.spyOn(api, 'put').mockResolvedValue({data: 'put'});

    expect(await accessibilityApi.categories()).toEqual(['c']);
    expect(await accessibilityApi.places({q: 'a'})).toEqual(['d']);
    await accessibilityApi.preferences();
    await accessibilityApi.place('d1');
    await accessibilityApi.assessment('a1');
    expect(await accessibilityApi.assess({destinationId: 'd1'})).toBe('post');
    expect(await accessibilityApi.compare(['a', 'b'])).toBe('post');
    expect(await accessibilityApi.savePreferences({requirements: [], customRequirements: []})).toBe('put');

    expect(get.mock.calls.map(call => call[0])).toEqual([
      '/accessibility/categories',
      '/accessibility/destinations',
      '/accessibility/preferences',
      '/accessibility/destinations/d1',
      '/accessibility/assessments/a1',
    ]);
    expect(post).toHaveBeenCalledWith('/accessibility/compare', {destinationIds: ['a', 'b']});
    expect(put.mock.calls[0][0]).toBe('/accessibility/preferences');
  });
});
