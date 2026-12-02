import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {saveSession} from '@/features/auth/store/session';
import RecentDestinationsPage from '@/features/destinations/pages/RecentDestinationsPage';
import {recentApi} from '@/features/destinations/recent';
import {httpError, renderWithProviders, t} from '../../utils/render';

vi.mock('@/features/destinations/recent', async importOriginal => ({
  ...(await importOriginal<typeof import('@/features/destinations/recent')>()),
  recentApi: {record: vi.fn(), list: vi.fn(), remove: vi.fn(), clear: vi.fn()},
}));

const entry = (id: string, destination: string) => ({id, destination, viewedAt: '2026-03-01T09:00:00.000Z'});
const render = () => renderWithProviders(<RecentDestinationsPage />, {route: '/recent-destinations'});

beforeEach(() => {
  vi.resetAllMocks();
  saveSession({message: 'ok', accessToken: 'a.b.c', data: {username: 'me', role: 'user'}} as never);
});

describe('RecentDestinationsPage', () => {
  it('lists the destinations in the order the server sends (newest first) as links to their page', async () => {
    vi.mocked(recentApi.list).mockResolvedValue({limit: 20, items: [entry('1', 'Đà Nẵng'), entry('2', 'Hà Giang')]});
    render();

    const links = await screen.findAllByRole('link', {name: /Đà Nẵng|Hà Giang/});
    expect(links.map(link => link.textContent)).toEqual([expect.stringContaining('Đà Nẵng'), expect.stringContaining('Hà Giang')]);
    expect(links[0]).toHaveAttribute('href', '/destination/%C4%90%C3%A0%20N%E1%BA%B5ng');
  });

  it('shows an empty state with a way to explore', async () => {
    vi.mocked(recentApi.list).mockResolvedValue({limit: 20, items: []});
    render();

    expect(await screen.findByText(t('recent.empty'))).toBeInTheDocument();
    expect(screen.getByRole('link', {name: t('recent.goExplore')})).toHaveAttribute('href', '/explore');
    expect(screen.queryByRole('button', {name: t('recent.clearAll')})).not.toBeInTheDocument();
  });

  it('shows an error that can be retried', async () => {
    vi.mocked(recentApi.list).mockRejectedValueOnce(httpError(500)).mockResolvedValue({limit: 20, items: [entry('1', 'Huế')]});
    render();

    expect(await screen.findByRole('alert')).toHaveTextContent(t('recent.error'));
    await userEvent.click(screen.getByRole('button', {name: t('common.retry')}));

    expect(await screen.findByText('Huế')).toBeInTheDocument();
  });

  it('removes one entry and reloads the list', async () => {
    vi.mocked(recentApi.list)
      .mockResolvedValueOnce({limit: 20, items: [entry('1', 'Đà Nẵng'), entry('2', 'Huế')]})
      .mockResolvedValue({limit: 20, items: [entry('2', 'Huế')]});
    vi.mocked(recentApi.remove).mockResolvedValue({message: 'ok'});
    render();

    await userEvent.click(await screen.findByRole('button', {name: t('recent.remove', {place: 'Đà Nẵng'})}));

    expect(recentApi.remove).toHaveBeenCalledWith('1');
    await waitFor(() => expect(screen.queryByText('Đà Nẵng')).not.toBeInTheDocument());
    expect(screen.getByText('Huế')).toBeInTheDocument();
  });

  it('still reloads the list when the removal fails', async () => {
    vi.mocked(recentApi.list).mockResolvedValue({limit: 20, items: [entry('1', 'Huế')]});
    vi.mocked(recentApi.remove).mockRejectedValue(httpError(404));
    render();

    await userEvent.click(await screen.findByRole('button', {name: t('recent.remove', {place: 'Huế'})}));

    await waitFor(() => expect(vi.mocked(recentApi.list).mock.calls.length).toBeGreaterThan(1));
  });

  it('asks for confirmation (no window.confirm) before clearing everything', async () => {
    vi.mocked(recentApi.list)
      .mockResolvedValueOnce({limit: 20, items: [entry('1', 'Huế')]})
      .mockResolvedValue({limit: 20, items: []});
    vi.mocked(recentApi.clear).mockResolvedValue({message: 'ok'});
    render();

    await userEvent.click(await screen.findByRole('button', {name: t('recent.clearAll')}));
    expect(recentApi.clear).not.toHaveBeenCalled();
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', {name: t('recent.clearAction')}));

    await waitFor(() => expect(recentApi.clear).toHaveBeenCalled());
    expect(await screen.findByText(t('recent.empty'))).toBeInTheDocument();
  });

  it('keeps the history when the confirmation is cancelled', async () => {
    vi.mocked(recentApi.list).mockResolvedValue({limit: 20, items: [entry('1', 'Huế')]});
    render();

    await userEvent.click(await screen.findByRole('button', {name: t('recent.clearAll')}));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', {name: t('common.cancel')}));

    expect(recentApi.clear).not.toHaveBeenCalled();
    expect(screen.getByText('Huế')).toBeInTheDocument();
  });

  it('reports a failed clear and keeps the list', async () => {
    vi.mocked(recentApi.list).mockResolvedValue({limit: 20, items: [entry('1', 'Huế')]});
    vi.mocked(recentApi.clear).mockRejectedValue(httpError(500));
    render();

    await userEvent.click(await screen.findByRole('button', {name: t('recent.clearAll')}));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', {name: t('recent.clearAction')}));

    await waitFor(() => expect(recentApi.clear).toHaveBeenCalled());
    expect(screen.getByText('Huế')).toBeInTheDocument();
  });
});
