import {screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {tripsApi} from '@/features/trips/api/tripsApi';
import WeatherWidget from '@/features/trips/components/WeatherWidget';
import type {DayWeather, TripDay, TripWeather, WeatherDay, WeatherSuggestion} from '@/features/trips/types';
import {httpError, networkError, pending, renderWithProviders, t} from '../../../utils/render';

vi.mock('@/features/trips/api/tripsApi');

const forecast = (date: string, extra = {}) => ({date, condition: 'clear' as const, weatherCode: 0, tempMin: 17, tempMax: 26, precipProbability: 10, precipSum: 0, windMax: 12, ...extra});
const day = (n: number, extra: Partial<WeatherDay> = {}): WeatherDay => ({
  dayId: `d${n}`, day: n, title: `Ngày ${n}`, date: `2026-12-${16 + n}`, status: 'forecast', availableFrom: null, warning: null, forecast: forecast(`2026-12-${16 + n}`), ...extra,
});
const weather = (extra: Partial<TripWeather> = {}): TripWeather => ({
  available: true,
  reason: null,
  provider: {name: 'Open-Meteo', url: 'https://open-meteo.com/'},
  location: {name: 'Lâm Đồng', latitude: 11.94, longitude: 108.46, timezone: 'Asia/Ho_Chi_Minh'},
  range: {from: '2026-12-16', to: '2026-12-31'},
  today: '2026-12-16',
  maxDays: 16,
  fetchedAt: '2026-12-16T03:00:00.000Z',
  expiresAt: '2026-12-16T04:00:00.000Z',
  warningDays: 1,
  days: [
    day(1, {warning: {level: 'caution', reasons: ['rain']}, forecast: forecast('2026-12-17', {condition: 'rain', weatherCode: 63, precipProbability: 85, precipSum: 14})}),
    day(2),
    day(3, {date: '2027-01-05', status: 'beyond_range', forecast: null, availableFrom: '2026-12-21'}),
    day(4, {date: '2026-12-10', status: 'past', forecast: null}),
  ],
  ...extra,
});
const dayWeather = (extra: Partial<DayWeather> = {}): DayWeather => {
  const {days, warningDays, ...base} = weather();
  void days;
  void warningDays;
  return {
    ...base,
    day: day(1, {warning: {level: 'caution', reasons: ['rain']}}),
    places: [
      {challengeId: 'c1', name: 'Hồ Xuân Hương', latitude: 11.94, longitude: 108.44, status: 'forecast', forecast: forecast('2026-12-17'), warning: null, availableFrom: null},
      {challengeId: 'c2', name: 'Chưa có vị trí', latitude: null, longitude: null, status: 'no_location', forecast: null, warning: null, availableFrom: null},
    ],
    ...extra,
  };
};
const aiActivity = (name: string) => ({name_location: name, challenge_summary: 'Mô tả', level_of_difficult: 20});
const suggestion: WeatherSuggestion = {
  proposal: {id: 'p1', dayId: 'd1', day: {title: 'Ngày trong nhà', activities: [aiActivity('Bảo tàng'), aiActivity('Hồ Xuân Hương')], transportCost: 1000, foodCost: 2000, otherCost: 0, reason: 'Ngày 1 có mưa 85% nên chuyển vào trong nhà'}},
  current: {id: 'd1', day: 1, title: 'Ngày cũ', activities: [aiActivity('Hồ Xuân Hương')], transportCost: 10, foodCost: 20, otherCost: 0},
  weather: {mode: 'indoor', day: day(1), provider: {name: 'Open-Meteo', url: 'https://open-meteo.com/'}},
};
const days: TripDay[] = [{_id: 'd1', title: 'Ngày 1', date: '2026-12-17', challenges: [{_id: 'c1', challengeSummary: '', nameLocation: 'Hồ Xuân Hương', points: 10}]}];

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(tripsApi.weather).mockResolvedValue(weather());
  vi.mocked(tripsApi.dayWeather).mockResolvedValue(dayWeather());
});

const render = (canEdit = true) => renderWithProviders(<WeatherWidget tripId="t1" days={days} canEdit={canEdit} />);
const row = (id: string) => screen.getByTestId(`weather-day-${id}`);
const openDay = async (id = 'd1') => userEvent.click(within(row(id)).getAllByRole('button')[0]);

