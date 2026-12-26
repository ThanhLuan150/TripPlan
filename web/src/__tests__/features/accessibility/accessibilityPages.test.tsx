// AI-011: requirements, checking a place, details, compatibility and comparison.
import {fireEvent, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {accessibilityApi} from '@/features/accessibility/api/accessibilityApi';
import AccessibilityPage from '@/features/accessibility/pages/AccessibilityPage';
import AccessibilityPreferencesPage from '@/features/accessibility/pages/AccessibilityPreferencesPage';
import AssessmentPage from '@/features/accessibility/pages/AssessmentPage';
import ComparePage from '@/features/accessibility/pages/ComparePage';
import PlacePage from '@/features/accessibility/pages/PlacePage';
import {accessibilityError} from '@/features/accessibility/errors';
import i18n from '@/lib/i18n';
import {currentPath, currentSearch, httpError, networkError, pending, renderWithProviders, t} from '../../utils/render';
import {assessment, categories, comparison, detail, emptyAssessment, places} from '../../fixtures/accessibility';

vi.mock('@/features/accessibility/api/accessibilityApi', () => ({
  accessibilityApi: {
    categories: vi.fn(), preferences: vi.fn(), savePreferences: vi.fn(), places: vi.fn(), place: vi.fn(),
    assess: vi.fn(), assessment: vi.fn(), compare: vi.fn(),
  },
}));

const api = vi.mocked(accessibilityApi);

beforeEach(() => {
  vi.resetAllMocks();
  api.categories.mockResolvedValue(categories);
  api.preferences.mockResolvedValue({requirements: ['wheelchair', 'custom_braille', 'gone'], customRequirements: ['Benches']});
  api.places.mockResolvedValue(places);
  api.place.mockResolvedValue(detail);
  api.assess.mockResolvedValue(assessment);
  api.assessment.mockResolvedValue(assessment);
  api.compare.mockResolvedValue(comparison);
});

const home = (search?: string) => renderWithProviders(<AccessibilityPage />, {route: '/accessibility', search});
const prefs = () => renderWithProviders(<AccessibilityPreferencesPage />, {route: '/accessibility/preferences'});
const placePage = () => renderWithProviders(<PlacePage />, {route: '/accessibility/places/d1', path: '/accessibility/places/:placeId'});
const result = () => renderWithProviders(<AssessmentPage />, {route: '/accessibility/assessments/a1', path: '/accessibility/assessments/:assessmentId'});
const compare = (search: string) => renderWithProviders(<ComparePage />, {route: '/accessibility/compare', search});
const button = (key: string, params?: Record<string, unknown>) => screen.getByRole('button', {name: t(key, params)});

describe('AccessibilityPage', () => {
  it('shows the requirements and checks the place a trip passed in', async () => {
    const user = userEvent.setup();
    home('?name=Cham%20Museum&province=Đà%20Nẵng');
    const needs = screen.getByRole('region', {name: t('accessibility.needs.title')});
    expect(await within(needs).findByText('Biển chữ nổi')).toBeInTheDocument();
    expect(within(needs).getByText('Benches')).toBeInTheDocument();
    expect(screen.getByRole('textbox', {name: t('accessibility.check.name')})).toHaveValue('Cham Museum');
    await user.click(button('accessibility.check.submit'));
    await waitFor(() => expect(api.assess).toHaveBeenCalledWith({name: 'Cham Museum', province: 'Đà Nẵng'}));
    expect(await currentPath()).toBe('/accessibility/assessments/a1');
  });

  it('uses the app dropdown for the province and says why a check failed', async () => {
    const user = userEvent.setup();
    api.preferences.mockResolvedValue({requirements: [], customRequirements: []});
    api.assess.mockRejectedValue(httpError(400, {code: 'NO_REQUIREMENTS'}));
    const {container} = home();
    expect(await screen.findByText(t('accessibility.needs.none'))).toBeInTheDocument();
    expect(button('accessibility.check.submit')).toBeDisabled();
    await user.type(screen.getByRole('textbox', {name: t('accessibility.check.name')}), 'X');
    await user.click(button('accessibility.check.province'));
    await user.click(screen.getByRole('button', {name: 'An Giang'}));
    await user.click(button('accessibility.check.submit'));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('accessibility.errors.noRequirements'));
    expect(api.assess).toHaveBeenCalledWith({name: 'X', province: 'An Giang'});
    expect(container.querySelector('select')).toBeNull();
  });

  it('marks what nobody verified in the list of places', async () => {
    api.places.mockResolvedValue([{...places[0], features: ['wheelchair'], barriers: ['quiet'], unverified: ['wheelchair']}]);
    home();
    const feature = t('accessibility.categories.wheelchair');
    expect(await screen.findByText(t('accessibility.places.unverifiedMark', {name: feature}))).toBeInTheDocument();
    expect(screen.getByText(t('accessibility.places.barrier', {name: t('accessibility.categories.quiet')}))).toBeInTheDocument();
  });

  it('filters places by recorded features and compares the selected ones', async () => {
    const user = userEvent.setup();
    home();
    expect(await screen.findByRole('link', {name: 'Cham Museum'})).toHaveAttribute('href', '/accessibility/places/d1');
    await user.click(await screen.findByRole('checkbox', {name: t('accessibility.categories.quiet')}));
    await user.click(screen.getByRole('checkbox', {name: t('accessibility.categories.wheelchair')}));
    await user.click(screen.getByRole('checkbox', {name: t('accessibility.categories.quiet')}));
    await user.type(screen.getByRole('searchbox'), 'cham');
    await waitFor(() => expect(api.places).toHaveBeenLastCalledWith({q: 'cham', province: undefined, features: 'wheelchair'}));
    const compareButton = button('accessibility.places.compare', {count: 0});
    expect(compareButton).toBeDisabled();
    await user.click(await screen.findByRole('checkbox', {name: t('accessibility.places.select', {name: 'Cham Museum'})}));
    await user.click(screen.getByRole('checkbox', {name: t('accessibility.places.select', {name: 'Dragon Bridge'})}));
    await user.click(button('accessibility.places.compare', {count: 2}));
    expect(await currentPath()).toBe('/accessibility/compare');
    expect(await currentSearch()).toBe('?ids=d1,d2');
  });

  it('says when nothing matches or the list cannot be loaded', async () => {
    api.places.mockResolvedValue([]);
    const first = home();
    expect(await screen.findByText(t('accessibility.places.empty'))).toBeInTheDocument();
    first.unmount();
    api.places.mockRejectedValue(httpError(500));
    home();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});

describe('AccessibilityPreferencesPage', () => {
  it('saves chosen and custom requirements, dropping a switched off one', async () => {
    const user = userEvent.setup();
    api.savePreferences.mockResolvedValue({requirements: [], customRequirements: []});
    prefs();
    expect(screen.getByRole('note')).toHaveTextContent(t('accessibility.preferences.privacy'));
    await user.click(await screen.findByRole('checkbox', {name: t('accessibility.categories.quiet')}));
    await user.click(screen.getByRole('checkbox', {name: t('accessibility.categories.wheelchair')}));
    const input = screen.getByRole('textbox', {name: t('accessibility.preferences.custom')});
    await user.type(input, 'Shade{Enter}');
    await user.type(input, 'shade');
    await user.click(button('accessibility.preferences.add'));
    await user.click(button('accessibility.preferences.remove', {name: 'Benches'}));
    await user.click(button('accessibility.preferences.save'));
    await waitFor(() => expect(api.savePreferences).toHaveBeenCalledWith({requirements: ['custom_braille', 'quiet'], customRequirements: ['Shade']}));
    expect(await screen.findByRole('status')).toHaveTextContent(t('accessibility.preferences.saved'));
  });

  it('shows why saving or loading failed', async () => {
    const user = userEvent.setup();
    api.savePreferences.mockRejectedValue(httpError(400, {code: 'INVALID_PREFERENCES'}));
    const first = prefs();
    await user.click(await screen.findByRole('button', {name: t('accessibility.preferences.save')}));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('accessibility.errors.invalidPreferences'));
    first.unmount();
    api.preferences.mockRejectedValue(networkError());
    prefs();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});

describe('PlacePage', () => {
  it('shows features, barriers, what is missing and the sources, then assesses', async () => {
    const user = userEvent.setup();
    placePage();
    const missing = await screen.findByRole('region', {name: t('accessibility.analysis.missing')});
    expect(missing).toHaveTextContent(t('accessibility.analysis.outdated'));
    expect(screen.getByText(t('accessibility.openData.no_match'))).toBeInTheDocument();
    expect(screen.getByText(t('accessibility.analysis.conflict'))).toBeInTheDocument();
    expect(screen.getByRole('link', {name: 'OpenStreetMap'})).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByText(t('accessibility.observations.place_steps', {value: '12'}))).toBeInTheDocument();
    await user.click(button('accessibility.check.forMe'));
    await waitFor(() => expect(api.assess).toHaveBeenCalledWith({destinationId: 'd1'}));
    expect(await currentPath()).toBe('/accessibility/assessments/a1');
  });

  it('reports a failed assessment and an unknown place', async () => {
    const user = userEvent.setup();
    api.assess.mockRejectedValue(httpError(429, {code: 'ACCESSIBILITY_RATE_LIMITED', retryAfterSeconds: 120}));
    const first = placePage();
    await user.click(await screen.findByRole('button', {name: t('accessibility.check.forMe')}));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('accessibility.errors.rateLimited', {minutes: 2}));
    first.unmount();
    api.place.mockRejectedValue(httpError(404));
    placePage();
    expect(await screen.findByRole('alert')).toHaveTextContent(t('accessibility.errors.notFound'));
  });
});

describe('AssessmentPage', () => {
  it('shows the indicators, explanation, confidence and alternatives', async () => {
    result();
    const summary = await screen.findByRole('region', {name: t('accessibility.result.title')});
    expect(summary).toHaveTextContent(t('accessibility.overall.partial'));
    expect(summary).toHaveTextContent('30%');
    expect(screen.getByText('Mapped as limited.')).toBeInTheDocument();
    expect(screen.getByText('Steps at the entrance')).toBeInTheDocument();
    expect(screen.getByRole('link', {name: 'Dragon Bridge'})).toHaveAttribute('href', '/accessibility/places/d2');
    expect(screen.getByRole('note')).toHaveTextContent(t('accessibility.disclaimer'));
  });

  it('says what is unavailable when nothing is recorded and the AI failed', async () => {
    api.assessment.mockResolvedValue(emptyAssessment);
    result();
    expect(await screen.findByText(t('accessibility.result.aiFailed'))).toBeInTheDocument();
    expect(screen.getByText(t('accessibility.openData.unavailable'))).toBeInTheDocument();
    expect(screen.getByText(t('accessibility.sources.none'))).toBeInTheDocument();
    expect(screen.queryByRole('region', {name: t('accessibility.result.alternatives')})).toBeNull();
  });
});

describe('ComparePage', () => {
  it('puts the places side by side and names the best recorded one', async () => {
    compare('?ids=d1,d2');
    const table = await screen.findByRole('table');
    expect(api.compare).toHaveBeenCalledWith(['d1', 'd2']);
    expect(within(table).getByRole('rowheader', {name: 'Benches'})).toBeInTheDocument();
    // an AI estimate and community data are never worded like a verified fact
    expect(within(table).getByText(t('accessibility.aiStatus.met'))).toBeInTheDocument();
    expect(within(table).getByText(t('accessibility.basis.ai'))).toBeInTheDocument();
    expect(within(table).getByText(t('accessibility.basis.open_data'))).toBeInTheDocument();
    expect(within(table).getAllByText(t('accessibility.result.restsOnUnverified'))).toHaveLength(1);
    expect(screen.getByText(t('accessibility.compare.best', {name: 'Cham Museum'}))).toBeInTheDocument();
  });

  it('names no winner, needs two places and reports failures', async () => {
    api.compare.mockResolvedValue({...comparison, best: null});
    const first = compare('?ids=d1,d2');
    expect(await screen.findByText(t('accessibility.compare.noBest'))).toBeInTheDocument();
    first.unmount();
    const second = compare('?ids=d1');
    expect(screen.getByText(t('accessibility.errors.invalidComparison'))).toBeInTheDocument();
    second.unmount();
    api.compare.mockRejectedValue(httpError(503, {code: 'ACCESSIBILITY_DISABLED'}));
    const third = compare('?ids=d1,d2');
    expect(await screen.findByRole('alert')).toHaveTextContent(t('accessibility.errors.disabled'));
    third.unmount();
    api.compare.mockReturnValue(pending());
    compare('?ids=d1,d2');
    expect(screen.queryByRole('table')).toBeNull();
  });
});

describe('in English', () => {
  it('names added requirements in English and waits for the data', async () => {
    await i18n.changeLanguage('en');
    api.preferences.mockResolvedValue({requirements: ['custom_braille'], customRequirements: []});
    const first = home();
    expect(await within(screen.getByRole('region', {name: t('accessibility.needs.title')})).findByText('Braille signs')).toBeInTheDocument();
    first.unmount();
    api.preferences.mockReturnValue(pending());
    const second = prefs();
    expect(screen.queryByRole('form')).toBeNull();
    second.unmount();
    api.place.mockReturnValue(pending());
    const third = placePage();
    expect(screen.queryByRole('button', {name: t('accessibility.check.forMe')})).toBeNull();
    third.unmount();
    api.assessment.mockRejectedValue(httpError(404));
    result();
    expect(await screen.findByRole('alert')).toHaveTextContent(t('accessibility.errors.notFound'));
    await i18n.changeLanguage('vi');
  });

  it('shows an assessment still loading, and ignores an empty check and a fifth place', async () => {
    const user = userEvent.setup();
    api.assessment.mockReturnValue(pending());
    const first = result();
    expect(screen.queryByRole('region', {name: t('accessibility.result.title')})).toBeNull();
    first.unmount();
    api.places.mockResolvedValue([1, 2, 3, 4, 5].map(n => ({...places[0], id: `p${n}`, name: `P${n}`})));
    home();
    fireEvent.submit(screen.getByRole('form', {name: t('accessibility.check.title')}));
    expect(api.assess).not.toHaveBeenCalled();
    const box = (n: number) => screen.getByRole('checkbox', {name: t('accessibility.places.select', {name: `P${n}`})});
    await screen.findByRole('link', {name: 'P1'});
    for (const n of [1, 2, 3, 4]) {
      await user.click(box(n));
    }
    expect(box(5)).toBeDisabled();
    await user.click(box(1));
    expect(box(5)).toBeEnabled();
  });
});

describe("gaps in the data", () => {
  it("copes with no address, no dates on alternatives and an unknown category key", async () => {
    api.place.mockResolvedValue({
      ...detail,
      destination: {...detail.destination, address: ""},
      analysis: {...detail.analysis, unverified: [], missing: [{key: "custom_gone", outdated: false}], features: [], barriers: [], observations: [], openDataStatus: null},
    });
    placePage();
    expect(await screen.findByText("Đà Nẵng")).toBeInTheDocument();
    expect(screen.getByText("custom_gone")).toBeInTheDocument();
    expect(screen.getByText(t("accessibility.analysis.noFeatures"))).toBeInTheDocument();
  });
});

describe('accessibilityError', () => {
  it('knows provider, connection and other failures', () => {
    expect(accessibilityError(httpError(503, {code: 'AI_BUSY'})).key).toBe('accessibility.errors.provider');
    expect(accessibilityError(httpError(429, {code: 'ACCESSIBILITY_RATE_LIMITED'})).params).toEqual({minutes: 1});
    expect(accessibilityError(httpError(400)).key).toBe('accessibility.errors.generic');
  });
});
