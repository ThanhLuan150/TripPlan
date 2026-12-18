import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import SearchPage from '@/features/search/pages/SearchPage';
import {searchApi} from '@/features/search/api/searchApi';
import {searchHistoryApi} from '@/features/trips/api/searchHistoryApi';
import type {SearchResponse} from '@/features/search/types';
import {httpError, pending, renderWithProviders, t} from '../../utils/render';

vi.mock('@/features/search/api/searchApi', async importOriginal => ({
  ...(await importOriginal<object>()),
  searchApi: {search: vi.fn(), suggest: vi.fn(), popular: vi.fn()},
}));
vi.mock('@/features/trips/api/searchHistoryApi', async importOriginal => ({
  ...(await importOriginal<object>()),
  searchHistoryApi: {list: vi.fn(), record: vi.fn(), remove: vi.fn(), clear: vi.fn()},
}));

const trip = {id: 't1', nameTrip: 'Huế 3 ngày', location: 'Huế', imageUrl: '', visibility: 'private' as const, description: 'ăn bún bò', role: 'owner' as const};
const post = {id: 'p1', nameTrip: 'Huế mộng mơ', location: 'Huế', content: 'rất đẹp', image: '', audience: 'public' as const, author: {id: 'u2', fullname: 'Lan Anh', image: ''}, mine: false};
const person = {id: 'u2', fullname: 'Lan Anh', username: 'lan', image: '', experience: 120, following: false};
const place = {id: 'c1', source: 'trip' as const, name: 'Hồ Tây', city: 'Hà Nội', country: 'Việt Nam', kind: 'park', tripId: 't1', tripName: 'Huế 3 ngày', tripAccess: 'own' as const};
const destination = {id: 'destination:Huế', source: 'destination' as const, name: 'Huế', city: 'Huế', country: 'Việt Nam', kind: 'destination'};

const response = (extra: Partial<SearchResponse> = {}): SearchResponse => ({
  q: 'huế',
  type: 'all',
  page: 1,
  limit: 5,
  counts: {trips: 1, posts: 1, users: 1, places: 2},
  groups: {
    trips: {items: [trip], total: 1},
    posts: {items: [post], total: 1},
    users: {items: [person], total: 1},
    places: {items: [destination, place], total: 2},
  },
  ...extra,
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(searchApi.suggest).mockResolvedValue([]);
  vi.mocked(searchApi.popular).mockResolvedValue([]);
  vi.mocked(searchHistoryApi.list).mockResolvedValue({limit: 20, items: []});
  vi.mocked(searchHistoryApi.record).mockResolvedValue({message: 'ok'});
});

describe('SearchPage results', () => {
  it('shows every category of results with links to each item and records the search', async () => {
    vi.mocked(searchApi.search).mockResolvedValue(response());
    renderWithProviders(<SearchPage />, {route: '/search', search: '?q=hu%E1%BA%BF'});

    expect(await screen.findByText('Huế 3 ngày', {selector: 'span'})).toBeInTheDocument();
    expect(searchApi.search).toHaveBeenCalledWith('huế', 'all', 1);
    for (const group of ['trips', 'posts', 'users', 'places'] as const) {
      expect(screen.getByRole('heading', {name: t(`search.types.${group}`)})).toBeInTheDocument();
    }
    expect(screen.getByRole('link', {name: /^Huế 3 ngày/})).toHaveAttribute('href', '/assistant/trips/t1');
    expect(screen.getByRole('link', {name: /Huế mộng mơ/})).toHaveAttribute('href', '/trip/p1');
    expect(screen.getByRole('link', {name: /@lan/})).toHaveAttribute('href', '/user/u2');
    expect(screen.getByRole('link', {name: /Hồ Tây/})).toHaveAttribute('href', '/assistant/trips/t1');
    expect(screen.getByRole('link', {name: new RegExp(`${t('search.kinds.destination')}`)})).toHaveAttribute('href', `/destination/${encodeURIComponent('Huế')}`);
    await waitFor(() => expect(searchHistoryApi.record).toHaveBeenCalledWith('huế'));
  });

  it('filters by type: asks for that type only and shows its count on the chip', async () => {
    vi.mocked(searchApi.search).mockResolvedValue(response());
    renderWithProviders(<SearchPage />, {route: '/search', search: '?q=hu%E1%BA%BF'});
    await screen.findByText('Huế mộng mơ');

    vi.mocked(searchApi.search).mockResolvedValue(
      response({type: 'posts', limit: 10, groups: {posts: {items: [post], total: 1}}, counts: {posts: 1}}),
    );
    await userEvent.click(screen.getByRole('button', {name: new RegExp(t('search.types.posts'))}));

    await waitFor(() => expect(searchApi.search).toHaveBeenLastCalledWith('huế', 'posts', 1));
    expect(screen.queryByRole('heading', {name: t('search.types.trips')})).toBeNull();
    expect(screen.getByRole('button', {name: new RegExp(t('search.types.posts'))})).toHaveAttribute('aria-pressed', 'true');
  });

  it('opens one type from "see all" and paginates it', async () => {
    vi.mocked(searchApi.search).mockResolvedValue(
      response({groups: {trips: {items: [trip], total: 7}}, counts: {trips: 7}}),
    );
    renderWithProviders(<SearchPage />, {route: '/search', search: '?q=hu%E1%BA%BF&type=trips'});

    expect(await screen.findByText('Huế 3 ngày', {selector: 'span'})).toBeInTheDocument();
    expect(searchApi.search).toHaveBeenCalledWith('huế', 'trips', 1);
    vi.mocked(searchApi.search).mockClear();
    await userEvent.click(screen.getByRole('button', {name: t('community.people.next')}));

    await waitFor(() => expect(searchApi.search).toHaveBeenCalledWith('huế', 'trips', 2));
  });

  it('"see all" of the all tab switches to that type', async () => {
    vi.mocked(searchApi.search).mockResolvedValue(response({groups: {trips: {items: [trip], total: 9}}, counts: {trips: 9}}));
    renderWithProviders(<SearchPage />, {route: '/search', search: '?q=hu%E1%BA%BF'});

    await userEvent.click(await screen.findByRole('button', {name: t('search.seeAll', {count: 9})}));

    await waitFor(() => expect(searchApi.search).toHaveBeenLastCalledWith('huế', 'trips', 1));
  });

  it('shows the loading state, then the empty state with no result', async () => {
    vi.mocked(searchApi.search).mockReturnValueOnce(pending());
    const {unmount} = renderWithProviders(<SearchPage />, {route: '/search', search: '?q=zzzz'});
    expect(await screen.findByRole('progressbar')).toBeInTheDocument();
    unmount();

    vi.mocked(searchApi.search).mockResolvedValue(
      response({q: 'zzzz', counts: {trips: 0, posts: 0, users: 0, places: 0}, groups: {trips: {items: [], total: 0}, posts: {items: [], total: 0}, users: {items: [], total: 0}, places: {items: [], total: 0}}}),
    );
    renderWithProviders(<SearchPage />, {route: '/search', search: '?q=zzzz'});

    expect(await screen.findByText(t('search.empty', {q: 'zzzz'}))).toBeInTheDocument();
    expect(screen.getByText(t('search.emptyHint'))).toBeInTheDocument();
  });

  it('shows an error with a retry', async () => {
    vi.mocked(searchApi.search).mockRejectedValueOnce(httpError(500));
    renderWithProviders(<SearchPage />, {route: '/search', search: '?q=huế'});

    expect(await screen.findByText(t('search.failed'))).toBeInTheDocument();
    vi.mocked(searchApi.search).mockResolvedValue(response());
    await userEvent.click(screen.getByRole('button', {name: t('common.retry')}));

    expect(await screen.findByText('Huế mộng mơ')).toBeInTheDocument();
  });

  it('does not search for a keyword that is too short (and an unknown type counts as all)', async () => {
    renderWithProviders(<SearchPage />, {route: '/search', search: '?q=a&type=admins'});

    expect(await screen.findByText(t('search.hint', {min: 2}))).toBeInTheDocument();
    expect(searchApi.search).not.toHaveBeenCalled();
    expect(searchHistoryApi.record).not.toHaveBeenCalled();
  });
});

