import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {saveSession} from '@/features/auth/store/session';
import {searchHistoryApi} from '@/features/trips/api/searchHistoryApi';
import {tripsApi} from '@/features/trips/api/tripsApi';
import ExplorePage from '@/features/trips/pages/ExplorePage';
import {httpError, renderWithProviders, t} from '../../../utils/render';

vi.mock('@/features/trips/api/tripsApi');
vi.mock('@/features/trips/api/searchHistoryApi', async importOriginal => ({
  ...(await importOriginal<typeof import('@/features/trips/api/searchHistoryApi')>()),
  searchHistoryApi: {record: vi.fn(), list: vi.fn(), remove: vi.fn(), clear: vi.fn()},
}));

const plain = {
  page: 1,
  limit: 12,
  total: 1,
  items: [{_id: 'z9', nameTrip: 'Every plan', location: 'Huế', startDate: '2026-03-02T09:00:00', endDate: '2026-03-04T09:00:00', likesCount: 0, liked: false}],
};
const entry = (id: string, keyword: string) => ({id, keyword, searchedAt: '2026-03-01T09:00:00.000Z'});
const box = () => screen.getByRole('searchbox', {name: t('trips.explore.searchLabel')});
const render = () => renderWithProviders(<ExplorePage />, {route: '/explore'});

beforeEach(() => {
  vi.resetAllMocks();
  saveSession({message: 'ok', accessToken: 'a.b.c', data: {username: 'me', role: 'user'}} as never);
  vi.mocked(tripsApi.listPublic).mockResolvedValue(plain as never);
  vi.mocked(searchHistoryApi.record).mockResolvedValue({message: 'ok'});
});

