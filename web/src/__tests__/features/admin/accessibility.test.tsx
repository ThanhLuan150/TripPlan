// Admin: accessibility assistant (AI-011): counts, limits, categories, verified sources and places.
import {fireEvent, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import * as adminApi from '@/features/admin/accessibility/api';
import {accessibilityTable} from '@/features/admin/exports';
import AccessibilityAdminPage from '@/features/admin/pages/AccessibilityAdminPage';
import i18n from '@/lib/i18n';
import {httpError, networkError, pickOption, renderWithProviders, t} from '../../utils/render';
import {adminOverview, adminPlace, adminSource, categories} from '../../fixtures/accessibility';

vi.mock('@/features/admin/accessibility/api');

const api = vi.mocked(adminApi);

beforeEach(() => {
  vi.resetAllMocks();
  api.fetchAccessibilityOverview.mockResolvedValue(adminOverview);
  api.fetchCategories.mockResolvedValue(categories);
  api.fetchSources.mockResolvedValue([adminSource, {...adminSource, id: 's2', name: 'Old site', status: 'revoked', url: '', publisher: ''}]);
  api.fetchPlaces.mockResolvedValue([adminPlace]);
  api.putAccessibilitySettings.mockResolvedValue({message: 'ok', settings: adminOverview.settings});
});

const page = () => renderWithProviders(<AccessibilityAdminPage />, {route: '/admin/accessibility'});
const button = (key: string, params?: Record<string, unknown>) => screen.getByRole('button', {name: t(key, params)});
const form = (key: string) => screen.getByRole('form', {name: t(key)});
const confirm = () => within(screen.getByRole('alertdialog')).getByRole('button', {name: t('admin.accessibility.confirmDelete')});

describe('admin accessibility', () => {
  it('shows counts and failures without any native select or window.confirm', async () => {
    const native = vi.spyOn(window, 'confirm');
    const {container} = page();
    const failures = await screen.findByRole('table', {name: t('admin.accessibility.failures')});
    expect(within(failures).getByText(t('admin.travelAssistant.codes.OPEN_DATA_UNAVAILABLE'))).toBeInTheDocument();
    expect(screen.getByText(t('admin.accessibility.privacy', {days: 90}))).toBeInTheDocument();
    expect(container.querySelector('select')).toBeNull();
    expect(native).not.toHaveBeenCalled();
  });

  it('saves the AI usage limits and the map data switch', async () => {
    const user = userEvent.setup();
    page();
    const settings = await screen.findByRole('form', {name: t('admin.accessibility.settings.title')});
    await user.click(within(settings).getByRole('checkbox', {name: t('admin.accessibility.settings.openDataEnabled')}));
    await user.click(within(settings).getByRole('button', {name: t('admin.settings.save')}));
    await waitFor(() =>
      expect(api.putAccessibilitySettings).toHaveBeenCalledWith({
        enabled: true, openDataEnabled: false, preferredModel: '', hourlyLimit: 20, dailyLimit: 60, timeoutSeconds: 60, cacheDays: 7,
      }),
    );
  });

  it('refuses bad limits, shows the server message and can reset', async () => {
    const user = userEvent.setup();
    api.putAccessibilitySettings.mockRejectedValueOnce(httpError(400, {message: 'Nope'})).mockRejectedValueOnce(networkError());
    page();
    const hourly = await screen.findByLabelText(t('admin.accessibility.settings.hourlyLimit'));
    const settings = form('admin.accessibility.settings.title');
    const save = within(settings).getByRole('button', {name: t('admin.settings.save')});
    await user.clear(hourly);
    await user.type(hourly, '100');
    expect(screen.getByText(t('admin.travelAssistant.errors.dailyBelowHourly'))).toBeInTheDocument();
    await user.clear(hourly);
    await user.type(hourly, '0');
    expect(screen.getByText(t('admin.travelAssistant.errors.range', {min: 1, max: 1000}))).toBeInTheDocument();
    fireEvent.submit(settings);
    expect(api.putAccessibilitySettings).not.toHaveBeenCalled();
    await user.clear(hourly);
    await user.type(hourly, '5');
    await user.click(within(settings).getByRole('button', {name: t('admin.accessibility.settings.preferredModel')}));
    await user.click(within(settings).getByRole('button', {name: 'model-a'}));
    await user.click(save);
    expect(await screen.findByRole('alert')).toHaveTextContent('Nope');
    await user.click(save);
    expect(await screen.findByText(t('admin.common.tryAgain'))).toBeInTheDocument();
    await user.click(within(settings).getByRole('button', {name: t('admin.settings.reset')}));
    expect(hourly).toHaveValue(20);
  });

  it('shows what is missing and who changed the settings last', async () => {
    api.fetchAccessibilityOverview.mockResolvedValue({
      ...adminOverview,
      settings: {...adminOverview.settings, updatedAt: '2026-12-20T00:00:00Z'},
      provider: {name: 'Google Gemini', configured: false, models: []},
      stats: {...adminOverview.stats, failureRate: null, avgLatencyMs: null},
      failures: [],
    });
    api.fetchSources.mockResolvedValue([]);
    api.fetchPlaces.mockResolvedValue([]);
    page();
    expect(await screen.findByText(t('admin.accessibility.noFailures'))).toBeInTheDocument();
    expect(screen.getByText(t('admin.accessibility.provider', {name: 'Google Gemini', status: t('admin.accessibility.missing')}))).toBeInTheDocument();
    expect(await screen.findByText(t('admin.accessibility.sources.empty'))).toBeInTheDocument();
    expect(await screen.findByText(t('admin.accessibility.places.empty'))).toBeInTheDocument();
  });

  it('keeps everything when a delete is cancelled and names categories in English', async () => {
    const user = userEvent.setup();
    await i18n.changeLanguage('en');
    page();
    await user.click(await screen.findByRole('button', {name: t('admin.accessibility.delete', {name: 'Braille signs'})}));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', {name: t('common.cancel')}));
    await user.click(screen.getByRole('button', {name: t('admin.accessibility.delete', {name: 'Old site'})}));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', {name: t('common.cancel')}));
    await user.click(await screen.findByRole('button', {name: t('admin.accessibility.delete', {name: 'Cham Museum'})}));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', {name: t('common.cancel')}));
    await user.click(screen.getByRole('button', {name: t('admin.accessibility.places.edit')}));
    const dialog = screen.getByRole('dialog');
    await user.click(await within(dialog).findByRole('button', {name: t('admin.accessibility.facts.category')}));
    expect(within(dialog).getByRole('button', {name: 'Braille signs'})).toBeInTheDocument();
    expect(api.deleteCategory).not.toHaveBeenCalled();
    expect(api.deleteSource).not.toHaveBeenCalled();
    expect(api.deletePlace).not.toHaveBeenCalled();
    await i18n.changeLanguage('vi');
  });

  it('adds, switches and deletes categories', async () => {
    const user = userEvent.setup();
    page();
    await user.click(await screen.findByRole('checkbox', {name: t('accessibility.categories.quiet')}));
    await waitFor(() => expect(api.updateCategory).toHaveBeenCalledWith('quiet', {enabled: false}));
    await user.click(button('admin.accessibility.delete', {name: 'Biển chữ nổi'}));
    await user.click(confirm());
    await waitFor(() => expect(api.deleteCategory.mock.calls[0][0]).toBe('custom_braille'));
    const add = form('admin.accessibility.categories.add');
    await user.type(within(add).getByLabelText(t('admin.accessibility.categories.labelEn')), 'Shade');
    await user.type(within(add).getByLabelText(t('admin.accessibility.categories.labelVi')), 'Bóng mát');
    await user.click(within(add).getByRole('button'));
    await waitFor(() => expect(api.createCategory.mock.calls[0][0]).toEqual({labelEn: 'Shade', labelVi: 'Bóng mát'}));
  });

  it('shows why a category was refused', async () => {
    const user = userEvent.setup();
    api.createCategory.mockRejectedValue(httpError(409, {message: 'This category already exists'}));
    page();
    const add = await screen.findByRole('form', {name: t('admin.accessibility.categories.add')});
    await user.type(within(add).getByLabelText(t('admin.accessibility.categories.labelEn')), 'a');
    await user.type(within(add).getByLabelText(t('admin.accessibility.categories.labelVi')), 'b');
    await user.click(within(add).getByRole('button'));
    expect(await screen.findByRole('alert')).toHaveTextContent('This category already exists');
  });

  it('adds, revokes, restores and deletes verified sources', async () => {
    const user = userEvent.setup();
    page();
    await user.click(await screen.findByRole('button', {name: t('admin.accessibility.sources.revoke')}));
    await user.click(button('admin.accessibility.sources.restore'));
    await waitFor(() => expect(api.updateSource).toHaveBeenCalledWith('s2', {status: 'active'}));
    expect(api.updateSource).toHaveBeenCalledWith('s1', {status: 'revoked'});
    const add = form('admin.accessibility.sources.add');
    const submit = within(add).getByRole('button');
    await user.type(within(add).getByLabelText(t('admin.accessibility.sources.name')), 'Venue');
    await user.type(within(add).getByLabelText(t('admin.accessibility.sources.url')), 'ftp://x');
    expect(submit).toBeDisabled();
    await user.clear(within(add).getByLabelText(t('admin.accessibility.sources.url')));
    await user.click(submit);
    await waitFor(() => expect(api.createSource.mock.calls[0][0]).toEqual({name: 'Venue', publisher: '', url: '', validForDays: 180}));
    await user.click(button('admin.accessibility.delete', {name: 'Old site'}));
    await user.click(confirm());
    await waitFor(() => expect(api.deleteSource.mock.calls[0][0]).toBe('s2'));
  });

  it('records verified facts of a place, each with a source', async () => {
    const user = userEvent.setup();
    page();
    await user.click(await screen.findByRole('button', {name: t('admin.accessibility.places.edit')}));
    const dialog = screen.getByRole('dialog');
    await user.click(await within(dialog).findByRole('button', {name: t('admin.accessibility.facts.add')}));
    await user.type(within(dialog).getAllByLabelText(t('admin.accessibility.facts.note'))[1], 'Ramp');
    await pickOption(user, within(dialog).getAllByRole('button', {name: t('admin.accessibility.facts.status')})[1], 'limited');
    await pickOption(user, within(dialog).getAllByRole('button', {name: t('admin.accessibility.facts.category')})[1], 'quiet');
    await pickOption(user, within(dialog).getAllByRole('button', {name: t('admin.accessibility.facts.source')})[1], 's1');
    await user.click(within(dialog).getByRole('button', {name: t('admin.accessibility.facts.remove', {number: 1})}));
    await user.click(within(dialog).getByRole('button', {name: t('admin.accessibility.facts.save')}));
    await waitFor(() => expect(api.saveFacts).toHaveBeenCalledWith('d1', [{category: 'quiet', status: 'limited', note: 'Ramp', sourceId: 's1'}]));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('asks for a source first and reports a refused save', async () => {
    const user = userEvent.setup();
    api.fetchSources.mockResolvedValue([]);
    api.saveFacts.mockRejectedValue(httpError(400, {message: 'Every fact needs an active verified source'}));
    api.fetchPlaces.mockResolvedValue([{...adminPlace, facts: []}]);
    page();
    await user.click(await screen.findByRole('button', {name: t('admin.accessibility.places.edit')}));
    const dialog = screen.getByRole('dialog');
    expect(await within(dialog).findByText(t('admin.accessibility.facts.needSource'))).toBeInTheDocument();
    expect(within(dialog).getByRole('button', {name: t('admin.accessibility.facts.add')})).toBeDisabled();
    await user.click(within(dialog).getByRole('button', {name: t('admin.accessibility.facts.save')}));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('active verified source');
    await user.click(within(dialog).getByRole('button', {name: t('common.cancel')}));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('searches, adds and deletes places', async () => {
    const user = userEvent.setup();
    page();
    await user.type(await screen.findByRole('searchbox', {name: t('admin.accessibility.places.search')}), 'cham');
    await waitFor(() => expect(api.fetchPlaces).toHaveBeenLastCalledWith('cham'));
    const add = form('admin.accessibility.places.add');
    await user.type(within(add).getByLabelText(t('admin.accessibility.places.name')), 'Bridge');
    await user.type(within(add).getByLabelText(t('admin.accessibility.places.province')), 'Huế');
    await user.click(within(add).getByRole('button'));
    await waitFor(() => expect(api.createPlace.mock.calls[0][0]).toEqual({name: 'Bridge', province: 'Huế'}));
    await user.click(await screen.findByRole('button', {name: t('admin.accessibility.delete', {name: 'Cham Museum'})}));
    await user.click(confirm());
    await waitFor(() => expect(api.deletePlace.mock.calls[0][0]).toBe('d1'));
  });

  it('can be loaded again after a failure', async () => {
    const user = userEvent.setup();
    api.fetchAccessibilityOverview.mockRejectedValueOnce(httpError(500));
    page();
    await user.click(await screen.findByRole('button', {name: t('admin.common.refresh')}));
    expect(await screen.findByRole('table', {name: t('admin.accessibility.failures')})).toBeInTheDocument();
  });

  it('exports counts and settings to PDF', () => {
    const format = {number: String, percent: String, day: String};
    const table = accessibilityTable(adminOverview, i18n.t, format as never, 'vi');
    expect(table.rows).toContainEqual([t('admin.export.accessibility.sections.stats'), t('admin.accessibility.stats.requests'), '8']);
    const empty = accessibilityTable(
      {...adminOverview, settings: {...adminOverview.settings, enabled: false, preferredModel: 'model-a'}, stats: {...adminOverview.stats, failureRate: null, avgLatencyMs: null}},
      i18n.t,
      format as never,
      'en',
    );
    expect(empty.rows.map(row => row[2])).toEqual(expect.arrayContaining([t('admin.export.accessibility.off'), 'model-a']));
  });
});

describe('admin accessibility api', () => {
  it('calls the admin routes', async () => {
    const real = await vi.importActual<typeof adminApi>('@/features/admin/accessibility/api');
    const {api: client} = await import('@/lib/apiClient');
    const data = {categories: [], sources: [], destinations: []};
    const get = vi.spyOn(client, 'get').mockResolvedValue({data});
    const post = vi.spyOn(client, 'post').mockResolvedValue({data});
    const put = vi.spyOn(client, 'put').mockResolvedValue({data});
    const patch = vi.spyOn(client, 'patch').mockResolvedValue({data});
    const remove = vi.spyOn(client, 'delete').mockResolvedValue({data});

    await real.fetchAccessibilityOverview(7);
    await real.fetchCategories();
    await real.fetchSources();
    await real.fetchPlaces('');
    await real.putAccessibilitySettings({});
    await real.createCategory({labelEn: 'a', labelVi: 'b'});
    await real.updateCategory('k', {enabled: true});
    await real.deleteCategory('k');
    await real.createSource({name: 'n', publisher: '', url: '', validForDays: 1});
    await real.updateSource('s', {status: 'revoked'});
    await real.deleteSource('s');
    await real.createPlace({name: 'n', province: ''});
    await real.saveFacts('d', []);
    await real.deletePlace('d');

    expect([get, post, put, patch, remove].map(spy => spy.mock.calls.length)).toEqual([4, 3, 2, 2, 3]);
    expect(put).toHaveBeenLastCalledWith('/admin/accessibility/destinations/d/facts', {facts: []});
  });
});
