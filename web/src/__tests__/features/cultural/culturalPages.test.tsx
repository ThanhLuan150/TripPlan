// AI-012: building, reading, saving and deleting a guide, and asking questions.
import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {culturalApi} from '@/features/cultural/api/culturalApi';
import AskPage from '@/features/cultural/pages/AskPage';
import CulturalPage from '@/features/cultural/pages/CulturalPage';
import GuidePage from '@/features/cultural/pages/GuidePage';
import {currentPath, httpError, pending, renderWithProviders, t} from '../../utils/render';
import {answer, guide, guideHead, options, tripContext} from '../../fixtures/cultural';

vi.mock('@/features/cultural/api/culturalApi', () => ({
  culturalApi: {
    options: vi.fn(), tripContext: vi.fn(), guides: vi.fn(), guide: vi.fn(), generate: vi.fn(), save: vi.fn(),
    removeGuide: vi.fn(), ask: vi.fn(), history: vi.fn(), removeQuery: vi.fn(),
  },
}));

const api = vi.mocked(culturalApi);
const noHistory = {queries: [], page: 1, total: 0, hasMore: false};

beforeEach(() => {
  vi.resetAllMocks();
  api.options.mockResolvedValue(options);
  api.tripContext.mockResolvedValue(tripContext);
  api.guides.mockResolvedValue([guideHead]);
  api.guide.mockResolvedValue(guide);
  api.generate.mockResolvedValue(guide);
  api.save.mockResolvedValue({...guide, saved: true});
  api.removeGuide.mockResolvedValue();
  api.ask.mockResolvedValue(answer);
  api.history.mockResolvedValue({queries: [{...answer, id: 'q0', question: 'Old question?'}], page: 1, total: 21, hasMore: true});
  api.removeQuery.mockResolvedValue();
});

const home = (search?: string) => renderWithProviders(<CulturalPage />, {route: '/culture', search});
const guidePage = () => renderWithProviders(<GuidePage />, {route: '/culture/guides/g1', path: '/culture/guides/:guideId'});
const askPage = (search?: string) => renderWithProviders(<AskPage />, {route: '/culture/ask', search});
const button = (key: string, params?: Record<string, unknown>) => screen.getByRole('button', {name: t(key, params)});
const textbox = (key: string) => screen.getByRole('textbox', {name: t(key)});

describe('CulturalPage', () => {
  it('builds a guide with the app dropdowns, never a native select or window.confirm', async () => {
    const user = userEvent.setup();
    const native = vi.spyOn(window, 'confirm');
    const {container} = home('?destination=Hue');
    expect(textbox('cultural.form.destination')).toHaveValue('Hue');
    await screen.findByRole('link', {name: /Hue/});
    await user.click(button('cultural.form.country'));
    await user.click(screen.getByRole('button', {name: 'Thailand'}));
    await user.click(button('cultural.form.language'));
    await user.click(screen.getByRole('button', {name: '日本語'}));
    await user.type(textbox('cultural.form.activities'), 'temple, , market');
    await user.type(textbox('cultural.form.points'), 'Citadel');
    await user.click(button('cultural.form.submit'));
    await waitFor(() =>
      expect(api.generate).toHaveBeenCalledWith({
        destination: 'Hue', countryCode: 'TH', language: 'ja', tripPlanId: undefined, startDate: undefined, endDate: undefined,
        activities: ['temple', 'market'], pointsOfInterest: ['Citadel'],
      }),
    );
    expect(await currentPath()).toBe('/culture/guides/g1');
    expect(container.querySelector('select')).toBeNull();
    expect(native).not.toHaveBeenCalled();
  });

  it('fills in from a trip and lets its places be picked', async () => {
    const user = userEvent.setup();
    home('?trip=t1');
    await user.click(await screen.findByRole('checkbox', {name: 'Han Market'}));
    expect(textbox('cultural.form.destination')).toHaveValue('Đà Nẵng');
    expect(screen.getByRole('checkbox', {name: t('cultural.form.withDates')})).toBeChecked();
    await user.click(button('cultural.form.submit'));
    await waitFor(() =>
      expect(api.generate).toHaveBeenCalledWith(
        expect.objectContaining({tripPlanId: 't1', startDate: '2027-01-05', endDate: '2027-01-08', pointsOfInterest: ['Linh Ung Pagoda']}),
      ),
    );
  });

  it('takes dates typed by hand and says why a guide failed', async () => {
    const user = userEvent.setup();
    api.generate.mockRejectedValue(httpError(503, {code: 'CULTURAL_DISABLED'}));
    home();
    expect(button('cultural.form.submit')).toBeDisabled();
    await user.type(textbox('cultural.form.destination'), 'Sapa');
    await user.click(screen.getByRole('checkbox', {name: t('cultural.form.withDates')}));
    await user.click(screen.getByRole('button', {name: t('cultural.form.from')}));
    await user.keyboard('{Escape}');
    await user.click(button('cultural.form.submit'));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('cultural.errors.disabled'));
    expect(api.generate.mock.calls[0][0].startDate).toBeTruthy();
  });

  it('lists saved guides, shows all of them, and deletes one after confirming in the app', async () => {
    const user = userEvent.setup();
    api.guides.mockResolvedValue([{...guideHead, stale: true}]);
    home();
    expect(await screen.findByRole('link', {name: /Hue/})).toHaveAttribute('href', '/culture/guides/g1');
    expect(api.guides).toHaveBeenLastCalledWith(true);
    await user.click(button('cultural.guides.showAll'));
    await waitFor(() => expect(api.guides).toHaveBeenLastCalledWith(false));
    await user.click(await screen.findByRole('button', {name: t('cultural.guides.delete', {name: 'Hue'})}));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('common.cancel')}));
    expect(api.removeGuide).not.toHaveBeenCalled();
    await user.click(button('cultural.guides.delete', {name: 'Hue'}));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('cultural.guides.confirmDelete')}));
    await waitFor(() => expect(api.removeGuide).toHaveBeenCalledWith('g1'));
  });

  it('shows the empty, loading and failed states of the list', async () => {
    api.guides.mockResolvedValue([]);
    const first = home();
    expect(await screen.findByText(t('cultural.guides.empty'))).toBeInTheDocument();
    first.unmount();
    api.guides.mockReturnValue(pending());
    const second = home();
    expect(screen.queryByText(t('cultural.guides.empty'))).not.toBeInTheDocument();
    second.unmount();
    api.guides.mockRejectedValue(httpError(500));
    home();
    expect(await screen.findByRole('alert')).toHaveTextContent(t('cultural.errors.generic'));
  });
});