describe('ExplorePage search history', () => {
  it('shows the recent keywords in the order the server sends (newest first)', async () => {
    vi.mocked(searchHistoryApi.list).mockResolvedValue({limit: 20, items: [entry('1', 'Đà Lạt'), entry('2', 'Hà Giang')]});
    render();

    await screen.findByText(t('trips.explore.history.title'));
    const chips = ['Đà Lạt', 'Hà Giang'].map(keyword => screen.getByRole('button', {name: t('trips.explore.history.use', {keyword})}));
    expect(chips.map(chip => chip.textContent)).toEqual(['Đà Lạt', 'Hà Giang']);
    expect(chips[0].compareDocumentPosition(chips[1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows nothing when the history cannot be loaded', async () => {
    vi.mocked(searchHistoryApi.list).mockRejectedValue(httpError(500));
    render();
    await screen.findByText('Every plan');

    expect(screen.queryByText(t('trips.explore.history.title'))).not.toBeInTheDocument();
  });

  it('shows nothing without history', async () => {
    vi.mocked(searchHistoryApi.list).mockResolvedValue({limit: 20, items: []});
    render();
    await screen.findByText('Every plan');

    expect(screen.queryByText(t('trips.explore.history.title'))).not.toBeInTheDocument();
  });

  it('records the keyword when the user presses Enter, trimmed, and shows it again once the search is cleared', async () => {
    vi.mocked(searchHistoryApi.list).mockResolvedValue({limit: 20, items: []});
    render();
    await screen.findByText('Every plan');

    await userEvent.type(box(), '  huế  {Enter}');

    await waitFor(() => expect(searchHistoryApi.record).toHaveBeenCalledWith('huế'));
    vi.mocked(searchHistoryApi.list).mockResolvedValue({limit: 20, items: [entry('1', 'huế')]});
    await userEvent.click(screen.getAllByRole('button', {name: t('trips.explore.clearSearch')})[0]);

    expect(await screen.findByRole('button', {name: t('trips.explore.history.use', {keyword: 'huế'})})).toBeInTheDocument();
  });

  it.each([
    ['spaces only', '   {Enter}'],
    ['symbols only', '@@@{Enter}'],
  ])('does not record a keyword of %s', async (_name, typed) => {
    vi.mocked(searchHistoryApi.list).mockResolvedValue({limit: 20, items: []});
    render();
    await screen.findByText('Every plan');

    await userEvent.type(box(), typed);

    expect(searchHistoryApi.record).not.toHaveBeenCalled();
  });

  it('does not record while typing without pressing Enter', async () => {
    vi.mocked(searchHistoryApi.list).mockResolvedValue({limit: 20, items: []});
    render();
    await screen.findByText('Every plan');

    await userEvent.type(box(), 'huế');
    await waitFor(() => expect(tripsApi.listPublic).toHaveBeenLastCalledWith(1, 'huế'));

    expect(searchHistoryApi.record).not.toHaveBeenCalled();
  });

  it('a failed recording does not break the search', async () => {
    vi.mocked(searchHistoryApi.list).mockResolvedValue({limit: 20, items: []});
    vi.mocked(searchHistoryApi.record).mockRejectedValue(httpError(500));
    render();
    await screen.findByText('Every plan');

    await userEvent.type(box(), 'huế{Enter}');

    await waitFor(() => expect(tripsApi.listPublic).toHaveBeenLastCalledWith(1, 'huế'));
  });

  it('uses a recent keyword again: fills the box, searches it and records it', async () => {
    vi.mocked(searchHistoryApi.list).mockResolvedValue({limit: 20, items: [entry('1', 'Đà Lạt')]});
    render();

    await userEvent.click(await screen.findByRole('button', {name: t('trips.explore.history.use', {keyword: 'Đà Lạt'})}));

    expect(box()).toHaveValue('Đà Lạt');
    await waitFor(() => expect(tripsApi.listPublic).toHaveBeenLastCalledWith(1, 'Đà Lạt'));
    expect(searchHistoryApi.record).toHaveBeenCalledWith('Đà Lạt');
  });

  it('removes one keyword and reloads the list', async () => {
    vi.mocked(searchHistoryApi.list)
      .mockResolvedValueOnce({limit: 20, items: [entry('1', 'Đà Lạt'), entry('2', 'Huế')]})
      .mockResolvedValue({limit: 20, items: [entry('2', 'Huế')]});
    vi.mocked(searchHistoryApi.remove).mockResolvedValue({message: 'ok'});
    render();

    await userEvent.click(await screen.findByRole('button', {name: t('trips.explore.history.remove', {keyword: 'Đà Lạt'})}));

    expect(searchHistoryApi.remove).toHaveBeenCalledWith('1');
    await waitFor(() => expect(screen.queryByRole('button', {name: t('trips.explore.history.use', {keyword: 'Đà Lạt'})})).not.toBeInTheDocument());
    expect(screen.getByRole('button', {name: t('trips.explore.history.use', {keyword: 'Huế'})})).toBeInTheDocument();
  });

  it('still reloads the list when the removal fails', async () => {
    vi.mocked(searchHistoryApi.list).mockResolvedValue({limit: 20, items: [entry('1', 'Huế')]});
    vi.mocked(searchHistoryApi.remove).mockRejectedValue(httpError(404));
    render();

    await userEvent.click(await screen.findByRole('button', {name: t('trips.explore.history.remove', {keyword: 'Huế'})}));

    await waitFor(() => expect(vi.mocked(searchHistoryApi.list).mock.calls.length).toBeGreaterThan(1));
  });

  it('asks for confirmation (no window.confirm) before clearing everything', async () => {
    vi.mocked(searchHistoryApi.list)
      .mockResolvedValueOnce({limit: 20, items: [entry('1', 'Huế')]})
      .mockResolvedValue({limit: 20, items: []});
    vi.mocked(searchHistoryApi.clear).mockResolvedValue({message: 'ok'});
    render();

    await userEvent.click(await screen.findByRole('button', {name: t('trips.explore.history.clearAll')}));
    expect(searchHistoryApi.clear).not.toHaveBeenCalled();
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', {name: t('trips.explore.history.clearAction')}));

    await waitFor(() => expect(searchHistoryApi.clear).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByText(t('trips.explore.history.title'))).not.toBeInTheDocument());
  });

  it('keeps the history when the confirmation is cancelled', async () => {
    vi.mocked(searchHistoryApi.list).mockResolvedValue({limit: 20, items: [entry('1', 'Huế')]});
    render();

    await userEvent.click(await screen.findByRole('button', {name: t('trips.explore.history.clearAll')}));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', {name: t('common.cancel')}));

    expect(searchHistoryApi.clear).not.toHaveBeenCalled();
    expect(screen.getByRole('button', {name: t('trips.explore.history.use', {keyword: 'Huế'})})).toBeInTheDocument();
  });

  it('reports a failed clear and keeps the list', async () => {
    vi.mocked(searchHistoryApi.list).mockResolvedValue({limit: 20, items: [entry('1', 'Huế')]});
    vi.mocked(searchHistoryApi.clear).mockRejectedValue(httpError(500));
    render();

    await userEvent.click(await screen.findByRole('button', {name: t('trips.explore.history.clearAll')}));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', {name: t('trips.explore.history.clearAction')}));

    await waitFor(() => expect(searchHistoryApi.clear).toHaveBeenCalled());
    expect(screen.getByRole('button', {name: t('trips.explore.history.use', {keyword: 'Huế'})})).toBeInTheDocument();
  });

  it('hides the history while a search is shown', async () => {
    vi.mocked(searchHistoryApi.list).mockResolvedValue({limit: 20, items: [entry('1', 'Huế')]});
    renderWithProviders(<ExplorePage />, {route: '/explore', search: '?q=hue'});
    await screen.findByText('Every plan');

    expect(screen.queryByText(t('trips.explore.history.title'))).not.toBeInTheDocument();
  });
});