describe('WeatherWidget', () => {
  it('shows a loading state, then the destination and every day of the trip', async () => {
    vi.mocked(tripsApi.weather).mockReturnValue(pending());
    const {container} = render();
    expect(screen.getByRole('status')).toHaveTextContent(t('trips.weather.loading'));
    expect(container.querySelectorAll('.animate-pulse').length).toBeGreaterThan(0);
  });

  it('shows the temperature, the condition and the chance of rain of each day', async () => {
    render();

    expect(await screen.findByRole('heading', {name: t('trips.weather.title')})).toBeInTheDocument();
    expect(tripsApi.weather).toHaveBeenCalledWith('t1');
    expect(screen.getByText('Lâm Đồng')).toBeInTheDocument();
    const first = row('d1');
    expect(first).toHaveTextContent(t('trips.weather.day', {day: 1}));
    expect(first).toHaveTextContent('17/12/2026');
    expect(first).toHaveTextContent(t('trips.weather.condition.rain'));
    expect(first).toHaveTextContent('17° / 26°');
    expect(first).toHaveTextContent(t('trips.weather.rain', {percent: 85}));
    expect(first).toHaveTextContent(t('trips.weather.rainAmount', {amount: 14}));
    expect(first).toHaveTextContent(t('trips.weather.wind', {speed: 12}));
    expect(row('d2')).toHaveTextContent(t('trips.weather.condition.clear'));
  });

  it('shows the real forecast range of the provider, and who it comes from', async () => {
    render();

    expect(await screen.findByText(t('trips.weather.range', {from: '16/12/2026', to: '31/12/2026'}))).toBeInTheDocument();
    expect(screen.getByText(t('trips.weather.rangeHint', {count: 16}))).toBeInTheDocument();
    const source = screen.getByRole('link', {name: t('trips.weather.source', {provider: 'Open-Meteo'})});
    expect(source).toHaveAttribute('href', 'https://open-meteo.com/');
  });

  it('says there is no forecast yet for a day beyond the range (with the date it should appear), and for a past day', async () => {
    render();
    await screen.findByTestId('weather-day-d3');

    expect(row('d3')).toHaveTextContent(t('trips.weather.status.beyond', {date: '21/12/2026'}));
    expect(row('d3')).not.toHaveTextContent('°');
    expect(row('d4')).toHaveTextContent(t('trips.weather.status.past'));
    // nothing to open for those days
    expect(within(row('d3')).getByRole('button')).toBeDisabled();
    expect(within(row('d4')).getByRole('button')).toBeDisabled();
  });

  it('warns about the days with unfavourable weather and marks them', async () => {
    render();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(t('trips.weather.warnings', {count: 1}));
    expect(row('d1')).toHaveTextContent(t('trips.weather.reason.rain'));
    expect(row('d2')).not.toHaveTextContent(t('trips.weather.reason.rain'));
  });

  it('has no warning when every day is fine, and says so when no day is in range yet', async () => {
    vi.mocked(tripsApi.weather).mockResolvedValue(weather({warningDays: 0, days: [day(1), day(3, {status: 'beyond_range', forecast: null, availableFrom: '2026-12-21'})]}));
    const {unmount} = render();
    await screen.findByTestId('weather-day-d1');
    expect(screen.queryByRole('alert')).toBeNull();
    unmount();

    vi.mocked(tripsApi.weather).mockResolvedValue(weather({warningDays: 0, days: [day(3, {status: 'beyond_range', forecast: null, availableFrom: '2026-12-21'})]}));
    render();
    expect(await screen.findByText(t('trips.weather.noneInRange'))).toBeInTheDocument();
  });

  it('does not show a chance of rain the provider did not give', async () => {
    vi.mocked(tripsApi.weather).mockResolvedValue(weather({warningDays: 0, days: [day(2, {forecast: forecast('2026-12-18', {precipProbability: null, precipSum: null, windMax: null, tempMin: null})})]}));
    render();

    await screen.findByTestId('weather-day-d2');
    expect(row('d2')).not.toHaveTextContent(t('trips.weather.rain', {percent: 0}).replace('0', ''));
    expect(row('d2')).toHaveTextContent('– / 26°');
  });

  it('is unavailable (no made-up data) when the destination cannot be located', async () => {
    vi.mocked(tripsApi.weather).mockResolvedValue(weather({available: false, reason: 'NO_LOCATION', range: null, location: null, today: null, days: []}));
    render();

    expect(await screen.findByText(t('trips.weather.noLocation'))).toBeInTheDocument();
    expect(screen.queryByTestId('weather-day-d1')).toBeNull();
  });

  it.each([
    [httpError(503, {code: 'WEATHER_RATE_LIMITED'}), 'trips.weather.errors.busy'],
    [httpError(503, {code: 'WEATHER_UNAVAILABLE'}), 'trips.weather.errors.unavailable'],
    [httpError(502, {code: 'WEATHER_PROVIDER_ERROR'}), 'trips.weather.errors.provider'],
    [networkError(), 'common.networkError'],
    [httpError(500), 'trips.weather.errors.failed'],
  ])('shows why the weather could not be loaded, and loads it again on request (%#)', async (error, key) => {
    vi.mocked(tripsApi.weather).mockRejectedValueOnce(error);
    render();

    expect(await screen.findByRole('alert')).toHaveTextContent(t(key));
    await userEvent.click(screen.getByRole('button', {name: t('trips.weather.retry')}));

    expect(await screen.findByTestId('weather-day-d1')).toBeInTheDocument();
    expect(tripsApi.weather).toHaveBeenCalledTimes(2);
  });

  it('refreshes on request', async () => {
    render();
    await screen.findByTestId('weather-day-d1');

    await userEvent.click(screen.getByRole('button', {name: t('trips.weather.refresh')}));

    expect(tripsApi.weather).toHaveBeenCalledTimes(2);
  });
});

