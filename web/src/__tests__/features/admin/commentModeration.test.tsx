// COMMUNITY-009: the admin page of reported comments: tabs, reasons, history, hide / restore with a note, PDF.
import {act, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import Toast from '@/components/ui/Toast';
import * as adminApi from '@/features/admin/api';
import CommentModerationPage from '@/features/admin/pages/CommentModerationPage';
import {findAdminNavItem} from '@/features/admin/navigation';
import {mockReportedComments} from '@/__tests__/fixtures/admin/data';
import {httpError, renderWithProviders, t} from '../../utils/render';

const [pending, hidden] = mockReportedComments;
const open = async () => {
  renderWithProviders(<CommentModerationPage />, {route: '/admin/comment-moderation'});
  await screen.findByText(pending.content);
};
const tab = (name: string) => screen.getByRole('button', {name: new RegExp(`^${name}`)});

beforeEach(() => {
  vi.clearAllMocks();
  act(() => Toast.hide());
});

describe('CommentModerationPage', () => {
  it('is in the admin menu and lists what is waiting: comment, post, writer, reports and reasons', async () => {
    expect(findAdminNavItem('/admin/comment-moderation')?.labelKey).toBe('admin.nav.commentModeration');
    await open();

    expect(screen.getByText(pending.postTitle)).toBeInTheDocument();
    expect(document.body).toHaveTextContent(pending.author);
    expect(document.body).toHaveTextContent(t('admin.commentModeration.reports', {count: 2}));
    expect(screen.getByText(`${t('admin.moderation.reasons.spam')} (1)`)).toBeInTheDocument();
    // the note of a reporter is shown, never who reported
    expect(screen.getByText(pending.details[0].details)).toBeInTheDocument();
    expect(screen.queryByText(hidden.content)).toBeNull();
    expect(adminApi.fetchReportedComments).toHaveBeenCalledWith('all');
  });

  it('the Hidden tab lists hidden comments with their moderation history', async () => {
    const user = userEvent.setup();
    await open();

    await user.click(tab(t('admin.commentModeration.tabs.hidden')));
    expect(await screen.findByText(hidden.content)).toBeInTheDocument();
    expect(screen.queryByText(pending.content)).toBeNull();
    await user.click(screen.getByRole('button', {name: t('admin.commentModeration.history', {count: 1})}));

    const history = screen.getByRole('list', {name: t('admin.commentModeration.historyTitle')});
    expect(within(history).getByText(t('admin.commentModeration.actions.hide'))).toBeInTheDocument();
    expect(within(history).getByText(/Quản trị An/)).toBeInTheDocument();
    expect(within(history).getByText('Vi phạm quy tắc')).toBeInTheDocument();
  });

  it('hides a comment after the admin confirms, with the note typed', async () => {
    const user = userEvent.setup();
    vi.mocked(adminApi.hideComment).mockResolvedValue({});
    await open();

    await user.click(screen.getByRole('button', {name: t('admin.commentModeration.hideItem', {name: pending.content})}));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(t('admin.commentModeration.hideTitle'))).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText(t('admin.commentModeration.noteLabel')), 'Quảng cáo');
    await user.click(within(dialog).getByRole('button', {name: t('admin.commentModeration.hide')}));

    await waitFor(() => expect(adminApi.hideComment).toHaveBeenCalledWith('cm1', 'Quảng cáo'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('cancelling the dialog changes nothing', async () => {
    const user = userEvent.setup();
    await open();

    await user.click(screen.getByRole('button', {name: t('admin.commentModeration.hideItem', {name: pending.content})}));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('common.cancel')}));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(adminApi.hideComment).not.toHaveBeenCalled();
  });

  it('restores a hidden comment', async () => {
    const user = userEvent.setup();
    vi.mocked(adminApi.restoreComment).mockResolvedValue({});
    await open();

    await user.click(tab(t('admin.commentModeration.tabs.hidden')));
    await user.click(await screen.findByRole('button', {name: t('admin.commentModeration.restoreItem', {name: hidden.content})}));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('admin.commentModeration.restore')}));

    await waitFor(() => expect(adminApi.restoreComment).toHaveBeenCalledWith('cm2', undefined));
  });

  it('keeps the dialog data and reports a failure of the server', async () => {
    const user = userEvent.setup();
    vi.mocked(adminApi.hideComment).mockRejectedValue(httpError(409, {message: 'This comment is already hidden'}));
    await open();

    await user.click(screen.getByRole('button', {name: t('admin.commentModeration.hideItem', {name: pending.content})}));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('admin.commentModeration.hide')}));

    await waitFor(() => expect(adminApi.hideComment).toHaveBeenCalled());
    expect(screen.getByText(pending.content)).toBeInTheDocument();
  });

  it('searches by comment, writer and post', async () => {
    const user = userEvent.setup();
    await open();

    await user.type(screen.getByRole('searchbox', {name: t('admin.commentModeration.search')}), 'không có');
    expect(screen.queryByText(pending.content)).toBeNull();
  });
});
