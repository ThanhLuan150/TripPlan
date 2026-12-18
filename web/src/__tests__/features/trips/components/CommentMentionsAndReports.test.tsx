// COMMUNITY-009: @mention autocomplete, mentions shown as links, replies, hidden comments and reporting a comment.
import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {saveSession} from '@/features/auth/store/session';
import {tripsApi} from '@/features/trips/api/tripsApi';
import CommentSection from '@/features/trips/components/CommentSection';
import {mentionTokenAt} from '@/features/trips/mentions';
import type {PostComment} from '@/features/trips/types';
import {httpError, renderWithProviders, t} from '../../../utils/render';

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
const people = [
  {id: 'u3', username: 'lan_anh', fullname: 'Lan Anh', image: ''},
  {id: 'u4', username: 'lan_huong', fullname: 'Lan Hương', image: ''},
];
const box = () => screen.getByRole('textbox', {name: t('trips.comments.placeholder')});

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  saveSession({accessToken: 'tok', data: {_id: 'me', username: 'me'}} as never);
  vi.mocked(tripsApi.listReplies).mockResolvedValue(page([]));
  vi.mocked(tripsApi.listComments).mockResolvedValue(page([]));
  vi.mocked(tripsApi.mentionSuggestions).mockResolvedValue(people);
});

describe('mentionTokenAt', () => {
  it('finds the name being typed after an @ at the start or after a space', () => {
    expect(mentionTokenAt('@lan', 4)).toEqual({query: 'lan', start: 0});
    expect(mentionTokenAt('hi @la', 6)).toEqual({query: 'la', start: 3});
    expect(mentionTokenAt('hi @', 4)).toEqual({query: '', start: 3});
    expect(mentionTokenAt('hi @lan more', 7)).toEqual({query: 'lan', start: 3});
  });

  it('is null when the caret is not inside a mention (an e-mail, a finished word)', () => {
    expect(mentionTokenAt('a@b.com', 7)).toBeNull();
    expect(mentionTokenAt('hi @lan more', 12)).toBeNull();
    expect(mentionTokenAt('hello', 5)).toBeNull();
  });
});

describe('mention autocomplete', () => {
  it('suggests accounts after "@", and Enter inserts the chosen one before sending', async () => {
    vi.mocked(tripsApi.addComment).mockResolvedValue({item: comment('n1', 'x'), commentsCount: 1});
    renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />);
    await screen.findByText(t('trips.comments.empty'));

    await userEvent.type(box(), 'hi @lan');
    const list = await screen.findByRole('listbox', {name: t('trips.comments.mentionList')});
    expect(tripsApi.mentionSuggestions).toHaveBeenCalledWith('p1', 'lan');
    expect(within(list).getAllByRole('option')).toHaveLength(2);

    await userEvent.keyboard('{ArrowDown}{Enter}');
    expect(box()).toHaveValue('hi @lan_huong ');
    expect(screen.queryByRole('listbox')).toBeNull();
    // nothing was sent by that Enter: it only chose the account
    expect(tripsApi.addComment).not.toHaveBeenCalled();

    await userEvent.type(box(), 'welcome{Enter}');
    await waitFor(() => expect(tripsApi.addComment).toHaveBeenCalledWith('p1', 'hi @lan_huong welcome', undefined));
  });

  it('a click chooses a suggestion, Escape closes the list without clearing the text', async () => {
    renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />);
    await screen.findByText(t('trips.comments.empty'));

    await userEvent.type(box(), '@la');
    await userEvent.click(await screen.findByRole('option', {name: /lan_anh/}));
    expect(box()).toHaveValue('@lan_anh ');

    await userEvent.type(box(), '@l');
    await screen.findByRole('listbox');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(box()).toHaveValue('@lan_anh @l');
  });

  it('offers nothing when the word is not a mention, and nothing when nobody matches', async () => {
    vi.mocked(tripsApi.mentionSuggestions).mockResolvedValue([]);
    renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />);
    await screen.findByText(t('trips.comments.empty'));

    await userEvent.type(box(), 'mail me a@b.com');
    expect(tripsApi.mentionSuggestions).not.toHaveBeenCalled();
    await userEvent.type(box(), ' @zz');
    await waitFor(() => expect(tripsApi.mentionSuggestions).toHaveBeenCalledWith('p1', 'zz'));
    expect(screen.queryByRole('listbox')).toBeNull();
  });
});

describe('mentions in a comment', () => {
  it('links the mentions the server confirmed and leaves other @words as plain text', async () => {
    vi.mocked(tripsApi.listComments).mockResolvedValue(
      page([comment('c1', 'cc @lan_anh. and @ghost_user', {mentions: [{id: 'u3', username: 'lan_anh'}]})]),
    );
    renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />);

    const link = await screen.findByRole('link', {name: '@lan_anh'});
    expect(link).toHaveAttribute('href', '/user/u3');
    expect(screen.queryByRole('link', {name: '@ghost_user'})).toBeNull();
    expect(screen.getByText(/@ghost_user/)).toBeInTheDocument();
  });
});

