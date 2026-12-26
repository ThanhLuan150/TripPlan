// Admin: language coach (AI-013): counts, settings, levels, scenarios and prompt templates.
import {fireEvent, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {languageCoachTable} from '@/features/admin/exports';
import * as adminApi from '@/features/admin/language/api';
import LanguageCoachAdminPage from '@/features/admin/pages/LanguageCoachAdminPage';
import i18n from '@/lib/i18n';
import * as pdf from '@/features/admin/pdf';
import {httpError, renderWithProviders, t} from '../../utils/render';
import {adminScenarios, coachOverview} from '../../fixtures/language';

vi.mock('@/features/admin/language/api');
vi.mock('@/features/admin/pdf', () => ({downloadPdf: vi.fn()}));

const api = vi.mocked(adminApi);

beforeEach(() => {
  vi.resetAllMocks();
  api.fetchCoachOverview.mockResolvedValue(coachOverview);
  api.fetchScenarios.mockResolvedValue(adminScenarios);
  api.putCoachSettings.mockResolvedValue({message: 'ok', settings: coachOverview.settings});
});

const page = () => renderWithProviders(<LanguageCoachAdminPage />, {route: '/admin/language-coach'});
const button = (key: string, params?: Record<string, unknown>) => screen.getByRole('button', {name: t(key, params)});
const textbox = (form: HTMLElement, key: string) => within(form).getByRole('textbox', {name: t(key)});
const scenarioForm = () => screen.findByRole('form', {name: t('admin.languageCoach.scenarios.form')});

describe('admin language coach', () => {
  it('shows usage and errors without any native select or window.confirm', async () => {
    const native = vi.spyOn(window, 'confirm');
    const {container} = page();
    const failures = await screen.findByRole('table', {name: t('admin.languageCoach.failures')});
    expect(within(failures).getByText(t('admin.travelAssistant.codes.AI_BUSY'))).toBeInTheDocument();
    expect(screen.getByText(t('admin.languageCoach.privacy', {days: 90}))).toBeInTheDocument();
    expect(container.querySelector('select')).toBeNull();
    expect(native).not.toHaveBeenCalled();
  });

  it('saves languages, levels and limits, and refuses bad ones', async () => {
    const user = userEvent.setup();
    api.putCoachSettings.mockRejectedValueOnce(httpError(400, {message: 'No good'}));
    page();
    const form = await screen.findByRole('form', {name: t('admin.languageCoach.settings.title')});
    const save = within(form).getByRole('button', {name: t('admin.settings.save')});
    const hourly = within(form).getByLabelText(t('admin.languageCoach.settings.hourlyLimit'));
    await user.clear(hourly);
    await user.type(hourly, '500');
    expect(save).toBeDisabled();
    await user.clear(hourly);
    await user.type(hourly, '0');
    expect(save).toBeDisabled();
    await user.clear(hourly);
    await user.type(hourly, '30');
    await user.click(within(form).getByRole('checkbox', {name: 'French'}));
    await user.click(within(form).getByRole('checkbox', {name: t('languageCoach.levels.advanced')}));
    await user.click(save);
    expect(await within(form).findByRole('alert')).toHaveTextContent('No good');
    await user.click(save);
    await waitFor(() =>
      expect(api.putCoachSettings).toHaveBeenLastCalledWith(
        expect.objectContaining({
          hourlyLimit: 30,
          targetLanguages: ['en', 'ja', 'fr'],
          levels: expect.arrayContaining([expect.objectContaining({key: 'advanced', enabled: false})]),
        }),
      ),
    );
  }, 20000);

  it('adds, edits, switches off and deletes scenarios', async () => {
    const user = userEvent.setup();
    page();
    const form = await scenarioForm();
    await screen.findByText('Pharmacy');
    // a predefined one has no delete button
    expect(screen.queryByRole('button', {name: t('admin.languageCoach.scenarios.delete', {name: 'Hotel check-in'})})).toBeNull();

    await user.type(textbox(form, 'admin.languageCoach.scenarios.name'), 'Bank');
    await user.type(textbox(form, 'admin.languageCoach.scenarios.promptTemplate'), 'You are a bank teller helping a visitor.');
    await user.click(within(form).getByRole('checkbox', {name: 'Japanese'}));
    await user.click(within(form).getByRole('button', {name: t('admin.languageCoach.scenarios.add')}));
    await waitFor(() =>
      expect(api.createScenario.mock.calls[0][0]).toMatchObject({name: 'Bank', category: 'social', supportedLanguages: ['ja']}),
    );

    await user.click(button('admin.languageCoach.scenarios.edit', {name: 'Pharmacy'}));
    await user.click(within(form).getByRole('button', {name: t('admin.settings.save')}));
    await waitFor(() => expect(api.updateScenario).toHaveBeenCalledWith('sc2', expect.objectContaining({name: 'Pharmacy'})));

    await user.click(button('admin.languageCoach.scenarios.switchOff'));
    await waitFor(() => expect(api.updateScenario).toHaveBeenCalledWith('sc1', {isActive: false}));
    await user.click(button('admin.languageCoach.scenarios.switchOn'));
    await waitFor(() => expect(api.updateScenario).toHaveBeenCalledWith('sc2', {isActive: true}));

    await user.click(button('admin.languageCoach.scenarios.edit', {name: 'Pharmacy'}));
    await user.click(button('admin.languageCoach.scenarios.delete', {name: 'Pharmacy'}));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', {name: t('admin.languageCoach.confirmDelete')}));
    await waitFor(() => expect(api.deleteScenario).toHaveBeenCalled());
    expect(api.deleteScenario.mock.calls[0][0]).toBe('sc2');
  }, 30000);

  it('exports from the page, and says when there is no data yet or no provider', async () => {
    const user = userEvent.setup();
    const download = vi.mocked(pdf.downloadPdf).mockResolvedValue();
    api.fetchCoachOverview.mockResolvedValue({
      ...coachOverview,
      provider: {...coachOverview.provider, configured: false},
      stats: {...coachOverview.stats, failureRate: null, avgLatencyMs: null},
    });
    page();
    expect(await screen.findByText(t('admin.languageCoach.missing'), {exact: false})).toBeInTheDocument();
    expect(screen.getAllByText(t('admin.languageCoach.none'))).toHaveLength(2);
    await user.click(button('admin.common.export'));
    expect(download).toHaveBeenCalled();
  });

  it('unchecks a language, keeps an untouched form, and names who saved last', async () => {
    const user = userEvent.setup();
    api.fetchCoachOverview.mockResolvedValue({
      ...coachOverview,
      settings: {...coachOverview.settings, updatedAt: '2026-12-20T10:00:00.000Z', updatedBy: 'Lan'},
    });
    api.putCoachSettings.mockRejectedValue(httpError(500));
    page();
    const form = await screen.findByRole('form', {name: t('admin.languageCoach.settings.title')});
    expect(form).toHaveTextContent('Lan');
    fireEvent.submit(form);
    expect(api.putCoachSettings).not.toHaveBeenCalled();
    await user.click(within(form).getByRole('checkbox', {name: 'Japanese'}));
    await user.click(within(form).getByRole('button', {name: t('admin.settings.save')}));
    expect(await within(form).findByRole('alert')).toHaveTextContent(t('admin.common.tryAgain'));
    expect(api.putCoachSettings.mock.calls[0][0]).toMatchObject({targetLanguages: ['en']});
  });

  it('shows a dash for an unnamed last editor, and deletes a scenario that is not being edited', async () => {
    const user = userEvent.setup();
    api.fetchCoachOverview.mockResolvedValue({
      ...coachOverview,
      settings: {...coachOverview.settings, updatedAt: '2026-12-20T10:00:00.000Z', updatedBy: ''},
    });
    page();
    const settings = await screen.findByRole('form', {name: t('admin.languageCoach.settings.title')});
    expect(settings).toHaveTextContent('-');
    await screen.findByText('Pharmacy');
    await user.click(button('admin.languageCoach.scenarios.delete', {name: 'Pharmacy'}));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', {name: t('admin.languageCoach.confirmDelete')}));
    await waitFor(() => expect(api.deleteScenario).toHaveBeenCalled());
  });

  it('shows a failed load', async () => {
    api.fetchCoachOverview.mockRejectedValue(httpError(500));
    page();
    expect(await screen.findByText(t('admin.users.errors.loadFailed'))).toBeInTheDocument();
  });

  it('exports the counts as a PDF table', () => {
    const format = {number: String, percent: (v: number) => `${v}`, day: String, dateTime: String} as never;
    const table = languageCoachTable(coachOverview, i18n.t, format, 'en');
    expect(table.title).toBe(t('admin.export.languageCoach.title'));
    expect(table.rows.some(row => row[2] === 'en, ja')).toBe(true);
    const off = languageCoachTable(
      {...coachOverview, settings: {...coachOverview.settings, enabled: false, preferredModel: 'model-a'}, stats: {...coachOverview.stats, failureRate: null, avgLatencyMs: null}},
      i18n.t, format, 'vi',
    );
    expect(off.rows.some(row => row[2] === t('admin.export.languageCoach.off'))).toBe(true);
  });
});
