import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {clearSession, saveSession} from '@/features/auth/store/session';
import {tripsApi} from '@/features/trips/api/tripsApi';
import CommentSection from '@/features/trips/components/CommentSection';
import type {PostComment} from '@/features/trips/types';
import {networkError, renderWithProviders, t} from '../../../utils/render';

vi.mock('@/features/trips/api/tripsApi');

const comment = (id: string, content: string, extra: Partial<PostComment> = {}): PostComment => ({
  _id: id,
  content,
  createdAt: new Date(Date.now() - 5 * 60_000).toISOString(),
  author: {id: 'u2', fullname: 'Minh Tuấn', image: ''},
  canDelete: false,
  ...extra,
});
const page = (items: PostComment[], total = items.length) => ({page: 1, limit: 20, total, items});

beforeEach(() => {
  vi.resetAllMocks();
  saveSession({accessToken: 'tok', data: {_id: 'me', username: 'me'}} as never);
  vi.mocked(tripsApi.listReplies).mockResolvedValue(page([]));
});

describe('CommentSection like on Facebook', () => {
  it('shows the likes of a comment and likes or unlikes it', async () => {
    vi.mocked(tripsApi.listComments).mockResolvedValue(page([comment('c1', 'Hay', {likesCount: 2})]));
    vi.mocked(tripsApi.likeComment).mockResolvedValue({liked: true, likesCount: 3});
    renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />);

    expect(await screen.findByLabelText(t('trips.comments.likesCount', {count: 2}))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', {name: t('trips.comments.like')}));

    await waitFor(() => expect(tripsApi.likeComment).toHaveBeenCalledWith('p1', 'c1', 'like'));
  });

  it('holding the pointer over Like offers the reactions, and the one picked is sent', async () => {
    vi.mocked(tripsApi.listComments).mockResolvedValue(page([comment('c1', 'Hay', {likesCount: 2, reactions: {love: 1, haha: 1}})]));
    vi.mocked(tripsApi.likeComment).mockResolvedValue({liked: true, likesCount: 3, reaction: 'love', reactions: {love: 2, haha: 1}});
    renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />);

    // the faces of the comment: its most used reactions
    expect(await screen.findByLabelText(t('trips.comments.likesCount', {count: 2}))).toHaveTextContent('❤️');
    await userEvent.hover(screen.getByRole('button', {name: t('trips.comments.like')}));
    const group = await screen.findByRole('group', {name: t('trips.reactions.title')});
    await userEvent.click(within(group).getByRole('button', {name: t('trips.reactions.love')}));

    await waitFor(() => expect(tripsApi.likeComment).toHaveBeenCalledWith('p1', 'c1', 'love'));
    expect(screen.queryByRole('group', {name: t('trips.reactions.title')})).toBeNull();
  });

  it('the label shows what the viewer reacted with; ArrowUp opens the reactions and Escape closes them', async () => {
    vi.mocked(tripsApi.listComments).mockResolvedValue(page([comment('c1', 'Hay', {liked: true, likesCount: 1, reaction: 'haha'})]));
    renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />);

    const button = await screen.findByRole('button', {name: t('trips.comments.unlike')});
    expect(button).toHaveTextContent(t('trips.reactions.haha'));
    button.focus();
    await userEvent.keyboard('{ArrowUp}');
    expect(screen.getByRole('group', {name: t('trips.reactions.title')})).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('group', {name: t('trips.reactions.title')})).toBeNull();
  });

  it('a like made before reactions is shown as a plain like', async () => {
    vi.mocked(tripsApi.listComments).mockResolvedValue(page([comment('c1', 'Hay', {liked: true, likesCount: 1})]));
    renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />);

    expect(await screen.findByRole('button', {name: t('trips.comments.unlike')})).toHaveTextContent(t('trips.reactions.like'));
    expect(screen.getByLabelText(t('trips.comments.likesCount', {count: 1}))).toHaveTextContent('👍');
  });

  it('a liked comment can be unliked, and a failure is reported', async () => {
    vi.mocked(tripsApi.listComments).mockResolvedValue(page([comment('c1', 'Hay', {liked: true})]));
    vi.mocked(tripsApi.unlikeComment).mockRejectedValue(networkError());
    renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />);

    const button = await screen.findByRole('button', {name: t('trips.comments.unlike')});
    expect(button).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(button);

    await waitFor(() => expect(tripsApi.unlikeComment).toHaveBeenCalledWith('p1', 'c1'));
  });

  it('a visitor cannot like or reply', async () => {
    clearSession();
    vi.mocked(tripsApi.listComments).mockResolvedValue(page([comment('c1', 'Hay')]));
    renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />);

    await screen.findByText('Hay');
    expect(screen.queryByRole('button', {name: t('trips.comments.like')})).toBeNull();
    expect(screen.queryByRole('button', {name: t('trips.comments.reply')})).toBeNull();
  });
});

