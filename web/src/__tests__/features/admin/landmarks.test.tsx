// Admin: landmark recognition (AI-014): usage, failed requests, provider and limits, trusted sources, PDF export.
import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {landmarkTable} from '@/features/admin/exports';
import * as adminApi from '@/features/admin/landmarks/api';
import LandmarkAdminPage from '@/features/admin/pages/LandmarkAdminPage';
import * as pdf from '@/features/admin/pdf';
import i18n from '@/lib/i18n';
import {httpError, renderWithProviders, t} from '../../utils/render';
import {adminOverview, adminSource} from '../../fixtures/landmarks';

vi.mock('@/features/admin/landmarks/api');
vi.mock('@/features/admin/pdf', async original => ({...(await original<typeof pdf>()), downloadPdf: vi.fn()}));

const api = vi.mocked(adminApi);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(pdf.downloadPdf).mockResolvedValue(undefined as never);
  api.fetchLandmarkOverview.mockResolvedValue(adminOverview);
  api.fetchLandmarkSources.mockResolvedValue([adminSource, {...adminSource, id: 's2', name: 'Old site', status: 'revoked'}]);
  api.putLandmarkSettings.mockResolvedValue({message: 'ok', settings: adminOverview.settings});
  api.createLandmarkSource.mockResolvedValue();
  api.updateLandmarkSource.mockResolvedValue();
  api.deleteLandmarkSource.mockResolvedValue();
});

const page = () => renderWithProviders(<LandmarkAdminPage />, {route: '/admin/landmarks'});
const button = (key: string, params?: Record<string, unknown>) => screen.getByRole('button', {name: t(key, params)});

describe('admin landmark recognition', () => {
  it('shows usage and failed requests without any native select or window.confirm, and exports a PDF', async () => {
    const user = userEvent.setup();
    const native = vi.spyOn(window, 'confirm');
    const {container} = page();
    const recent = await screen.findByRole('table', {name: t('admin.landmarks.recent')});
    expect(within(recent).getByText(t('admin.travelAssistant.codes.AI_BUSY'))).toBeInTheDocument();
    expect(screen.getByText(t('admin.landmarks.privacy', {days: 90}))).toBeInTheDocument();
    await user.click(button('admin.common.export'));
    expect(pdf.downloadPdf).toHaveBeenCalled();
    expect(container.querySelector('select')).toBeNull();
    expect(native).not.toHaveBeenCalled();
  });

  it('configures the provider and the upload limits', async () => {
    const user = userEvent.setup();
    page();
    const form = await screen.findByRole('form', {name: t('admin.landmarks.settings.title')});
    await user.click(within(form).getByRole('checkbox', {name: t('admin.landmarks.settings.wikipediaEnabled')}));
    const size = within(form).getByRole('spinbutton', {name: t('admin.landmarks.settings.maxImageMb')});
    await user.clear(size);
    await user.type(size, '8');
    await user.click(within(form).getByRole('button', {name: t('admin.settings.save')}));
    await waitFor(() => expect(api.putLandmarkSettings).toHaveBeenCalled());
    expect(api.putLandmarkSettings.mock.calls[0][0]).toMatchObject({wikipediaEnabled: false, maxImageMb: 8, maxCandidates: 3});
  });

  it('adds, edits, revokes and deletes trusted sources', async () => {
    const user = userEvent.setup();
    api.createLandmarkSource.mockRejectedValueOnce(httpError(400, {message: 'nope'}));
    page();
    const form = await screen.findByRole('form', {name: t('admin.landmarks.sources.add')});
    const field = (key: string) => within(form).getByRole('textbox', {name: t(`admin.landmarks.sources.${key}`)});
    await user.type(field('name'), 'Guide');
    await user.type(field('landmarks'), 'Temple{Enter}{Enter}Pagoda');
    await user.type(field('information'), 'Checked.');
    await user.click(within(form).getByRole('button', {name: t('admin.landmarks.sources.add')}));
    await waitFor(() => expect(api.createLandmarkSource).toHaveBeenCalled());
    expect(api.createLandmarkSource.mock.calls[0][0]).toEqual({name: 'Guide', publisher: '', url: '', landmarks: ['Temple', 'Pagoda'], information: 'Checked.'});

    await user.click(button('admin.landmarks.sources.editNamed', {name: 'Heritage office'}));
    const editForm = screen.getByRole('form', {name: t('admin.landmarks.sources.editTitle')});
    await user.click(within(editForm).getByRole('button', {name: t('admin.landmarks.sources.save')}));
    await waitFor(() => expect(api.updateLandmarkSource).toHaveBeenCalledWith('s1', expect.objectContaining({landmarks: ['Temple of Literature']})));
    await user.click(button('admin.landmarks.sources.editNamed', {name: 'Heritage office'}));
    await user.click(button('common.cancel'));

    await user.click(button('admin.landmarks.sources.revoke'));
    await waitFor(() => expect(api.updateLandmarkSource).toHaveBeenCalledWith('s1', {status: 'revoked'}));
    await user.click(button('admin.landmarks.sources.restore'));
    await waitFor(() => expect(api.updateLandmarkSource).toHaveBeenCalledWith('s2', {status: 'active'}));

    await user.click(button('admin.landmarks.sources.editNamed', {name: 'Heritage office'}));
    await user.click(button('admin.landmarks.sources.deleteNamed', {name: 'Heritage office'}));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', {name: t('admin.landmarks.sources.confirmDelete')}));
    await waitFor(() => expect(api.deleteLandmarkSource).toHaveBeenCalledWith('s1'));
  });

  it('writes the counts, never a person, into the export', () => {
    const format = {number: String, percent: String, day: String, dateTime: String} as never;
    const table = landmarkTable(adminOverview, i18n.t, format, 'en');
    expect(table.rows.length).toBeGreaterThan(15);
    const off = landmarkTable(
      {...adminOverview, settings: {...adminOverview.settings, enabled: false}, stats: {...adminOverview.stats, failureRate: null, avgLatencyMs: null}},
      i18n.t, format, 'vi',
    );
    expect(off.rows).toContainEqual([t('admin.export.landmarks.sections.settings'), t('admin.landmarks.settings.enabled'), t('admin.export.landmarks.off')]);
  });
});
