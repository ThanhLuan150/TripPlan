import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {clearSession, saveSession} from '@/features/auth/store/session';
import {tripsApi} from '@/features/trips/api/tripsApi';
import CommentSection from '@/features/trips/components/CommentSection';
import {networkError, renderWithProviders, t} from '../../../utils/render';

vi.mock('@/features/trips/api/tripsApi');

const comment = (id: string, content: string, canDelete = false) => ({
  _id: id,
  content,
  createdAt: new Date(Date.now() - 5 * 60_000).toISOString(),
  author: {id: 'u2', fullname: 'Minh Tuấn', image: ''},
  canDelete,
});
const page = (items: ReturnType<typeof comment>[], total = items.length) => ({page: 1, limit: 20, total, items});

beforeEach(() => {
  vi.resetAllMocks();
  saveSession({accessToken: 'tok', data: {_id: 'me', username: 'me'}} as never);
});

describe('CommentSection', () => {
  it('lists the comments with the writer and when', async () => {
    vi.mocked(tripsApi.listComments).mockResolvedValue(page([comment('c1', 'Hay quá')]));
    renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />);

    expect(await screen.findByText('Hay quá')).toBeInTheDocument();
    expect(screen.getByText('Minh Tuấn')).toBeInTheDocument();
    expect(tripsApi.listComments).toHaveBeenCalledWith('p1', 1, 'relevant');
    expect(screen.queryByRole('button', {name: t('trips.comments.delete')})).not.toBeInTheDocument();
  });

  it('shows the photo of a writer, a letter for one without a name, and ignores sending an empty comment', async () => {
    vi.mocked(tripsApi.listComments).mockResolvedValue(
      page([
        {...comment('c1', 'Có ảnh'), author: {id: 'u2', fullname: 'Minh', image: 'https://img/m.png'}},
        {...comment('c2', 'Không tên'), author: {id: 'u3', fullname: '', image: ''}},
      ]),
    );
    const {container} = renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />);

    expect(await screen.findByText('Có ảnh')).toBeInTheDocument();
    expect(container.querySelector('img[src="https://img/m.png"]')).not.toBeNull();
    expect(screen.getByText('A')).toBeInTheDocument();

    await userEvent.type(screen.getByRole('textbox', {name: t('trips.comments.placeholder')}), '   {Enter}');
    expect(tripsApi.addComment).not.toHaveBeenCalled();
  });

  it('says when there are none, and offers retry when loading fails', async () => {
    vi.mocked(tripsApi.listComments).mockResolvedValueOnce(page([]));
    const {unmount} = renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />);
    expect(await screen.findByText(t('trips.comments.empty'))).toBeInTheDocument();
    unmount();

    vi.mocked(tripsApi.listComments).mockRejectedValueOnce(networkError()).mockResolvedValueOnce(page([comment('c1', 'Ok')]));
    renderWithProviders(<CommentSection tripId="p2" onCount={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', {name: t('common.retry')}));
    expect(await screen.findByText('Ok')).toBeInTheDocument();
  });

  it('posts a comment, clears the box and reports the new count', async () => {
    vi.mocked(tripsApi.listComments).mockResolvedValue(page([]));
    vi.mocked(tripsApi.addComment).mockResolvedValue({item: comment('c9', 'Đẹp'), commentsCount: 1});
    const onCount = vi.fn();
    renderWithProviders(<CommentSection tripId="p1" onCount={onCount} />);

    const box = await screen.findByLabelText(t('trips.comments.placeholder'));
    expect(screen.getByRole('button', {name: t('trips.comments.send')})).toBeDisabled();
    await userEvent.type(box, '  Đẹp  ');
    await userEvent.click(screen.getByRole('button', {name: t('trips.comments.send')}));

    await waitFor(() => expect(tripsApi.addComment).toHaveBeenCalledWith('p1', 'Đẹp', undefined));
    await waitFor(() => expect(onCount).toHaveBeenCalledWith(1));
    expect(box).toHaveValue('');
  });

  it('deletes a comment the viewer is allowed to delete', async () => {
    vi.mocked(tripsApi.listComments).mockResolvedValue(page([comment('c1', 'Xóa tôi', true)]));
    vi.mocked(tripsApi.deleteComment).mockResolvedValue({commentsCount: 0});
    const onCount = vi.fn();
    renderWithProviders(<CommentSection tripId="p1" onCount={onCount} />);

    await userEvent.click(await screen.findByRole('button', {name: t('trips.comments.actions')}));
    await userEvent.click(screen.getByRole('menuitem', {name: t('trips.comments.delete')}));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('trips.comments.delete')}));

    await waitFor(() => expect(tripsApi.deleteComment).toHaveBeenCalledWith('p1', 'c1'));
    expect(onCount).toHaveBeenCalledWith(0);
  });

  it('a visitor who is not signed in can read but is asked to sign in', async () => {
    clearSession();
    vi.mocked(tripsApi.listComments).mockResolvedValue(page([comment('c1', 'Hay')]));
    renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />);

    expect(await screen.findByText('Hay')).toBeInTheDocument();
    expect(screen.getByRole('link', {name: t('trips.comments.signIn')})).toBeInTheDocument();
    expect(screen.queryByLabelText(t('trips.comments.placeholder'))).not.toBeInTheDocument();
  });

  it('loads more comments on request', async () => {
    vi.mocked(tripsApi.listComments)
      .mockResolvedValueOnce({page: 1, limit: 1, total: 2, items: [comment('c1', 'Một')]})
      .mockResolvedValueOnce({page: 2, limit: 1, total: 2, items: [comment('c2', 'Hai')]});
    renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />);

    await userEvent.click(await screen.findByRole('button', {name: t('trips.comments.more')}));

    expect(await screen.findByText('Hai')).toBeInTheDocument();
    expect(tripsApi.listComments).toHaveBeenLastCalledWith('p1', 2, 'relevant');
  });
});
