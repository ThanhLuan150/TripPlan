// ADMIN-004: the moderation history page: decided reports with their reason, decision, admin and time,
// the filters sent to the API, old decisions shown as "not recorded", and the detail dialog.
import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import * as adminApi from '@/features/admin/api';
import ModerationHistoryPage from '@/features/admin/pages/ModerationHistoryPage';
import {findAdminNavItem} from '@/features/admin/navigation';
import {mockModerationHistory} from '@/__tests__/fixtures/admin/data';
import {httpError, renderWithProviders, t, pickOption} from '../../utils/render';

const [decided, old] = mockModerationHistory;
const rows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1);
const open = async () => {
  renderWithProviders(<ModerationHistoryPage />, {route: '/admin/moderation-history'});
  await screen.findByRole('table');
  await waitFor(() => expect(rows()).toHaveLength(mockModerationHistory.length));
};

beforeEach(() => vi.clearAllMocks());

describe('ModerationHistoryPage', () => {
  it('lists the decided reports: content, reason, decision, admin and time', async () => {
    await open();
    const first = within(rows()[0]);

    expect(first.getByText(decided.content)).toBeInTheDocument();
    expect(first.getByText(t('admin.moderation.reasons.misinformation'))).toBeInTheDocument();
    expect(first.getByText(t('admin.status.rejected'))).toBeInTheDocument();
    expect(first.getByText(decided.decidedBy!.name)).toBeInTheDocument();
    expect(adminApi.fetchModerationHistory).toHaveBeenCalledWith({status: '', from: '', to: ''});
  });

  it('shows "not recorded" for an old decision instead of a made-up admin or time', async () => {
    await open();
    const second = within(rows()[1]);

    expect(second.getByText(t('admin.status.approved'))).toBeInTheDocument();
    // both the admin and the time are "not recorded" (same words), nothing else fills them in
    expect(second.getAllByText(t('admin.moderationHistory.unknownAdmin'))).toHaveLength(2);
    expect(second.queryByText(decided.decidedBy!.name)).toBeNull();
  });

  it('asks the API again when the status or the dates change', async () => {
    const user = userEvent.setup();
    await open();

    await pickOption(user, screen.getByLabelText(t('admin.common.status')), 'rejected');
    await waitFor(() =>
      expect(adminApi.fetchModerationHistory).toHaveBeenLastCalledWith({status: 'rejected', from: '', to: ''}),
    );

    await user.type(screen.getByLabelText(t('admin.moderationHistory.from')), '2026-12-01');
    await waitFor(() =>
      expect(adminApi.fetchModerationHistory).toHaveBeenLastCalledWith({status: 'rejected', from: '2026-12-01', to: ''}),
    );
  });

  it('searches by content, author and administrator', async () => {
    const user = userEvent.setup();
    await open();

    await user.type(screen.getByRole('searchbox'), 'quan tri an');

    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(within(rows()[0]).getByText(decided.content)).toBeInTheDocument();
  });

  it('opens one report: reason, note, post link, admin, time and the log of the decision', async () => {
    const user = userEvent.setup();
    vi.mocked(adminApi.fetchModerationHistoryItem).mockResolvedValue({
      ...decided,
      activity: [{at: decided.decidedAt!, action: 'removePost', target: 'Hà Giang', level: 'warning'}],
    });
    await open();

    await user.click(screen.getByRole('button', {name: t('admin.moderationHistory.open', {name: decided.content})}));

    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText(decided.details!)).toBeInTheDocument();
    expect(within(dialog).getByText(decided.decidedBy!.name)).toBeInTheDocument();
    expect(within(dialog).getByRole('link', {name: t('admin.moderationHistory.openPost')})).toHaveAttribute('href', '/trip/trip-9');
    expect(within(dialog).getByText(t('admin.activityLogs.actions.removePost'))).toBeInTheDocument();
    expect(within(dialog).getByText('Hà Giang')).toBeInTheDocument();

    await user.click(within(dialog).getAllByRole('button', {name: t('common.close')}).at(-1)!);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('says so when a decision left no log entry, and when the report cannot be loaded', async () => {
    const user = userEvent.setup();
    await open();

    await user.click(screen.getByRole('button', {name: t('admin.moderationHistory.open', {name: old.content})}));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText(t('admin.moderationHistory.noActivity'))).toBeInTheDocument();
    await user.click(within(dialog).getAllByRole('button', {name: t('common.close')}).at(-1)!);

    vi.mocked(adminApi.fetchModerationHistoryItem).mockRejectedValue(httpError(404, {message: 'Report not found'}));
    await user.click(screen.getByRole('button', {name: t('admin.moderationHistory.open', {name: decided.content})}));
    expect(await screen.findByText(t('admin.moderationHistory.loadFailed'))).toBeInTheDocument();
  });

  it('is part of the admin menu', () => {
    expect(findAdminNavItem('/admin/moderation-history')?.labelKey).toBe('admin.nav.moderationHistory');
    expect(findAdminNavItem('/admin/moderation')?.labelKey).toBe('admin.nav.moderation');
  });
});