describe('replies', () => {
  it('shows the number of replies, opens and collapses them, and sends a reply under the comment', async () => {
    vi.mocked(tripsApi.listComments).mockResolvedValue(page([comment('c1', 'Top', {repliesCount: 2})]));
    vi.mocked(tripsApi.listReplies).mockResolvedValue(page([comment('r1', 'First reply', {parentId: 'c1'}), comment('r2', 'Second', {parentId: 'c1'})]));
    vi.mocked(tripsApi.addComment).mockResolvedValue({item: comment('r3', 'x'), commentsCount: 4});
    const onCount = vi.fn();
    renderWithProviders(<CommentSection tripId="p1" onCount={onCount} />);

    await userEvent.click(await screen.findByRole('button', {name: t('trips.comments.viewReplies', {count: 2})}));
    expect(await screen.findByText('First reply')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', {name: t('trips.comments.hideReplies')}));
    expect(screen.queryByText('First reply')).toBeNull();

    // answering a reply files the answer under the top comment (one level only)
    await userEvent.click(screen.getByRole('button', {name: t('trips.comments.viewReplies', {count: 2})}));
    await screen.findByText('Second');
    await userEvent.click(screen.getAllByRole('button', {name: t('trips.comments.reply')})[2]);
    await userEvent.type(screen.getByRole('textbox', {name: t('trips.comments.replyPlaceholder')}), 'Thanks{Enter}');

    await waitFor(() => expect(tripsApi.addComment).toHaveBeenCalledWith('p1', 'Thanks', 'c1'));
    expect(onCount).toHaveBeenCalledWith(4);
  });
});

describe('hidden comments', () => {
  it('shows a placeholder instead of the text, with no Reply, to a normal reader', async () => {
    vi.mocked(tripsApi.listComments).mockResolvedValue(page([comment('c1', '', {hidden: true, mentions: []})]));
    renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />);

    expect(await screen.findByText(t('trips.comments.hiddenByModerator'))).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: t('trips.comments.reply')})).toBeNull();
  });

  it('an admin still reads the text of a hidden comment, marked as hidden', async () => {
    vi.mocked(tripsApi.listComments).mockResolvedValue(page([comment('c1', 'rude words', {hidden: true})]));
    renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />);

    expect(await screen.findByText(/rude words/)).toBeInTheDocument();
    expect(screen.getByText(`[${t('trips.comments.hidden')}]`)).toBeInTheDocument();
  });
});

describe('reporting a comment', () => {
  const openReport = async () => {
    await userEvent.click(await screen.findByRole('button', {name: t('trips.comments.actions')}));
    await userEvent.click(screen.getByRole('menuitem', {name: t('trips.comments.report')}));
  };

  it('Report is only in the menu of a comment the viewer can report', async () => {
    vi.mocked(tripsApi.listComments).mockResolvedValue(page([comment('c1', 'Mine', {canEdit: true, canReport: false})]));
    renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />);

    await userEvent.click(await screen.findByRole('button', {name: t('trips.comments.actions')}));
    expect(screen.queryByRole('menuitem', {name: t('trips.comments.report')})).toBeNull();
  });

  it('opens the dialog with a reason, sends the report of that comment and thanks the user', async () => {
    vi.mocked(tripsApi.listComments).mockResolvedValue(page([comment('c1', 'Spammy', {canReport: true})]));
    vi.mocked(tripsApi.reportComment).mockResolvedValue({message: 'Report sent successfully'});
    renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />);

    await openReport();
    const dialog = screen.getByRole('dialog', {name: t('trips.report.commentTitle')});
    await userEvent.click(within(dialog).getByRole('radio', {name: t('trips.report.reasons.inappropriate')}));
    await userEvent.click(within(dialog).getByRole('button', {name: t('trips.report.submit')}));

    await waitFor(() => expect(tripsApi.reportComment).toHaveBeenCalledWith('p1', 'c1', 'inappropriate', undefined));
    expect(tripsApi.reportPost).not.toHaveBeenCalled();
    expect(await screen.findByText(t('trips.report.commentSuccessText'))).toBeInTheDocument();
  });

  it('"other" needs a description, and a second report is refused with its own message', async () => {
    vi.mocked(tripsApi.listComments).mockResolvedValue(page([comment('c1', 'Spammy', {canReport: true})]));
    vi.mocked(tripsApi.reportComment).mockRejectedValue(httpError(409, {message: 'You already reported this comment'}));
    renderWithProviders(<CommentSection tripId="p1" onCount={vi.fn()} />);

    await openReport();
    const dialog = screen.getByRole('dialog', {name: t('trips.report.commentTitle')});
    await userEvent.click(within(dialog).getByRole('radio', {name: t('trips.report.reasons.other')}));
    await userEvent.click(within(dialog).getByRole('button', {name: t('trips.report.submit')}));
    expect(await within(dialog).findByText(t('trips.report.descriptionRequired'))).toBeInTheDocument();
    expect(tripsApi.reportComment).not.toHaveBeenCalled();

    await userEvent.type(within(dialog).getByRole('textbox'), 'link lạ');
    await userEvent.click(within(dialog).getByRole('button', {name: t('trips.report.submit')}));
    expect(await within(dialog).findByText(t('trips.report.commentDuplicate'))).toBeInTheDocument();
    expect(tripsApi.reportComment).toHaveBeenCalledWith('p1', 'c1', 'other', 'link lạ');
  });
});
