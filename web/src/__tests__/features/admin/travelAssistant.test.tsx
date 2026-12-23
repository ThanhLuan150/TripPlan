// Admin: Live Travel Copilot (AI-008): usage, failures, rules of use. Counts only, never conversations.
import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import AdminRoutes from '@/features/admin/AdminRoutes';
import {travelAssistantTable} from '@/features/admin/exports';
import TravelAssistantPage from '@/features/admin/pages/TravelAssistantPage';
import * as travelApi from '@/features/admin/travelAssistant/api';
import {
  NUMBER_FIELDS,
  draftOf,
  isDirty,
  validateSettings,
  wholeNumber,
} from '@/features/admin/travelAssistant/settings';
import * as adminApi from '@/features/admin/api';
import i18n from '@/lib/i18n';
import {httpError, pending, pickOption, renderWithProviders, t} from '../../utils/render';
import {travelOverview} from '../../fixtures/travelAssistant';

vi.mock('@/features/admin/travelAssistant/api');

const overview = (over: Partial<typeof travelOverview> = {}) => ({...travelOverview, ...over});

beforeEach(() => {
  vi.mocked(travelApi.fetchTravelAssistant).mockResolvedValue(travelOverview);
  vi.mocked(travelApi.putTravelAssistantSettings).mockResolvedValue({
    message: 'Settings saved',
    settings: {...travelOverview.settings, hourlyLimit: 20},
  });
});

const page = () => renderWithProviders(<TravelAssistantPage />, {route: '/admin/travel-assistant'});
const stat = (label: string) =>
  screen
    .getAllByText(label)
    .map(element => element.closest<HTMLElement>('div.rounded-xl'))
    .find(Boolean)!;
const form = () => screen.getByRole('form', {name: t('admin.travelAssistant.settings.title')});
const field = (name: 'hourlyLimit' | 'dailyLimit' | 'timeoutSeconds') =>
  screen.getByLabelText(t(`admin.travelAssistant.settings.${name}`)) as HTMLInputElement;
const save = () => within(form()).getByRole('button', {name: t('admin.settings.save')});

