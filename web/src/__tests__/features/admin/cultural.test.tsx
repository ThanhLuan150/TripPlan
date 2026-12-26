// Admin: cultural intelligence (AI-012): counts, limits, moderation, approved sources and AI content.
import {fireEvent, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import * as adminApi from '@/features/admin/cultural/api';
import {culturalTable} from '@/features/admin/exports';
import CulturalAdminPage from '@/features/admin/pages/CulturalAdminPage';
import {culturalApi} from '@/features/cultural/api/culturalApi';
import i18n from '@/lib/i18n';
import {httpError, networkError, renderWithProviders, t} from '../../utils/render';
import {adminContent, adminGuide, adminOverview, adminSource, options} from '../../fixtures/cultural';

vi.mock('@/features/admin/cultural/api');
vi.mock('@/features/cultural/api/culturalApi', () => ({culturalApi: {options: vi.fn()}}));

const api = vi.mocked(adminApi);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(culturalApi).options.mockResolvedValue(options);
  api.fetchCulturalOverview.mockResolvedValue(adminOverview);
  api.fetchCulturalSources.mockResolvedValue([adminSource, {...adminSource, id: 's2', name: 'Old site', status: 'revoked', countryCode: ''}]);
  api.fetchCulturalContent.mockResolvedValue(adminContent);
  api.fetchCulturalGuide.mockResolvedValue(adminGuide);
  api.putCulturalSettings.mockResolvedValue({message: 'ok', settings: adminOverview.settings});
});

const page = () => renderWithProviders(<CulturalAdminPage />, {route: '/admin/cultural'});
const button = (key: string, params?: Record<string, unknown>) => screen.getByRole('button', {name: t(key, params)});
const confirm = () => within(screen.getByRole('alertdialog')).getByRole('button', {name: t('admin.cultural.confirmDelete')});

