// ADMIN-005: the analytics dashboard: summary cards with the previous period, the four charts, the moderation
// breakdown, the date range filter (presets and custom dates), the loading / error / empty states and the PDF.
import {fireEvent, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';
import * as adminApi from '@/features/admin/api';
import {analyticsFor} from '@/__tests__/fixtures/admin/data';
import AnalyticsPage from '@/features/admin/pages/AnalyticsPage';
import {httpError, pickOption, renderWithProviders, t} from '../../utils/render';

const DAY = 86_400_000;
const day = (offset = 0) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
const bars = (container: HTMLElement) => container.querySelectorAll('.rounded-t-\\[4px\\]').length;
const card = (label: string) => screen.getByText(label).closest<HTMLElement>('div.rounded-xl')!;
const number = new Intl.NumberFormat('vi');
const page = () => renderWithProviders(<AnalyticsPage />, {route: '/admin/analytics'});
const lastRange = () => vi.mocked(adminApi.fetchAnalytics).mock.calls.at(-1)![0];
const dateInput = (name: string) => screen.getByLabelText(name) as HTMLInputElement;

describe('AnalyticsPage', () => {
  it('shows a skeleton, then the summary of the last 30 days from the server', async () => {
    const {container} = page();
    expect(screen.getByRole('status')).toBeInTheDocument();

    await screen.findByText(t('admin.analytics.stats.newUsers'));

    expect(lastRange()).toEqual({from: day(-29), to: day()});
    expect(screen.getByLabelText(t('admin.analytics.preset'))).toHaveAttribute('data-value', '30d');
    const data = analyticsFor({from: day(-29), to: day()});
    expect(card(t('admin.analytics.stats.totalUsers'))).toHaveTextContent(number.format(1284));
    expect(card(t('admin.analytics.stats.newUsers'))).toHaveTextContent(number.format(data.summary.newUsers.value));
    expect(card(t('admin.analytics.stats.activeUsers'))).toHaveTextContent('321');
    expect(card(t('admin.analytics.stats.reports'))).toHaveTextContent(t('admin.common.vsPreviousPeriod'));
    // the four charts, a bar a day
    expect(bars(container)).toBe(4 * 30);
    for (const key of ['users', 'trips', 'posts', 'reports']) {
      expect(screen.getAllByText(t(`admin.analytics.charts.${key}`)).length).toBeGreaterThan(0);
    }
    expect(screen.getByText(t('admin.analytics.granularity.day'), {exact: false})).toBeInTheDocument();
  });

  it('says there is nothing to compare with instead of showing a made-up change', async () => {
    page();
    await screen.findByText(t('admin.analytics.stats.posts'));

    // the previous period had no posts
    expect(card(t('admin.analytics.stats.posts'))).toHaveTextContent(t('admin.analytics.noComparison'));
    expect(card(t('admin.analytics.stats.posts'))).not.toHaveTextContent('%');
    expect(card(t('admin.analytics.stats.trips'))).toHaveTextContent('%');
  });

  it('lists the moderation numbers by status, reason and type', async () => {
    page();
    await screen.findByText(t('admin.analytics.moderation.byStatus'));

    const status = screen.getByRole('list', {name: t('admin.analytics.moderation.byStatus')});
    expect(within(status).getByText(t('admin.status.pending')).closest('li')).toHaveTextContent('4');
    const type = screen.getByRole('list', {name: t('admin.analytics.moderation.byType')});
    expect(within(type).getAllByRole('listitem')).toHaveLength(6);
    expect(within(screen.getByRole('list', {name: t('admin.analytics.moderation.byReason')})).getAllByRole('listitem')).toHaveLength(6);
  });

  it.each([
    ['7d', 7, 7],
    ['90d', 90, 13],
    ['365d', 365, 13],
  ])('switches to %s: asks the server for those days and charts them', async (preset, days, points) => {
    const user = userEvent.setup();
    const {container} = page();
    await screen.findByText(t('admin.analytics.stats.newUsers'));

    await pickOption(user, screen.getByLabelText(t('admin.analytics.preset')), preset);

    await waitFor(() => expect(lastRange()).toEqual({from: day(-(days - 1)), to: day()}));
    await waitFor(() => expect(bars(container)).toBe(4 * points));
    expect(dateInput(t('admin.analytics.from')).value).toBe(day(-(days - 1)));
    expect(dateInput(t('admin.analytics.to')).value).toBe(day());
  });

  it('groups by the chosen day / week / month and asks the server for it', async () => {
    const user = userEvent.setup();
    const {container} = page();
    await screen.findByText(t('admin.analytics.stats.newUsers'));
    expect(screen.getByLabelText(t('admin.analytics.grouping'))).toHaveAttribute('data-value', 'auto');

    await pickOption(user, screen.getByLabelText(t('admin.analytics.grouping')), 'week');

    await waitFor(() => expect(lastRange()).toEqual({from: day(-29), to: day(), granularity: 'week'}));
    await waitFor(() => expect(bars(container)).toBe(4 * 5));
    expect(screen.getAllByText(t('admin.analytics.granularity.week'), {exact: false}).length).toBeGreaterThan(0);

    await pickOption(user, screen.getByLabelText(t('admin.analytics.grouping')), 'month');
    await waitFor(() => expect(lastRange().granularity).toBe('month'));

    await pickOption(user, screen.getByLabelText(t('admin.analytics.grouping')), 'auto');
    await waitFor(() => expect(lastRange()).toEqual({from: day(-29), to: day()}));
  });

  it('offers a daily chart only for a range of up to 92 days, and falls back to automatic when the range grows', async () => {
    const user = userEvent.setup();
    page();
    await screen.findByText(t('admin.analytics.stats.newUsers'));
    await pickOption(user, screen.getByLabelText(t('admin.analytics.grouping')), 'day');
    await waitFor(() => expect(lastRange().granularity).toBe('day'));

    await pickOption(user, screen.getByLabelText(t('admin.analytics.preset')), '365d');

    await waitFor(() => expect(lastRange()).toEqual({from: day(-364), to: day()}));
    expect(screen.getByLabelText(t('admin.analytics.grouping'))).toHaveAttribute('data-value', 'auto');
    await user.click(screen.getByLabelText(t('admin.analytics.grouping')));
    expect(screen.queryByRole('option', {name: t('admin.analytics.groupings.day')})).not.toBeInTheDocument();
  });

  it('custom dates: the preset becomes "custom" and the data follows; a past range has no active users', async () => {
    const {container} = page();
    await screen.findByText(t('admin.analytics.stats.newUsers'));

    fireEvent.change(dateInput(t('admin.analytics.to')), {target: {value: day(-10)}});
    fireEvent.change(dateInput(t('admin.analytics.from')), {target: {value: day(-19)}});

    await waitFor(() => expect(lastRange()).toEqual({from: day(-19), to: day(-10)}));
    await waitFor(() => expect(bars(container)).toBe(4 * 10));
    expect(screen.getByLabelText(t('admin.analytics.preset'))).toHaveAttribute('data-value', 'custom');
    expect(card(t('admin.analytics.stats.activeUsers'))).toHaveTextContent('—');
    expect(screen.getByText(t('admin.analytics.activeUnavailable'))).toBeInTheDocument();
  });

  it('does not ask the server for an impossible range, and says why', async () => {
    page();
    await screen.findByText(t('admin.analytics.stats.newUsers'));
    // longer than 366 days
    fireEvent.change(dateInput(t('admin.analytics.from')), {target: {value: day(-400)}});
    expect(screen.getByRole('alert')).toHaveTextContent(t('admin.analytics.invalidRange', {max: 366}));
    // a cleared date
    fireEvent.change(dateInput(t('admin.analytics.from')), {target: {value: ''}});
    // a good range asks the server once; the end before the start does not
    fireEvent.change(dateInput(t('admin.analytics.from')), {target: {value: day(-1)}});
    await waitFor(() => expect(lastRange()).toEqual({from: day(-1), to: day()}));
    const calls = vi.mocked(adminApi.fetchAnalytics).mock.calls.length;
    fireEvent.change(dateInput(t('admin.analytics.to')), {target: {value: day(-5)}});
    expect(screen.getByRole('alert')).toBeInTheDocument();

    expect(vi.mocked(adminApi.fetchAnalytics).mock.calls).toHaveLength(calls);
    // the last good data stays on screen
    expect(screen.getByText(t('admin.analytics.stats.newUsers'))).toBeInTheDocument();
  });

  it('cannot pick a day after today', async () => {
    page();
    await screen.findByText(t('admin.analytics.stats.newUsers'));

    expect(dateInput(t('admin.analytics.to'))).toHaveAttribute('max', day());
    expect(dateInput(t('admin.analytics.from'))).toHaveAttribute('max', day());
  });

  it('shows an empty state when nothing happened in the range', async () => {
    const empty = analyticsFor({from: day(-29), to: day()});
    for (const key of ['users', 'trips', 'posts', 'reports'] as const) {
      empty.series[key] = empty.series[key].map(point => ({...point, value: 0}));
    }
    vi.mocked(adminApi.fetchAnalytics).mockResolvedValue(empty);
    const {container} = page();

    expect(await screen.findByText(t('admin.analytics.emptyTitle'))).toBeInTheDocument();
    expect(bars(container)).toBe(0);
    // the cards and the moderation numbers stay
    expect(screen.getByText(t('admin.analytics.stats.totalUsers'))).toBeInTheDocument();
  });

  it('shows an error with a retry when the numbers cannot be loaded', async () => {
    const user = userEvent.setup();
    vi.mocked(adminApi.fetchAnalytics).mockRejectedValueOnce(httpError(500));
    page();

    expect(await screen.findByText(t('admin.analytics.loadFailed'))).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', {name: t('admin.common.refresh')}));

    expect(await screen.findByText(t('admin.analytics.stats.newUsers'))).toBeInTheDocument();
  });

  describe('PDF export', () => {
    const exportWith = async () => {
      Object.assign(URL, {createObjectURL: vi.fn(() => 'blob:analytics'), revokeObjectURL: vi.fn()});
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
      vi.mocked(adminApi.exportPdf).mockResolvedValue(new Blob(['%PDF-'], {type: 'application/pdf'}));
      const user = userEvent.setup();
      page();
      await screen.findByText(t('admin.analytics.stats.newUsers'));
      return {user, click};
    };

    it('exports what the range on screen shows', async () => {
      const {user, click} = await exportWith();
      await pickOption(user, screen.getByLabelText(t('admin.analytics.preset')), '7d');
      await waitFor(() => expect(lastRange()).toEqual({from: day(-6), to: day()}));
      await waitFor(() => expect(screen.getByRole('button', {name: t('admin.common.export')})).toBeEnabled());

      await user.click(screen.getByRole('button', {name: t('admin.common.export')}));

      await waitFor(() => expect(click).toHaveBeenCalled());
      const table = vi.mocked(adminApi.exportPdf).mock.calls[0][0];
      expect(table.title).toBe(t('admin.export.analytics.title'));
      // the dates of the filter, the days and the previous period are in the heading of the file
      expect(table.subtitle).toContain(t('admin.analytics.granularity.day'));
      expect(table.subtitle).toContain('7');
      expect(table.columns).toHaveLength(5);
      // 6 summary lines + 4 series of 7 days + 6 + 6 + 3 breakdown lines + the 3 status lines
      expect(table.rows.filter(row => row[0] === t('admin.export.analytics.sections.users'))).toHaveLength(7);
      expect(table.rows.filter(row => row[0] === t('admin.export.analytics.sections.summary'))).toHaveLength(6);
      click.mockRestore();
    });

    it('is not available while there is nothing to export', async () => {
      vi.mocked(adminApi.fetchAnalytics).mockReturnValue(new Promise(() => undefined));
      page();

      expect(screen.getByRole('button', {name: t('admin.common.export')})).toBeDisabled();
    });

    it('shows the error when the PDF cannot be made', async () => {
      const {user} = await exportWith();
      vi.mocked(adminApi.exportPdf).mockRejectedValue(httpError(500));

      await user.click(screen.getByRole('button', {name: t('admin.common.export')}));

      expect(await screen.findByText(t('admin.common.actionFailed'))).toBeInTheDocument();
    });
  });
});