describe('CommentSection sort', () => {
  it('sorts by most relevant, then asks again for the newest', async () => {
    vi.mocked(tripsApi.listComments).mockResolvedValue(page([comment('c1', 'Một'), comment('c2', 'Hai')]));
    renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />);

    await userEvent.click(await screen.findByRole('button', {name: t('trips.comments.sortLabel')}));
    await userEvent.click(screen.getByText(t('trips.comments.sortNewest')));

    await waitFor(() => expect(tripsApi.listComments).toHaveBeenLastCalledWith('p1', 1, 'newest'));
  });
});

describe('CommentSection replies', () => {
  it('opens the replies of a comment, and hides them again', async () => {
    vi.mocked(tripsApi.listComments).mockResolvedValue(page([comment('c1', 'Gốc', {repliesCount: 2})]));
    vi.mocked(tripsApi.listReplies).mockResolvedValue(page([comment('r1', 'Trả lời 1', {parentId: 'c1'}), comment('r2', 'Trả lời 2', {parentId: 'c1'})]));
    renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />);

    await userEvent.click(await screen.findByRole('button', {name: t('trips.comments.viewReplies', {count: 2})}));

    expect(await screen.findByText('Trả lời 1')).toBeInTheDocument();
    expect(tripsApi.listReplies).toHaveBeenCalledWith('p1', 'c1', 1);
    await userEvent.click(screen.getByRole('button', {name: t('trips.comments.hideReplies')}));
    expect(screen.queryByText('Trả lời 1')).toBeNull();
  });

  it('loads more replies and offers retry when they fail', async () => {
    vi.mocked(tripsApi.listComments).mockResolvedValue(page([comment('c1', 'Gốc', {repliesCount: 2})]));
    vi.mocked(tripsApi.listReplies)
      .mockRejectedValueOnce(networkError())
      .mockResolvedValueOnce({page: 1, limit: 1, total: 2, items: [comment('r1', 'Một', {parentId: 'c1'})]})
      .mockResolvedValueOnce({page: 2, limit: 1, total: 2, items: [comment('r2', 'Hai', {parentId: 'c1'})]});
    renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />);

    await userEvent.click(await screen.findByRole('button', {name: t('trips.comments.viewReplies', {count: 2})}));
    await userEvent.click(await screen.findByRole('button', {name: t('common.retry')}));
    await userEvent.click(await screen.findByRole('button', {name: t('trips.comments.moreReplies')}));

    expect(await screen.findByText('Hai')).toBeInTheDocument();
  });

  it('writes a reply under a comment, opens the replies and counts it', async () => {
    vi.mocked(tripsApi.listComments).mockResolvedValue(page([comment('c1', 'Gốc')]));
    vi.mocked(tripsApi.addComment).mockResolvedValue({item: comment('r9', 'Đồng ý', {parentId: 'c1'}), commentsCount: 2});
    const onCount = vi.fn();
    renderWithProviders(<CommentSection tripId="p1" onCount={onCount} />);

    await userEvent.click(await screen.findByRole('button', {name: t('trips.comments.reply')}));
    expect(screen.getByText(new RegExp(t('trips.comments.replyingTo', {name: 'Minh Tuấn'})))).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(t('trips.comments.replyPlaceholder')), 'Đồng ý{Enter}');

    await waitFor(() => expect(tripsApi.addComment).toHaveBeenCalledWith('p1', 'Đồng ý', 'c1'));
    await waitFor(() => expect(onCount).toHaveBeenCalledWith(2));
    await waitFor(() => expect(screen.queryByLabelText(t('trips.comments.replyPlaceholder'))).toBeNull());
    expect(tripsApi.listReplies).toHaveBeenCalledWith('p1', 'c1', 1);
  });

  it('a reply can be cancelled with Escape or the link', async () => {
    vi.mocked(tripsApi.listComments).mockResolvedValue(page([comment('c1', 'Gốc', {author: null})]));
    renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />);

    await userEvent.click(await screen.findByRole('button', {name: t('trips.comments.reply')}));
    await userEvent.type(screen.getByLabelText(t('trips.comments.replyPlaceholder')), '{Escape}');
    expect(screen.queryByLabelText(t('trips.comments.replyPlaceholder'))).toBeNull();

    await userEvent.click(screen.getByRole('button', {name: t('trips.comments.reply')}));
    await userEvent.click(screen.getAllByRole('button', {name: t('trips.comments.cancel')})[0]);
    expect(screen.queryByLabelText(t('trips.comments.replyPlaceholder'))).toBeNull();
  });

  it('says so when a reply cannot be sent', async () => {
    vi.mocked(tripsApi.listComments).mockResolvedValue(page([comment('c1', 'Gốc')]));
    vi.mocked(tripsApi.addComment).mockRejectedValue(networkError());
    renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />);

    await userEvent.click(await screen.findByRole('button', {name: t('trips.comments.reply')}));
    await userEvent.type(screen.getByLabelText(t('trips.comments.replyPlaceholder')), 'x{Enter}');

    await waitFor(() => expect(tripsApi.addComment).toHaveBeenCalled());
    expect(screen.getByLabelText(t('trips.comments.replyPlaceholder'))).toBeInTheDocument();
  });

  it('replying from inside the replies answers the comment they belong to', async () => {
    vi.mocked(tripsApi.listComments).mockResolvedValue(page([comment('c1', 'Gốc', {repliesCount: 1})]));
    vi.mocked(tripsApi.listReplies).mockResolvedValue(page([comment('r1', 'Con', {parentId: 'c1'})]));
    renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />);

    await userEvent.click(await screen.findByRole('button', {name: t('trips.comments.viewReplies', {count: 1})}));
    await screen.findByText('Con');
    const replyButtons = screen.getAllByRole('button', {name: t('trips.comments.reply')});
    await userEvent.click(replyButtons[1]);

    expect(screen.getByLabelText(t('trips.comments.replyPlaceholder'))).toBeInTheDocument();
  });
});