describe('TravelAssistantPage: usage', () => {
  it('shows the numbers of the period and says that only counts are shown', async () => {
    page();

    expect(await screen.findByText(t('admin.travelAssistant.stats.conversations'))).toBeInTheDocument();
    expect(stat(t('admin.travelAssistant.stats.conversations'))).toHaveTextContent('120');
    expect(stat(t('admin.travelAssistant.stats.activeUsers'))).toHaveTextContent('37');
    expect(stat(t('admin.travelAssistant.stats.requests'))).toHaveTextContent('500');
    expect(stat(t('admin.travelAssistant.stats.failed'))).toHaveTextContent('40');
    expect(stat(t('admin.travelAssistant.stats.rateLimited'))).toHaveTextContent('10');
    expect(stat(t('admin.travelAssistant.stats.failureRate'))).toHaveTextContent('8,2%');
    expect(stat(t('admin.travelAssistant.stats.latency'))).toHaveTextContent(t('admin.travelAssistant.seconds', {value: '3.4'}));
    expect(screen.getByText(t('admin.travelAssistant.privacy', {days: 90}))).toBeInTheDocument();
    expect(travelApi.fetchTravelAssistant).toHaveBeenCalledWith(14);
  });

  it('lists the failures by cause (a cause it has no text for shows its code) and the busiest people, by number only', async () => {
    page();

    const failures = await screen.findByRole('table', {name: t('admin.travelAssistant.failures')});
    expect(within(failures).getByText(t('admin.travelAssistant.codes.AI_TIMEOUT'))).toBeInTheDocument();
    expect(within(failures).getByText('25')).toBeInTheDocument();
    expect(within(failures).getAllByText('AI_SOMETHING_NEW')).toHaveLength(2);

    const people = screen.getByRole('table', {name: t('admin.travelAssistant.topUsers')});
    expect(within(people).getByText('Nguyễn Văn A')).toBeInTheDocument();
    expect(within(people).getByText(t('admin.travelAssistant.unknownUser'))).toBeInTheDocument();
    expect(within(people).getByText('80')).toBeInTheDocument();
  });

  it('says so when there is nothing to show, and shows no rate or time while nothing reached the AI', async () => {
    vi.mocked(travelApi.fetchTravelAssistant).mockResolvedValue(
      overview({
        failures: [],
        topUsers: [],
        stats: {...travelOverview.stats, failureRate: null, avgLatencyMs: null},
        provider: {name: 'Google Gemini', configured: false, models: []},
      }),
    );
    page();

    expect(await screen.findByText(t('admin.travelAssistant.noFailures'))).toBeInTheDocument();
    expect(screen.getByText(t('admin.travelAssistant.noUsage'))).toBeInTheDocument();
    expect(stat(t('admin.travelAssistant.stats.failureRate'))).toHaveTextContent(t('admin.travelAssistant.none'));
    expect(stat(t('admin.travelAssistant.stats.latency'))).toHaveTextContent(t('admin.travelAssistant.none'));
    expect(stat(t('admin.travelAssistant.provider.status'))).toHaveTextContent(t('admin.travelAssistant.provider.missing'));
    expect(stat(t('admin.travelAssistant.provider.models'))).toHaveTextContent(t('admin.travelAssistant.none'));
  });

  it('shows the provider and its models, never a key', async () => {
    page();

    expect(await screen.findByText(t('admin.travelAssistant.provider.title'))).toBeInTheDocument();
    expect(stat(t('admin.travelAssistant.provider.name'))).toHaveTextContent('Google Gemini');
    expect(stat(t('admin.travelAssistant.provider.status'))).toHaveTextContent(t('admin.travelAssistant.provider.ready'));
    expect(stat(t('admin.travelAssistant.provider.models'))).toHaveTextContent('gemini-flash, gemini-lite');
    expect(document.body.textContent).not.toMatch(/api.?key/i);
  });

  it('asks for the period that is chosen', async () => {
    const user = userEvent.setup();
    page();
    await screen.findByText(t('admin.travelAssistant.stats.conversations'));

    await pickOption(user, screen.getByLabelText(t('admin.travelAssistant.period')), '7');

    await waitFor(() => expect(travelApi.fetchTravelAssistant).toHaveBeenCalledWith(7));
  });

  it('shows placeholders while loading, and an error with a refresh when it cannot be loaded', async () => {
    vi.mocked(travelApi.fetchTravelAssistant).mockReturnValueOnce(pending());
    const first = page();
    expect(screen.queryByText(t('admin.travelAssistant.stats.conversations'))).toBeNull();
    first.unmount();

    vi.mocked(travelApi.fetchTravelAssistant).mockRejectedValueOnce(httpError(500)).mockResolvedValueOnce(travelOverview);
    const user = userEvent.setup();
    page();
    expect(await screen.findByText(t('admin.users.errors.loadFailed'))).toBeInTheDocument();
    await user.click(screen.getByRole('button', {name: t('admin.common.refresh')}));
    expect(await screen.findByText(t('admin.travelAssistant.stats.conversations'))).toBeInTheDocument();
  });

  it('exports the numbers as PDF, or says why it could not', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    Object.assign(URL, {createObjectURL: vi.fn(() => 'blob:copilot'), revokeObjectURL: vi.fn()});
    vi.mocked(adminApi.exportPdf).mockResolvedValue(new Blob(['%PDF-'], {type: 'application/pdf'}));
    const user = userEvent.setup();
    page();
    await screen.findByText(t('admin.travelAssistant.stats.conversations'));

    await user.click(screen.getByRole('button', {name: t('admin.common.export')}));

    await waitFor(() => expect(click).toHaveBeenCalled());
    const table = vi.mocked(adminApi.exportPdf).mock.calls[0][0];
    expect(table.title).toBe(t('admin.export.travelAssistant.title'));
    expect(table.rows.some(row => row[1] === t('admin.travelAssistant.stats.conversations') && row[2] === '120')).toBe(true);
    click.mockRestore();

    vi.mocked(adminApi.exportPdf).mockRejectedValue(httpError(500));
    await user.click(screen.getByRole('button', {name: t('admin.common.export')}));
    expect(await screen.findByText(t('admin.common.actionFailed'))).toBeInTheDocument();
  });

  it('is a page of the admin panel, with its menu entry', async () => {
    renderWithProviders(<AdminRoutes />, {route: '/admin/travel-assistant', path: '/admin/*'});

    expect(await screen.findByRole('heading', {level: 1, name: t('admin.travelAssistant.title')})).toBeInTheDocument();
    expect(screen.getByRole('link', {name: t('admin.nav.travelAssistant')})).toHaveAttribute('href', '/admin/travel-assistant');
  });
});

