import {globalSearchApi} from '../src/api';
import {api} from '../src/lib/apiClient';

describe('globalSearchApi', () => {
  afterEach(() => jest.restoreAllMocks());

  it('searches one type with the page and the page size', async () => {
    const get = jest.spyOn(api, 'get').mockResolvedValue({data: {q: 'huế'}} as never);

    await expect(globalSearchApi.search('huế', 'posts', 2)).resolves.toEqual({q: 'huế'});
    expect(get).toHaveBeenCalledWith('/search', {params: {q: 'huế', type: 'posts', page: 2, limit: 10}});
    await globalSearchApi.search('huế');
    expect(get).toHaveBeenLastCalledWith('/search', {params: {q: 'huế', type: 'all', page: 1, limit: 10}});
  });

  it('suggests and lists popular keywords', async () => {
    const get = jest.spyOn(api, 'get');
    get.mockResolvedValueOnce({data: {items: [{type: 'trips', id: 't1', label: 'x', subtitle: ''}]}} as never);
    get.mockResolvedValueOnce({data: {items: [{keyword: 'Huế'}]}} as never);

    expect(await globalSearchApi.suggest('hu')).toHaveLength(1);
    expect(await globalSearchApi.popular()).toEqual([{keyword: 'Huế'}]);
    expect(get).toHaveBeenNthCalledWith(1, '/search/suggest', {params: {q: 'hu'}});
    expect(get).toHaveBeenNthCalledWith(2, '/search/popular');
  });
});