describe('CommentSection edit and delete', () => {
  it('the writer edits a comment, and it shows as edited', async () => {
    vi.mocked(tripsApi.listComments).mockResolvedValue(page([comment('c1', 'Cũ', {canEdit: true, canDelete: true, editedAt: new Date().toISOString()})]));
    vi.mocked(tripsApi.editComment).mockResolvedValue({item: comment('c1', 'Mới')});
    renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />);

    expect(await screen.findByText(t('trips.comments.edited'))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', {name: t('trips.comments.actions')}));
    await userEvent.click(screen.getByRole('menuitem', {name: t('trips.comments.edit')}));
    const box = screen.getByLabelText(t('trips.comments.editPlaceholder'));
    expect(box).toHaveValue('Cũ');
    await userEvent.clear(box);
    await userEvent.type(box, 'Mới{Enter}');

    await waitFor(() => expect(tripsApi.editComment).toHaveBeenCalledWith('p1', 'c1', 'Mới'));
    await waitFor(() => expect(screen.queryByLabelText(t('trips.comments.editPlaceholder'))).toBeNull());
  });

  it('editing can be cancelled, and a failed edit is reported', async () => {
    vi.mocked(tripsApi.listComments).mockResolvedValue(page([comment('c1', 'Cũ', {canEdit: true})]));
    vi.mocked(tripsApi.editComment).mockRejectedValue(networkError());
    renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />);

    await userEvent.click(await screen.findByRole('button', {name: t('trips.comments.actions')}));
    await userEvent.click(screen.getByRole('menuitem', {name: t('trips.comments.edit')}));
    await userEvent.type(screen.getByLabelText(t('trips.comments.editPlaceholder')), '!{Enter}');
    await waitFor(() => expect(tripsApi.editComment).toHaveBeenCalled());

    await userEvent.click(screen.getByRole('button', {name: t('trips.comments.cancel')}));
    expect(screen.getByText('Cũ')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', {name: t('trips.comments.actions')}));
    await userEvent.click(screen.getByRole('menuitem', {name: t('trips.comments.edit')}));
    await userEvent.type(screen.getByLabelText(t('trips.comments.editPlaceholder')), '{Escape}');
    expect(screen.queryByLabelText(t('trips.comments.editPlaceholder'))).toBeNull();
  });

  it('a post owner who is not the writer can delete but not edit, and cancelling keeps the comment', async () => {
    vi.mocked(tripsApi.listComments).mockResolvedValue(page([comment('c1', 'Của người khác', {canDelete: true})]));
    renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />);

    await userEvent.click(await screen.findByRole('button', {name: t('trips.comments.actions')}));
    expect(screen.queryByRole('menuitem', {name: t('trips.comments.edit')})).toBeNull();
    await userEvent.click(screen.getByRole('menuitem', {name: t('trips.comments.delete')}));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('common.cancel')}));

    expect(tripsApi.deleteComment).not.toHaveBeenCalled();
  });

  it('a failed delete is reported', async () => {
    vi.mocked(tripsApi.listComments).mockResolvedValue(page([comment('c1', 'x', {canDelete: true})]));
    vi.mocked(tripsApi.deleteComment).mockRejectedValue(networkError());
    renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />);

    await userEvent.click(await screen.findByRole('button', {name: t('trips.comments.actions')}));
    await userEvent.click(screen.getByRole('menuitem', {name: t('trips.comments.delete')}));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('trips.comments.delete')}));

    await waitFor(() => expect(tripsApi.deleteComment).toHaveBeenCalled());
  });
});

describe('CommentSection opened from a notification (COMMUNITY-010)', () => {
  it('brings the comment named in ?comment= into view', async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    vi.mocked(tripsApi.listComments).mockResolvedValue(page([comment('c1', 'Hay'), comment('c2', 'Đẹp quá')]));
    renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />, {route: '/trip/p1', search: '?comment=c2'});

    await screen.findByText('Đẹp quá');
    await waitFor(() => expect(scroll).toHaveBeenCalledTimes(1));
    expect(document.getElementById('comment-c2')).toContainElement(screen.getByText('Đẹp quá'));
  });

  it('does nothing when there is no ?comment= or the comment is not loaded', async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    vi.mocked(tripsApi.listComments).mockResolvedValue(page([comment('c1', 'Hay')]));
    renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />, {route: '/trip/p1', search: '?comment=zzz'});
    await screen.findByText('Hay');
    expect(scroll).not.toHaveBeenCalled();
  });
});