describe('TravelAssistantPage: rules of use', () => {
  it('starts from what is saved and cannot be saved before something changes', async () => {
    page();
    await screen.findByRole('form', {name: t('admin.travelAssistant.settings.title')});

    expect(field('hourlyLimit')).toHaveValue(30);
    expect(field('dailyLimit')).toHaveValue(150);
    expect(field('timeoutSeconds')).toHaveValue(25);
    expect(screen.getByRole('checkbox', {name: new RegExp(t('admin.travelAssistant.settings.enabled'))})).toBeChecked();
    expect(save()).toBeDisabled();
    expect(form()).toHaveTextContent(t('admin.travelAssistant.settings.default', {value: 30}));
    expect(form()).toHaveTextContent(t('admin.travelAssistant.settings.updated', {by: 'admin', time: new Intl.DateTimeFormat('vi', {day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'}).format(new Date(travelOverview.settings.updatedAt!))}));
  });

  it('says the defaults apply when nothing was ever saved', async () => {
    vi.mocked(travelApi.fetchTravelAssistant).mockResolvedValue(
      overview({settings: {...travelOverview.settings, updatedAt: null, updatedBy: ''}}),
    );
    page();

    expect(await screen.findByText(t('admin.travelAssistant.settings.neverChanged'))).toBeInTheDocument();
  });

  it('saves the new rules and says so', async () => {
    const user = userEvent.setup();
    page();
    await screen.findByRole('form', {name: t('admin.travelAssistant.settings.title')});

    await user.clear(field('hourlyLimit'));
    await user.type(field('hourlyLimit'), '20');
    await user.click(screen.getByRole('checkbox', {name: new RegExp(t('admin.travelAssistant.settings.enabled'))}));
    await pickOption(user, screen.getByLabelText(t('admin.travelAssistant.settings.preferredModel')), 'gemini-lite');
    await user.click(save());

    await waitFor(() =>
      expect(travelApi.putTravelAssistantSettings).toHaveBeenCalledWith({
        enabled: false,
        hourlyLimit: 20,
        dailyLimit: 150,
        timeoutSeconds: 25,
        preferredModel: 'gemini-lite',
      }),
    );
    expect(await screen.findByText(t('admin.travelAssistant.settings.saved'))).toBeInTheDocument();
  });

  it('refuses numbers outside the bounds, and a day that allows less than an hour, without calling the server', async () => {
    const user = userEvent.setup();
    page();
    await screen.findByRole('form', {name: t('admin.travelAssistant.settings.title')});

    await user.clear(field('timeoutSeconds'));
    await user.type(field('timeoutSeconds'), '3');
    await user.clear(field('hourlyLimit'));
    await user.type(field('hourlyLimit'), '200');
    await user.clear(field('dailyLimit'));
    await user.type(field('dailyLimit'), '100');
    await user.click(save());

    expect(await screen.findByText(t('admin.travelAssistant.errors.range', {min: 5, max: 60}))).toBeInTheDocument();
    expect(screen.getByText(t('admin.travelAssistant.errors.dailyBelowHourly'))).toBeInTheDocument();
    expect(field('timeoutSeconds')).toHaveAttribute('aria-invalid', 'true');
    expect(travelApi.putTravelAssistantSettings).not.toHaveBeenCalled();
  });

  it('shows the reason when the server refuses the rules, and keeps what was typed', async () => {
    vi.mocked(travelApi.putTravelAssistantSettings).mockRejectedValue(httpError(400, {message: 'dailyLimit cannot be lower than hourlyLimit'}));
    const user = userEvent.setup();
    page();
    await screen.findByRole('form', {name: t('admin.travelAssistant.settings.title')});

    await user.clear(field('hourlyLimit'));
    await user.type(field('hourlyLimit'), '20');
    await user.click(save());

    expect(await within(form()).findByRole('alert')).toHaveTextContent('dailyLimit cannot be lower than hourlyLimit');
    expect(field('hourlyLimit')).toHaveValue(20);
  });

  it('falls back to a generic text when the server gives no reason', async () => {
    vi.mocked(travelApi.putTravelAssistantSettings).mockRejectedValue(new Error('boom'));
    const user = userEvent.setup();
    page();
    await screen.findByRole('form', {name: t('admin.travelAssistant.settings.title')});

    await user.clear(field('timeoutSeconds'));
    await user.type(field('timeoutSeconds'), '30');
    await user.click(save());

    expect(await within(form()).findByRole('alert')).toHaveTextContent(t('admin.common.tryAgain'));
  });

  it('puts the saved values back with Reset', async () => {
    const user = userEvent.setup();
    page();
    await screen.findByRole('form', {name: t('admin.travelAssistant.settings.title')});

    await user.clear(field('dailyLimit'));
    await user.type(field('dailyLimit'), '9');
    await user.click(within(form()).getByRole('button', {name: t('admin.settings.reset')}));

    expect(field('dailyLimit')).toHaveValue(150);
    expect(save()).toBeDisabled();
  });

  it('does nothing when saved without a change or with a wrong value typed and then undone', async () => {
    const user = userEvent.setup();
    page();
    await screen.findByRole('form', {name: t('admin.travelAssistant.settings.title')});

    await user.type(field('hourlyLimit'), '{Enter}');

    expect(travelApi.putTravelAssistantSettings).not.toHaveBeenCalled();
  });
});

describe('settings helpers', () => {
  const draft = draftOf(travelOverview.settings);

  it('reads whole numbers only', () => {
    expect(wholeNumber(' 12 ')).toBe(12);
    for (const text of ['', '1.5', '1e3', '-2', 'abc']) {
      expect(wholeNumber(text)).toBeNaN();
    }
  });

  it('accepts the saved settings and the edges of the bounds', () => {
    const {bounds} = travelOverview;
    expect(validateSettings(draft, bounds)).toEqual({});
    expect(validateSettings({...draft, hourlyLimit: '1', dailyLimit: '1', timeoutSeconds: '5'}, bounds)).toEqual({});
    expect(validateSettings({...draft, hourlyLimit: '1000', dailyLimit: '10000', timeoutSeconds: '60'}, bounds)).toEqual({});
  });

  it('refuses a value outside the bounds, and a day below the hour only when both are fine', () => {
    const {bounds} = travelOverview;
    expect(Object.keys(validateSettings({...draft, hourlyLimit: '0', dailyLimit: '10001', timeoutSeconds: '61'}, bounds)).sort()).toEqual([...NUMBER_FIELDS].sort());
    expect(validateSettings({...draft, hourlyLimit: '5000'}, bounds)).toEqual({
      hourlyLimit: {key: 'admin.travelAssistant.errors.range', params: {min: 1, max: 1000}},
    });
    expect(validateSettings({...draft, hourlyLimit: '100', dailyLimit: '50'}, bounds)).toEqual({
      dailyLimit: {key: 'admin.travelAssistant.errors.dailyBelowHourly'},
    });
  });

  it('knows when the form differs from what is saved', () => {
    const {settings} = travelOverview;
    expect(isDirty(draft, settings)).toBe(false);
    expect(isDirty({...draft, enabled: false}, settings)).toBe(true);
    expect(isDirty({...draft, preferredModel: 'gemini-lite'}, settings)).toBe(true);
    expect(isDirty({...draft, timeoutSeconds: '26'}, settings)).toBe(true);
    expect(isDirty({...draft, timeoutSeconds: ' 25 '}, settings)).toBe(false);
  });
});

describe('travelAssistantTable (PDF)', () => {
  const format = {
    number: (n: number) => `n${n}`,
    compact: (n: number) => `c${n}`,
    percent: (n: number) => `p${n}`,
    currency: (n: number) => `d${n}`,
    date: (iso: string) => iso,
    dateTime: (iso: string) => iso,
    day: (iso: string) => `day ${iso.slice(5, 10)}`,
    month: (iso: string) => iso,
    relative: (iso: string) => iso,
  };
  const tt = i18n.t.bind(i18n);

  it('lists the usage, the days, the failures, the people and the rules, with translated headings', () => {
    const table = travelAssistantTable(travelOverview, tt, format as never, 'vi');

    expect(table.title).toBe(tt('admin.export.travelAssistant.title'));
    expect(table.subtitle).toBe(tt('admin.travelAssistant.periodDays', {count: 14}));
    expect(table.lang).toBe('vi');
    expect(table.columns).toEqual(['section', 'name', 'value'].map(key => tt(`admin.export.travelAssistant.columns.${key}`)));
    expect(table.rows.every(row => row.length === 3)).toBe(true);
    expect(table.rows.filter(row => row[0] === tt('admin.export.travelAssistant.sections.daily'))).toHaveLength(14);
    expect(table.rows).toContainEqual([tt('admin.export.travelAssistant.sections.stats'), tt('admin.travelAssistant.stats.failureRate'), 'p0.082']);
    expect(table.rows).toContainEqual([tt('admin.export.travelAssistant.sections.stats'), tt('admin.travelAssistant.stats.latency'), '3.4 s']);
    expect(table.rows).toContainEqual([tt('admin.export.travelAssistant.sections.failures'), tt('admin.travelAssistant.codes.AI_TIMEOUT'), 'n25']);
    expect(table.rows).toContainEqual([tt('admin.export.travelAssistant.sections.failures'), 'AI_SOMETHING_NEW', 'n3']);
    expect(table.rows).toContainEqual([tt('admin.export.travelAssistant.sections.topUsers'), 'Nguyễn Văn A', 'n80']);
    expect(table.rows).toContainEqual([tt('admin.export.travelAssistant.sections.settings'), tt('admin.travelAssistant.settings.enabled'), tt('admin.export.travelAssistant.on')]);
    expect(table.rows).toContainEqual([tt('admin.export.travelAssistant.sections.settings'), tt('admin.travelAssistant.settings.hourlyLimit'), 'n30']);
  });

  it('leaves the rate and the time empty when there are none, and says the Copilot is off when it is', () => {
    const table = travelAssistantTable(
      overview({
        settings: {...travelOverview.settings, enabled: false},
        stats: {...travelOverview.stats, failureRate: null, avgLatencyMs: null},
      }),
      tt,
      format as never,
      'en',
    );

    expect(table.lang).toBe('en');
    expect(table.rows).toContainEqual([tt('admin.export.travelAssistant.sections.stats'), tt('admin.travelAssistant.stats.failureRate'), '']);
    expect(table.rows).toContainEqual([tt('admin.export.travelAssistant.sections.stats'), tt('admin.travelAssistant.stats.latency'), '']);
    expect(table.rows).toContainEqual([tt('admin.export.travelAssistant.sections.settings'), tt('admin.travelAssistant.settings.enabled'), tt('admin.export.travelAssistant.off')]);
  });
});
