import {screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import GlobalSearchBox from '@/features/search/components/GlobalSearchBox';
import {searchApi} from '@/features/search/api/searchApi';
import {searchHistoryApi} from '@/features/trips/api/searchHistoryApi';
import {currentPath, currentSearch, renderWithProviders, t} from '../../utils/render';

vi.mock('@/features/search/api/searchApi', async importOriginal => ({
  ...(await importOriginal<object>()),
  searchApi: {search: vi.fn(), suggest: vi.fn(), popular: vi.fn()},
}));
vi.mock('@/features/trips/api/searchHistoryApi', async importOriginal => ({
  ...(await importOriginal<object>()),
  searchHistoryApi: {list: vi.fn(), record: vi.fn(), remove: vi.fn(), clear: vi.fn()},
}));

const box = () => screen.getByRole('combobox', {name: t('search.box.label')});

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(searchApi.suggest).mockResolvedValue([]);
  vi.mocked(searchApi.popular).mockResolvedValue([]);
  vi.mocked(searchHistoryApi.list).mockResolvedValue({limit: 20, items: []});
});

describe('GlobalSearchBox', () => {
  it('waits for the user to stop typing, then suggests every kind of result', async () => {
    vi.mocked(searchApi.suggest).mockResolvedValue([
      {type: 'trips', id: 't1', label: 'Huế 3 ngày', subtitle: 'Huế'},
      {type: 'users', id: 'u1', label: 'Huế Lan', subtitle: '@hue'},
    ]);
    renderWithProviders(<GlobalSearchBox />, {route: '/home'});

    await userEvent.type(box(), 'hu');

    expect(await screen.findByText('Huế 3 ngày')).toBeInTheDocument();
    expect(screen.getByText('Huế Lan')).toBeInTheDocument();
    expect(screen.getByText(`${t('search.types.users')} · @hue`)).toBeInTheDocument();
    // one request for the whole word, not one per key
    expect(searchApi.suggest).toHaveBeenCalledTimes(1);
    expect(searchApi.suggest).toHaveBeenCalledWith('hu');
  });

  it('does not ask the server for one character', async () => {
    renderWithProviders(<GlobalSearchBox />, {route: '/home'});

    await userEvent.type(box(), 'h');
    await new Promise(resolve => setTimeout(resolve, 450));

    expect(searchApi.suggest).not.toHaveBeenCalled();
  });

  it('opens the results page on Enter, with the keyword trimmed', async () => {
    renderWithProviders(<GlobalSearchBox />, {route: '/home'});

    await userEvent.type(box(), '  đà   lạt {Enter}');

    expect(await currentPath()).toBe('/search');
    expect(await currentSearch()).toBe(`?q=${encodeURIComponent('đà lạt')}`);
  });

  it('does nothing on Enter for a keyword that is too short', async () => {
    renderWithProviders(<GlobalSearchBox />, {route: '/home'});

    await userEvent.type(box(), 'a{Enter}');

    expect(screen.queryByTestId('location')).toBeNull();
  });

  it('opens a suggestion with the keyboard', async () => {
    vi.mocked(searchApi.suggest).mockResolvedValue([{type: 'posts', id: 'p1', label: 'Bài Huế', subtitle: 'Lan'}]);
    renderWithProviders(<GlobalSearchBox />, {route: '/home'});
    await userEvent.type(box(), 'hu');
    await screen.findByText('Bài Huế');

    await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}');

    expect(await currentPath()).toBe('/trip/p1');
  });

  it('while empty it offers the recent searches and the popular keywords', async () => {
    vi.mocked(searchHistoryApi.list).mockResolvedValue({limit: 20, items: [{id: 's1', keyword: 'Sa Pa', searchedAt: '2026-01-01'}]});
    vi.mocked(searchApi.popular).mockResolvedValue([{keyword: 'Phú Quốc'}]);
    renderWithProviders(<GlobalSearchBox />, {route: '/home'});

    await userEvent.click(box());

    expect(await screen.findByText('Sa Pa')).toBeInTheDocument();
    expect(screen.getByText('Phú Quốc')).toBeInTheDocument();
    await userEvent.click(screen.getByText('Phú Quốc'));
    expect(await currentSearch()).toBe(`?q=${encodeURIComponent('Phú Quốc')}`);
  });

  it('shows no list while empty with nothing to offer, closes on Escape and clears', async () => {
    vi.mocked(searchApi.suggest).mockResolvedValue([{type: 'trips', id: 't1', label: 'Huế', subtitle: ''}]);
    renderWithProviders(<GlobalSearchBox initial="huế" />, {route: '/home'});
    await userEvent.click(box());
    expect(await screen.findByRole('listbox')).toBeInTheDocument();

    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();

    await userEvent.click(screen.getByRole('button', {name: t('search.box.clear')}));
    expect(box()).toHaveValue('');
    expect(screen.queryByRole('listbox')).toBeNull();
  });
});
