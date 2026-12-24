// Admin: food & menu intelligence (AI-010): usage, errors, upload limits, AI model. Counts only.
import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {foodTable} from '@/features/admin/exports';
import * as foodApi from '@/features/admin/food/api';
import FoodIntelligencePage from '@/features/admin/pages/FoodIntelligencePage';
import i18n from '@/lib/i18n';
import {httpError, renderWithProviders, t} from '../../utils/render';
import {foodOverview} from '../../fixtures/food';

vi.mock('@/features/admin/food/api');

beforeEach(() => {
  vi.mocked(foodApi.fetchFoodOverview).mockResolvedValue(foodOverview);
  vi.mocked(foodApi.putFoodSettings).mockResolvedValue({message: 'ok', settings: foodOverview.settings});
});

const page = () => renderWithProviders(<FoodIntelligencePage />, {route: '/admin/food-intelligence'});
const form = () => screen.getByRole('form', {name: t('admin.food.settings.title')});
const save = () => within(form()).getByRole('button', {name: t('admin.settings.save')});

describe('admin food intelligence', () => {
  it('shows totals and errors, without any native select', async () => {
    const {container} = page();
    const failures = await screen.findByRole('table', {name: t('admin.food.failures')});
    expect(within(failures).getByText(t('admin.travelAssistant.codes.MENU_UNREADABLE'))).toBeInTheDocument();
    expect(screen.getByText(t('admin.food.privacy', {days: 90}))).toBeInTheDocument();
    expect(foodApi.fetchFoodOverview).toHaveBeenCalledWith(14);
    expect(container.querySelector('select')).toBeNull();
  });

  it('saves the upload limit, retention and model, and refuses a bad value', async () => {
    const user = userEvent.setup();
    page();
    const size = await screen.findByLabelText(t('admin.food.settings.maxImageMb'));
    expect(save()).toBeDisabled();
    await user.clear(size);
    await user.type(size, '50');
    expect(screen.getByText(t('admin.travelAssistant.errors.range', {min: 1, max: 10}))).toBeInTheDocument();
    expect(save()).toBeDisabled();
    await user.clear(size);
    await user.type(size, '8');
    await user.click(screen.getByRole('button', {name: t('admin.food.settings.preferredModel')}));
    await user.click(screen.getByRole('button', {name: 'model-b'}));
    await user.click(screen.getByRole('checkbox', {name: t('admin.food.settings.enabled')}));
    await user.click(save());
    await waitFor(() =>
      expect(foodApi.putFoodSettings).toHaveBeenCalledWith({
        enabled: false, preferredModel: 'model-b', hourlyLimit: 20, dailyLimit: 60, timeoutSeconds: 60, maxImageMb: 8, retentionDays: 30,
      }),
    );
  });

  it('shows the server message when saving fails, and can reset', async () => {
    const user = userEvent.setup();
    vi.mocked(foodApi.putFoodSettings).mockRejectedValue(httpError(400, {message: 'Nope'}));
    page();
    const hourly = await screen.findByLabelText(t('admin.food.settings.hourlyLimit'));
    await user.clear(hourly);
    await user.type(hourly, '100');
    expect(screen.getByText(t('admin.travelAssistant.errors.dailyBelowHourly'))).toBeInTheDocument();
    await user.clear(hourly);
    await user.type(hourly, '5');
    await user.click(save());
    expect(await screen.findByRole('alert')).toHaveTextContent('Nope');
    await user.click(within(form()).getByRole('button', {name: t('admin.settings.reset')}));
    expect(hourly).toHaveValue(20);
  });

  it('can be loaded again after a failure', async () => {
    const user = userEvent.setup();
    vi.mocked(foodApi.fetchFoodOverview).mockRejectedValueOnce(httpError(500));
    page();
    await user.click(await screen.findByRole('button', {name: t('admin.common.refresh')}));
    expect(await screen.findByRole('table', {name: t('admin.food.failures')})).toBeInTheDocument();
  });

  it('exports counts and settings to PDF', () => {
    const format = {number: String, percent: String, day: String};
    const table = foodTable(foodOverview, i18n.t, format as never, 'vi');
    expect(table.lang).toBe('vi');
    expect(table.rows).toContainEqual([t('admin.export.food.sections.stats'), t('admin.food.stats.analyses'), '8']);
    const empty = foodTable(
      {...foodOverview, settings: {...foodOverview.settings, enabled: false, preferredModel: 'model-a'}, stats: {...foodOverview.stats, failureRate: null, avgLatencyMs: null}},
      i18n.t,
      format as never,
      'en',
    );
    expect(empty.rows.map(row => row[2])).toEqual(expect.arrayContaining([t('admin.export.food.off'), 'model-a']));
  });
});