describe('admin cultural intelligence', () => {
  it('shows usage and provider errors without any native select or window.confirm', async () => {
    const native = vi.spyOn(window, 'confirm');
    const {container} = page();
    const failures = await screen.findByRole('table', {name: t('admin.cultural.failures')});
    expect(within(failures).getByText(t('admin.travelAssistant.codes.AI_BUSY'))).toBeInTheDocument();
    expect(screen.getByText(t('admin.cultural.privacy', {days: 90}))).toBeInTheDocument();
    expect(container.querySelector('select')).toBeNull();
    expect(native).not.toHaveBeenCalled();
  });

  it('saves the moderation settings', async () => {
    const user = userEvent.setup();
    page();
    const settings = await screen.findByRole('form', {name: t('admin.cultural.settings.title')});
    await user.click(within(settings).getByRole('checkbox', {name: t('admin.cultural.settings.showUnsourced')}));
    const terms = within(settings).getByLabelText(t('admin.cultural.settings.blockedTerms'));
    await user.type(terms, ', Rude, x');
    await user.click(within(settings).getByRole('button', {name: t('admin.settings.save')}));
    await waitFor(() =>
      expect(api.putCulturalSettings).toHaveBeenCalledWith({
        enabled: true, showUnsourced: false, blockedTerms: ['bad word', 'rude'], preferredModel: '',
        hourlyLimit: 20, dailyLimit: 60, timeoutSeconds: 60, cacheDays: 30,
      }),
    );
  });

  it('refuses bad limits and shows what the server said', async () => {
    const user = userEvent.setup();
    api.putCulturalSettings.mockRejectedValueOnce(httpError(400, {message: 'Nope'})).mockRejectedValueOnce(networkError());
    page();
    const hourly = await screen.findByLabelText(t('admin.cultural.settings.hourlyLimit'));
    const settings = screen.getByRole('form', {name: t('admin.cultural.settings.title')});
    await user.clear(hourly);
    await user.type(hourly, '100');
    expect(screen.getByText(t('admin.travelAssistant.errors.dailyBelowHourly'))).toBeInTheDocument();
    fireEvent.submit(settings);
    expect(api.putCulturalSettings).not.toHaveBeenCalled();
    await user.clear(hourly);
    await user.type(hourly, '5');
    await user.click(within(settings).getByRole('button', {name: t('admin.settings.save')}));
    expect(await screen.findByRole('alert')).toHaveTextContent('Nope');
    await user.click(within(settings).getByRole('button', {name: t('admin.settings.save')}));
    expect(await screen.findByText(t('admin.common.tryAgain'))).toBeInTheDocument();
  });

  it('adds, revokes, restores and deletes approved sources', async () => {
    const user = userEvent.setup();
    page();
    const add = await screen.findByRole('form', {name: t('admin.cultural.sources.add')});
    const submit = within(add).getByRole('button', {name: t('admin.cultural.sources.add')});
    await user.type(within(add).getByLabelText(t('admin.cultural.sources.name')), 'Ministry');
    await user.type(within(add).getByLabelText(t('admin.cultural.sources.information')), 'Rules.');
    await user.click(within(add).getByRole('button', {name: t('admin.cultural.sources.kind')}));
    await user.click(within(add).getByRole('button', {name: t('cultural.basis.official')}));
    expect(submit).toBeDisabled();
    await user.type(within(add).getByLabelText(t('admin.cultural.sources.url')), 'https://gov.example');
    await user.click(within(add).getByRole('button', {name: t('admin.cultural.sources.country')}));
    await user.click(await within(add).findByRole('button', {name: 'Vietnam'}));
    const dress = within(add).getByRole('checkbox', {name: t('cultural.categories.dress')});
    await user.click(dress);
    await user.click(dress);
    await user.click(within(add).getByRole('checkbox', {name: t('cultural.categories.greetings')}));
    await user.click(submit);
    await waitFor(() =>
      expect(api.createCulturalSource.mock.calls[0][0]).toEqual({
        name: 'Ministry', publisher: '', url: 'https://gov.example', kind: 'official', countryCode: 'VN', categories: ['greetings'], information: 'Rules.',
      }),
    );
    await user.click(button('admin.cultural.sources.revoke'));
    await waitFor(() => expect(api.updateCulturalSource).toHaveBeenCalledWith('s1', {status: 'revoked'}));
    await user.click(button('admin.cultural.sources.restore'));
    await waitFor(() => expect(api.updateCulturalSource).toHaveBeenCalledWith('s2', {status: 'active'}));
    await user.click(button('admin.cultural.delete', {name: 'Old site'}));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', {name: t('common.cancel')}));
    await user.click(button('admin.cultural.delete', {name: 'Old site'}));
    await user.click(confirm());
    await waitFor(() => expect(api.deleteCulturalSource.mock.calls[0][0]).toBe('s2'));
  });

  it('edits an approved source in the same form', async () => {
    const user = userEvent.setup();
    api.updateCulturalSource.mockRejectedValueOnce(httpError(400, {message: 'Nope'}));
    page();
    const edit = () => button('admin.cultural.sources.editNamed', {name: adminSource.name});
    await screen.findByRole('button', {name: t('admin.cultural.sources.editNamed', {name: adminSource.name})});

    // cancelling empties the form again
    await user.click(edit());
    const form = screen.getByRole('form', {name: t('admin.cultural.sources.editTitle')});
    const name = within(form).getByLabelText(t('admin.cultural.sources.name'));
    expect(name).toHaveValue(adminSource.name);
    expect(name).toHaveFocus();
    await user.click(within(form).getByRole('button', {name: t('common.cancel')}));
    expect(name).toHaveValue('');

    await user.click(edit());
    const information = within(form).getByLabelText(t('admin.cultural.sources.information'));
    await user.clear(information);
    await user.type(information, 'Cover shoulders and knees.');
    const save = within(form).getByRole('button', {name: t('admin.cultural.sources.save')});
    // a refused change stays in the form
    await user.click(save);
    expect(await screen.findByRole('alert')).toHaveTextContent('Nope');
    expect(information).toHaveValue('Cover shoulders and knees.');
    await user.click(save);
    await waitFor(() => expect(name).toHaveValue(''));
    const {id, status: _status, ...fields} = adminSource;
    expect(api.updateCulturalSource).toHaveBeenLastCalledWith(id, {...fields, information: 'Cover shoulders and knees.'});
    expect(api.createCulturalSource).not.toHaveBeenCalled();

    // deleting the source being edited empties the form
    await user.click(edit());
    await user.click(button('admin.cultural.delete', {name: adminSource.name}));
    await user.click(confirm());
    expect(screen.getByRole('form', {name: t('admin.cultural.sources.add')})).toBeInTheDocument();
    expect(name).toHaveValue('');
  });

  it('reads, hides, restores and deletes AI content', async () => {
    const user = userEvent.setup();
    page();
    const views = await screen.findAllByRole('button', {name: t('admin.cultural.content.view')});
    await user.click(views[0]);
    expect(await screen.findByText('Cover shoulders in temples.')).toBeInTheDocument();
    await user.click(button('admin.cultural.content.close'));
    await user.click(button('admin.cultural.content.hide'));
    await waitFor(() => expect(api.moderateGuide).toHaveBeenCalledWith('g1', 'hidden'));
    await user.click(button('admin.cultural.content.show'));
    await waitFor(() => expect(api.moderateGuide).toHaveBeenCalledWith('g2', 'visible'));
    await user.click(button('admin.cultural.delete', {name: 'Sapa'}));
    await user.click(confirm());
    await waitFor(() => expect(api.deleteCulturalGuide).toHaveBeenCalledWith('g2'));
    await user.click(button('admin.cultural.content.deleteAnswer', {name: 'Hoi An'}));
    await user.click(confirm());
    await waitFor(() => expect(api.deleteCulturalAnswer).toHaveBeenCalledWith('q1'));
    await user.click(button('admin.cultural.content.filter'));
    await user.click(screen.getByRole('button', {name: t('admin.cultural.content.filters.flagged')}));
    await waitFor(() => expect(api.fetchCulturalContent).toHaveBeenLastCalledWith('flagged'));
  }, 20000);

  it('shows empty lists and a failed load', async () => {
    api.fetchCulturalOverview.mockResolvedValue({
      ...adminOverview,
      settings: {...adminOverview.settings, updatedAt: '2026-12-20T00:00:00Z'},
      provider: {name: 'Google Gemini', configured: false, models: []},
      stats: {...adminOverview.stats, failureRate: null, avgLatencyMs: null},
      failures: [],
    });
    api.fetchCulturalSources.mockResolvedValue([]);
    api.fetchCulturalContent.mockResolvedValue({guides: [], answers: []});
    const first = page();
    expect(await screen.findByText(t('admin.cultural.sources.empty'))).toBeInTheDocument();
    expect(await screen.findByText(t('admin.cultural.content.empty'))).toBeInTheDocument();
    expect(screen.getByText(t('admin.cultural.noFailures'))).toBeInTheDocument();
    first.unmount();
    api.fetchCulturalOverview.mockRejectedValue(httpError(500));
    page();
    expect(await screen.findByText(t('admin.users.errors.loadFailed'))).toBeInTheDocument();
  });

  it('exports the counts as a PDF table', () => {
    const format = {number: String, percent: (v: number) => `${v}`, day: String, dateTime: String} as never;
    const table = culturalTable(adminOverview, i18n.t, format, 'en');
    expect(table.title).toBe(t('admin.export.cultural.title'));
    expect(table.rows.some(row => row[1] === t('admin.cultural.settings.blockedTerms') && row[2] === 'bad word')).toBe(true);
    const empty = culturalTable(
      {...adminOverview, settings: {...adminOverview.settings, enabled: false, preferredModel: 'model-a'}, stats: {...adminOverview.stats, failureRate: null, avgLatencyMs: null}},
      i18n.t, format, 'vi',
    );
    expect(empty.rows.some(row => row[2] === t('admin.export.cultural.off'))).toBe(true);
  });
});