describe('SearchPage history', () => {
  const history = {limit: 20, items: [{id: 's1', keyword: 'Sa Pa', searchedAt: '2026-01-01'}, {id: 's2', keyword: 'Hội An', searchedAt: '2026-01-01'}]};

  it('without a keyword it lists the search history and the popular keywords as links', async () => {
    vi.mocked(searchHistoryApi.list).mockResolvedValue(history);
    vi.mocked(searchApi.popular).mockResolvedValue([{keyword: 'Phú Quốc'}]);
    renderWithProviders(<SearchPage />, {route: '/search'});

    expect(await screen.findByRole('link', {name: /Sa Pa/})).toHaveAttribute('href', `/search?q=${encodeURIComponent('Sa Pa')}`);
    expect(screen.getByRole('link', {name: 'Phú Quốc'})).toHaveAttribute('href', `/search?q=${encodeURIComponent('Phú Quốc')}`);
    expect(searchApi.search).not.toHaveBeenCalled();
  });

  it('removes one keyword of the history', async () => {
    vi.mocked(searchHistoryApi.list).mockResolvedValue(history);
    vi.mocked(searchHistoryApi.remove).mockResolvedValue({message: 'ok'});
    renderWithProviders(<SearchPage />, {route: '/search'});

    await userEvent.click(await screen.findByRole('button', {name: t('search.history.remove', {keyword: 'Hội An'})}));

    await waitFor(() => expect(searchHistoryApi.remove).toHaveBeenCalledWith('s2'));
  });

  it('clears the whole history only after the user confirms (no browser confirm)', async () => {
    vi.mocked(searchHistoryApi.list).mockResolvedValue(history);
    vi.mocked(searchHistoryApi.clear).mockResolvedValue({message: 'ok'});
    const confirm = vi.spyOn(window, 'confirm');
    renderWithProviders(<SearchPage />, {route: '/search'});

    await userEvent.click(await screen.findByRole('button', {name: t('search.history.clearAll')}));
    expect(searchHistoryApi.clear).not.toHaveBeenCalled();
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', {name: t('search.history.clearAction')}));

    await waitFor(() => expect(searchHistoryApi.clear).toHaveBeenCalled());
    expect(confirm).not.toHaveBeenCalled();
  });

  it('keeps the history when the user cancels, and reports a failure', async () => {
    vi.mocked(searchHistoryApi.list).mockResolvedValue(history);
    vi.mocked(searchHistoryApi.clear).mockRejectedValue(httpError(500));
    renderWithProviders(<SearchPage />, {route: '/search'});

    await userEvent.click(await screen.findByRole('button', {name: t('search.history.clearAll')}));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', {name: t('common.cancel')}));
    expect(searchHistoryApi.clear).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', {name: t('search.history.clearAll')}));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', {name: t('search.history.clearAction')}));
    expect(await screen.findByText(t('common.failed'))).toBeInTheDocument();
  });
});