describe('WeatherWidget: one day', () => {
  it('shows the weather of each place of the day, and a place without a position says so', async () => {
    render();
    await screen.findByTestId('weather-day-d1');

    await openDay();

    const place = await screen.findByTestId('weather-place-c1');
    expect(tripsApi.dayWeather).toHaveBeenCalledWith('t1', 'd1');
    expect(place).toHaveTextContent('Hồ Xuân Hương');
    expect(place).toHaveTextContent('17° / 26°');
    expect(screen.getByTestId('weather-place-c2')).toHaveTextContent(t('trips.weather.status.noLocation'));
    // closes again
    await openDay();
    expect(screen.queryByTestId('weather-place-c1')).toBeNull();
  });

  it('says so when the day has no places, and when the places cannot be loaded', async () => {
    vi.mocked(tripsApi.dayWeather).mockResolvedValueOnce(dayWeather({places: []}));
    render();
    await screen.findByTestId('weather-day-d1');
    await openDay();
    expect(await screen.findByText(t('trips.weather.places.empty'))).toBeInTheDocument();

    await openDay();
    vi.mocked(tripsApi.dayWeather).mockRejectedValueOnce(httpError(503, {code: 'WEATHER_RATE_LIMITED'}));
    await openDay('d2');
    expect(await within(row('d2')).findByRole('alert')).toHaveTextContent(t('trips.weather.errors.busy'));
  });

  it('shows a loading state while the places load', async () => {
    vi.mocked(tripsApi.dayWeather).mockReturnValue(pending());
    render();
    await screen.findByTestId('weather-day-d1');
    await openDay();
    expect(within(row('d1')).getByRole('status')).toHaveTextContent(t('trips.weather.loading'));
  });
});