describe('GuidePage', () => {
  it('shows category and scenario cards with what each statement rests on, and saves the guide', async () => {
    const user = userEvent.setup();
    guidePage();
    expect(await screen.findByText('Calm and polite.')).toBeInTheDocument();
    expect(screen.queryByText('Cover shoulders in temples.')).not.toBeInTheDocument();
    const dress = screen.getByRole('button', {name: new RegExp(t('cultural.categories.dress'))});
    await user.click(dress);
    expect(screen.getByText('Cover shoulders in temples.')).toBeInTheDocument();
    expect(screen.getByText(t('cultural.types.law'))).toBeInTheDocument();
    await user.click(dress);
    expect(screen.queryByText('Cover shoulders in temples.')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', {name: new RegExp(t('cultural.scenarios.market'))}));
    expect(screen.getByText('Bargain politely.')).toBeInTheDocument();
    expect(screen.getAllByText(t('cultural.verifyLocally')).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', {name: 'Tourism office'})).toHaveAttribute('href', 'https://example.org');
    expect(screen.getByRole('link', {name: t('cultural.ask.open')})).toHaveAttribute('href', '/culture/ask?destination=Hue&country=VN');
    await user.click(button('cultural.guide.save'));
    await waitFor(() => expect(api.save).toHaveBeenCalledWith('g1', true));
    expect(await screen.findByRole('button', {name: t('cultural.guide.saved')})).toHaveAttribute('aria-pressed', 'true');
  });

  it('says when a guide is old, has no source, or cannot be read or saved', async () => {
    const user = userEvent.setup();
    api.guide.mockResolvedValue({
      ...guide, stale: true, sourceReferences: [],
      content: {overview: '', categories: [], scenarios: [], mistakes: [], personal: []},
    });
    api.save.mockRejectedValue(httpError(404));
    const first = guidePage();
    expect(await screen.findByText(t('cultural.guide.stale'))).toBeInTheDocument();
    expect(screen.getByText(t('cultural.sources.none'))).toBeInTheDocument();
    await user.click(button('cultural.guide.save'));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('cultural.errors.notFound'));
    first.unmount();
    api.guide.mockRejectedValue(httpError(404));
    guidePage();
    expect(await screen.findByRole('alert')).toHaveTextContent(t('cultural.errors.notFound'));
  });
});

describe('AskPage', () => {
  it('asks a suggested question about the trip and shows the answer', async () => {
    const user = userEvent.setup();
    askPage('?trip=t1');
    await waitFor(() => expect(textbox('cultural.form.destination')).toHaveValue('Đà Nẵng'));
    expect(button('cultural.ask.submit')).toBeDisabled();
    await user.click(button('cultural.ask.suggestions.tipping'));
    await user.click(button('cultural.ask.submit'));
    await waitFor(() =>
      expect(api.ask).toHaveBeenCalledWith({
        destination: 'Đà Nẵng', countryCode: 'VN', language: expect.any(String), question: t('cultural.ask.suggestions.tipping'), tripPlanId: 't1',
      }),
    );
    const region = await screen.findByRole('region', {name: t('cultural.ask.answer')});
    expect(within(region).getByText('Tipping is optional.')).toBeInTheDocument();
    expect(textbox('cultural.ask.question')).toHaveValue('');
  });

  it('pages through the history and deletes an entry after confirming', async () => {
    const user = userEvent.setup();
    askPage('?destination=Hue&country=TH');
    expect(await screen.findByText('Old question?')).toBeInTheDocument();
    await user.click(button('cultural.history.older'));
    await waitFor(() => expect(api.history).toHaveBeenLastCalledWith(2));
    await user.click(await screen.findByRole('button', {name: t('cultural.history.newer')}));
    await user.click(await screen.findByRole('button', {name: t('cultural.history.delete', {question: 'Old question?'})}));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('common.cancel')}));
    await user.click(button('cultural.history.delete', {question: 'Old question?'}));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('cultural.guides.confirmDelete')}));
    await waitFor(() => expect(api.removeQuery).toHaveBeenCalledWith('q0'));
  });

  it('shows errors and an empty history', async () => {
    const user = userEvent.setup();
    api.history.mockResolvedValue(noHistory);
    api.ask.mockRejectedValue(httpError(400, {code: 'INVALID_QUESTION'}));
    const first = askPage('?destination=Hue');
    expect(await screen.findByText(t('cultural.history.empty'))).toBeInTheDocument();
    await user.type(textbox('cultural.ask.question'), 'Why?');
    await user.click(button('cultural.ask.submit'));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('cultural.errors.invalidQuestion'));
    first.unmount();
    api.history.mockRejectedValue(httpError(500));
    askPage();
    expect(await screen.findByRole('alert')).toHaveTextContent(t('cultural.errors.generic'));
  }, 15000);
});
