// Admin: disruption assistant (AI-009): usage, provider errors, reported categories, limits. Totals only.
import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import * as disruptionApi from '@/features/admin/disruptions/api';
import {disruptionTable} from '@/features/admin/exports';
import DisruptionsPage from '@/features/admin/pages/DisruptionsPage';
import i18n from '@/lib/i18n';
import {httpError, renderWithProviders, t} from '../../utils/render';
import {disruptionOverview} from '../../fixtures/disruption';

vi.mock('@/features/admin/disruptions/api');

beforeEach(() => {
  vi.mocked(disruptionApi.fetchDisruptionOverview).mockResolvedValue(disruptionOverview);
  vi.mocked(disruptionApi.putDisruptionSettings).mockResolvedValue({message: 'ok', settings: disruptionOverview.settings});
});

const page = () => renderWithProviders(<DisruptionsPage />, {route: '/admin/disruptions'});
const form = () => screen.getByRole('form', {name: t('admin.disruptions.settings.title')});
const save = () => within(form()).getByRole('button', {name: t('admin.settings.save')});

describe('admin disruptions', () => {
  it('shows totals, categories and provider errors', async () => {
    page();
    const categories = await screen.findByRole('table', {name: t('admin.disruptions.categories')});
    expect(within(categories).getByText(t('disruption.categories.flight'))).toBeInTheDocument();
    expect(within(screen.getByRole('table', {name: t('admin.disruptions.failures')})).getByText(t('admin.travelAssistant.codes.AI_TIMEOUT'))).toBeInTheDocument();
    expect(screen.getByText(t('admin.disruptions.privacy', {days: 90}))).toBeInTheDocument();
    expect(disruptionApi.fetchDisruptionOverview).toHaveBeenCalledWith(14);
  });

  it('saves changed limits and refuses a bad one', async () => {
    const user = userEvent.setup();
    page();
    const hourly = await screen.findByLabelText(t('admin.disruptions.settings.hourlyLimit'));
    expect(save()).toBeDisabled();
    await user.clear(hourly);
    await user.type(hourly, '100');
    expect(screen.getByText(t('admin.travelAssistant.errors.dailyBelowHourly'))).toBeInTheDocument();
    expect(save()).toBeDisabled();
    await user.clear(hourly);
    await user.type(hourly, '0');
    expect(screen.getByText(t('admin.travelAssistant.errors.range', {min: 1, max: 1000}))).toBeInTheDocument();
    await user.clear(hourly);
    await user.type(hourly, '5');
    await user.click(screen.getByRole('checkbox', {name: t('admin.disruptions.settings.enabled')}));
    await user.click(save());
    await waitFor(() =>
      expect(disruptionApi.putDisruptionSettings).toHaveBeenCalledWith({enabled: false, hourlyLimit: 5, dailyLimit: 40, timeoutSeconds: 40}),
    );
  });

  it('shows the server message when saving fails, and can reset', async () => {
    const user = userEvent.setup();
    vi.mocked(disruptionApi.putDisruptionSettings).mockRejectedValue(httpError(400, {message: 'Nope'}));
    page();
    const hourly = await screen.findByLabelText(t('admin.disruptions.settings.hourlyLimit'));
    await user.clear(hourly);
    await user.type(hourly, '5');
    await user.click(save());
    expect(await screen.findByRole('alert')).toHaveTextContent('Nope');
    await user.click(within(form()).getByRole('button', {name: t('admin.settings.reset')}));
    expect(hourly).toHaveValue(10);
  });

  it('can be loaded again after a failure', async () => {
    const user = userEvent.setup();
    vi.mocked(disruptionApi.fetchDisruptionOverview).mockRejectedValueOnce(httpError(500));
    page();
    await user.click(await screen.findByRole('button', {name: t('admin.common.refresh')}));
    expect(await screen.findByRole('table', {name: t('admin.disruptions.categories')})).toBeInTheDocument();
  });

  it('exports counts only', () => {
    const format = {number: String, percent: String, day: String};
    const table = disruptionTable(disruptionOverview, i18n.t, format as never, 'vi');
    expect(table.lang).toBe('vi');
    expect(table.rows).toContainEqual([t('admin.export.disruptions.sections.categories'), t('disruption.categories.flight'), '7']);
    const empty = disruptionTable(
      {...disruptionOverview, settings: {...disruptionOverview.settings, enabled: false}, stats: {...disruptionOverview.stats, failureRate: null, avgLatencyMs: null}},
      i18n.t,
      format as never,
      'en',
    );
    expect(empty.rows.map(row => row[2])).toContain(t('admin.export.disruptions.off'));
  });
});