describe('WeatherWidget: AI suggestion', () => {
  const ask = async () => {
    render();
    await screen.findByTestId('weather-day-d1');
    await openDay();
    await userEvent.click(await screen.findByRole('button', {name: t('trips.weather.ai.suggestIndoor')}));
  };

  it('offers indoor activities on a bad day and outdoor ones on a good day', async () => {
    render();
    await screen.findByTestId('weather-day-d1');
    await openDay();
    expect(await screen.findByRole('button', {name: t('trips.weather.ai.suggestIndoor')})).toBeInTheDocument();
    expect(screen.getByText(t('trips.weather.ai.hint'))).toBeInTheDocument();

    await openDay();
    vi.mocked(tripsApi.dayWeather).mockResolvedValue(dayWeather({day: day(2)}));
    await openDay('d2');
    expect(await screen.findByRole('button', {name: t('trips.weather.ai.suggestOutdoor')})).toBeInTheDocument();
  });

  it('shows the proposal with the reason and the day as it is now, and saves nothing until Accept', async () => {
    vi.mocked(tripsApi.proposeWeatherSuggestion).mockResolvedValue(suggestion);
    await ask();

    expect(await screen.findByTestId('weather-ai-reason')).toHaveTextContent('Ngày 1 có mưa 85% nên chuyển vào trong nhà');
    expect(tripsApi.proposeWeatherSuggestion).toHaveBeenCalledWith('t1', 'd1');
    expect(screen.getByText('Ngày cũ')).toBeInTheDocument();
    expect(screen.getByText('Ngày trong nhà')).toBeInTheDocument();
    expect(screen.getByText('Bảo tàng')).toBeInTheDocument();
    // the place that is already in the day is not marked new
    expect(screen.getAllByText(t('trips.dayRegen.newPlace'))).toHaveLength(1);
    expect(tripsApi.applyDayRegeneration).not.toHaveBeenCalled();
  });

  it('gives the forecast as the reason when the AI gave none', async () => {
    vi.mocked(tripsApi.proposeWeatherSuggestion).mockResolvedValue({...suggestion, proposal: {...suggestion.proposal, day: {...suggestion.proposal.day, reason: undefined}}});
    await ask();

    expect(await screen.findByTestId('weather-ai-reason')).toHaveTextContent(t('trips.weather.ai.fallbackReason', {reasons: t('trips.weather.reason.rain')}));
  });

  it('Accept saves the stored proposal through the day regeneration and reloads the trip', async () => {
    vi.mocked(tripsApi.proposeWeatherSuggestion).mockResolvedValue(suggestion);
    vi.mocked(tripsApi.applyDayRegeneration).mockResolvedValue({});
    await ask();

    await userEvent.click(await screen.findByRole('button', {name: t('trips.dayRegen.accept')}));

    expect(tripsApi.applyDayRegeneration).toHaveBeenCalledWith('t1', 'p1');
    expect(await screen.findByText(t('trips.weather.ai.applied'))).toBeInTheDocument();
    expect(screen.queryByTestId('weather-ai-reason')).toBeNull();
  });

  it('Reject forgets the proposal on the server and changes nothing', async () => {
    vi.mocked(tripsApi.proposeWeatherSuggestion).mockResolvedValue(suggestion);
    vi.mocked(tripsApi.rejectDayRegeneration).mockResolvedValue({});
    await ask();

    await userEvent.click(await screen.findByRole('button', {name: t('trips.dayRegen.reject')}));

    expect(tripsApi.rejectDayRegeneration).toHaveBeenCalledWith('t1', 'p1');
    expect(tripsApi.applyDayRegeneration).not.toHaveBeenCalled();
    expect(screen.queryByTestId('weather-ai-reason')).toBeNull();
    expect(await screen.findByText(t('trips.dayRegen.rejected'))).toBeInTheDocument();
  });

  it('a failing Reject changes nothing either', async () => {
    vi.mocked(tripsApi.proposeWeatherSuggestion).mockResolvedValue(suggestion);
    vi.mocked(tripsApi.rejectDayRegeneration).mockRejectedValue(httpError(500));
    await ask();
    await userEvent.click(await screen.findByRole('button', {name: t('trips.dayRegen.reject')}));
    expect(screen.queryByTestId('weather-ai-reason')).toBeNull();
  });

  it.each([
    [httpError(409, {code: 'WEATHER_NOT_AVAILABLE'}), 'trips.weather.ai.noForecast'],
    [httpError(503, {code: 'WEATHER_RATE_LIMITED'}), 'trips.weather.errors.busy'],
    [httpError(502, {code: 'AI_INVALID_RESPONSE'}), 'trips.dayRegen.invalid'],
    [httpError(503, {code: 'AI_BUSY'}), 'trips.dayRegen.unavailable'],
    [networkError(), 'common.networkError'],
  ])('tells the person why there is no proposal (%#)', async (error, key) => {
    vi.mocked(tripsApi.proposeWeatherSuggestion).mockRejectedValue(error);
    await ask();

    expect(await screen.findByText(t(key))).toBeInTheDocument();
    expect(tripsApi.applyDayRegeneration).not.toHaveBeenCalled();
  });

  it.each([
    [httpError(404), 'trips.dayRegen.applyInvalid'],
    [httpError(409), 'trips.dayRegen.applyInvalid'],
    [httpError(500), 'trips.dayRegen.applyFailed'],
    [networkError(), 'common.networkError'],
  ])('keeps the proposal open and says why when Accept fails (%#)', async (error, key) => {
    vi.mocked(tripsApi.proposeWeatherSuggestion).mockResolvedValue(suggestion);
    vi.mocked(tripsApi.applyDayRegeneration).mockRejectedValue(error);
    await ask();

    await userEvent.click(await screen.findByRole('button', {name: t('trips.dayRegen.accept')}));

    expect(await screen.findByText(t(key))).toBeInTheDocument();
    expect(screen.getByTestId('weather-ai-reason')).toBeInTheDocument();
  });

  it('shows a loading state while the AI answers', async () => {
    vi.mocked(tripsApi.proposeWeatherSuggestion).mockReturnValue(pending());
    await ask();
    expect(await screen.findByText(t('trips.weather.ai.loading'))).toBeInTheDocument();
    expect(screen.getByRole('button', {name: t('trips.weather.ai.suggestIndoor')})).toBeDisabled();
  });

  it('a person who cannot edit the trip sees the weather but not the AI suggestion', async () => {
    render(false);
    await screen.findByTestId('weather-day-d1');
    await openDay();

    expect(await screen.findByTestId('weather-place-c1')).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: t('trips.weather.ai.suggestIndoor')})).toBeNull();
    expect(screen.queryByRole('button', {name: t('trips.weather.ai.suggestOutdoor')})).toBeNull();
  });
});
