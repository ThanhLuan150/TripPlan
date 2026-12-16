import {Text, TouchableOpacity} from 'react-native';
import i18n from '../src/i18n';
import {DayWeather, TripWeather, WeatherDay, WeatherSuggestion, tripsApi} from '../src/api';
import DayCard from '../src/components/DayCard';
import WeatherBadge from '../src/components/WeatherWidget/WeatherBadge';
import WeatherWidget from '../src/components/WeatherWidget';
import {subscribeAlert} from '../src/lib/alert';
import {allText, flush, press, renderApp} from './helpers/render';

jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  tripsApi: {
    weather: jest.fn(),
    dayWeather: jest.fn(),
    proposeWeatherSuggestion: jest.fn(),
    applyDayRegeneration: jest.fn(),
    rejectDayRegeneration: jest.fn(),
  },
}));

const t = (key: string, opts?: object) => (i18n.t as any)(key, opts) as string;
type Tree = ReturnType<typeof renderApp>;
const api = tripsApi as unknown as Record<string, jest.Mock>;
const failure = (status: number, code?: string) => ({isAxiosError: true, response: {status, data: code ? {code} : {}}});
const network = {isAxiosError: true};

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
const tripDays = [{_id: 'd1', title: 'Ngày 1', date: '2026-12-17', challenges: [{_id: 'c1', challengeSummary: '', nameLocation: 'Hồ Xuân Hương', points: 10}]}] as any;

let alerts: any[] = [];
let off: () => void;
beforeEach(() => {
  jest.clearAllMocks();
  alerts = [];
  off = subscribeAlert(a => alerts.push(a));
  api.weather.mockResolvedValue(weather());
  api.dayWeather.mockResolvedValue(dayWeather());
});
afterEach(() => off());
const alerted = (key: string) => alerts.some(a => a.title === t(key) || a.message === t(key));

const mount = async (canEdit = true) => {
  const tree = renderApp(<WeatherWidget tripId="t1" days={tripDays} canEdit={canEdit} />);
  await flush();
  return tree;
};
const byLabel = (tree: Tree, label: string) =>
  tree.root.findAll(n => n.props.accessibilityLabel === label && n.props.onPress && n.type === TouchableOpacity)[0];
const dayRow = (tree: Tree, id: string) => tree.root.findAll(n => typeof n.type === 'string' && n.props.testID === `weather-day-${id}`)[0];
const text = (node: any) => (node.type === Text ? [node.props.children].flat(9).join('') : allText({root: node} as any));
const openDay = async (tree: Tree, id = 'd1') => {
  press(dayRow(tree, id).findAll(n => n.type === TouchableOpacity && n.props.onPress)[0]);
  await flush();
};
const ask = async (tree: Tree) => {
  await openDay(tree);
  press(byLabel(tree, t('trips.weather.ai.suggestIndoor')));
  await flush();
};

describe('WeatherWidget', () => {
  it('shows a loading state first', () => {
    api.weather.mockReturnValue(new Promise(() => undefined));
    const tree = renderApp(<WeatherWidget tripId="t1" days={tripDays} canEdit />);
    expect(allText(tree)).toContain(t('trips.weather.loading'));
  });

  it('shows the temperature, the condition and the chance of rain of each day', async () => {
    const tree = await mount();

    expect(api.weather).toHaveBeenCalledWith('t1');
    expect(allText(tree)).toContain(t('trips.weather.title'));
    expect(allText(tree)).toContain('Lâm Đồng');
    const first = text(dayRow(tree, 'd1'));
    expect(first).toContain(t('trips.weather.day', {day: 1}));
    expect(first).toContain('17/12/2026');
    expect(first).toContain(t('trips.weather.condition.rain'));
    expect(first).toContain('17° / 26°');
    expect(first).toContain(t('trips.weather.rain', {percent: 85}));
    expect(first).toContain(t('trips.weather.rainAmount', {amount: 14}));
    expect(first).toContain(t('trips.weather.wind', {speed: 12}));
    expect(text(dayRow(tree, 'd2'))).toContain(t('trips.weather.condition.clear'));
  });

  it('shows the real forecast range of the provider, and who it comes from', async () => {
    const tree = await mount();
    const all = allText(tree);

    expect(all).toContain(t('trips.weather.range', {from: '16/12/2026', to: '31/12/2026'}));
    expect(all).toContain(t('trips.weather.rangeHint', {count: 16}));
    expect(all).toContain(t('trips.weather.source', {provider: 'Open-Meteo'}));
  });

  it('says there is no forecast yet for a day beyond the range (with the date it should appear), and for a past day', async () => {
    const tree = await mount();

    expect(text(dayRow(tree, 'd3'))).toContain(t('trips.weather.status.beyond', {date: '21/12/2026'}));
    expect(text(dayRow(tree, 'd3'))).not.toContain('°');
    expect(text(dayRow(tree, 'd4'))).toContain(t('trips.weather.status.past'));
    // nothing to open for those days
    expect(dayRow(tree, 'd3').findAll(n => n.type === TouchableOpacity && n.props.onPress)[0].props.disabled).toBe(true);
    expect(dayRow(tree, 'd4').findAll(n => n.type === TouchableOpacity && n.props.onPress)[0].props.disabled).toBe(true);
  });

  it('warns about the days with unfavourable weather and marks them', async () => {
    const tree = await mount();

    expect(allText(tree)).toContain(t('trips.weather.warnings', {count: 1}));
    expect(text(dayRow(tree, 'd1'))).toContain(t('trips.weather.reason.rain'));
    expect(text(dayRow(tree, 'd2'))).not.toContain(t('trips.weather.reason.rain'));
  });

  it('has no warning when every day is fine, and says so when no day is in range yet', async () => {
    api.weather.mockResolvedValue(weather({warningDays: 0, days: [day(1), day(3, {status: 'beyond_range', forecast: null, availableFrom: '2026-12-21'})]}));
    const fine = await mount();
    expect(allText(fine)).not.toContain(t('trips.weather.warningsHint'));

    api.weather.mockResolvedValue(weather({warningDays: 0, days: [day(3, {status: 'beyond_range', forecast: null, availableFrom: '2026-12-21'})]}));
    expect(allText(await mount())).toContain(t('trips.weather.noneInRange'));
  });

  it('does not show a chance of rain the provider did not give', async () => {
    api.weather.mockResolvedValue(weather({warningDays: 0, days: [day(2, {forecast: forecast('2026-12-18', {precipProbability: null, precipSum: null, windMax: null, tempMin: null})})]}));
    const tree = await mount();

    const row = text(dayRow(tree, 'd2'));
    expect(row).not.toContain(t('trips.weather.rain', {percent: 0}).replace('0', ''));
    expect(row).toContain('– / 26°');
  });

  it('is unavailable (no made-up data) when the destination cannot be located', async () => {
    api.weather.mockResolvedValue(weather({available: false, reason: 'NO_LOCATION', range: null, location: null, today: null, days: []}));
    const tree = await mount();

    expect(allText(tree)).toContain(t('trips.weather.noLocation'));
    expect(dayRow(tree, 'd1')).toBeUndefined();
  });

  it.each([
    [failure(503, 'WEATHER_RATE_LIMITED'), 'trips.weather.errors.busy'],
    [failure(503, 'WEATHER_UNAVAILABLE'), 'trips.weather.errors.unavailable'],
    [failure(502, 'WEATHER_PROVIDER_ERROR'), 'trips.weather.errors.provider'],
    [network, 'common.networkError'],
    [failure(500), 'trips.weather.errors.failed'],
  ])('shows why the weather could not be loaded, and loads it again on request (%#)', async (error, key) => {
    api.weather.mockRejectedValueOnce(error);
    const tree = await mount();

    expect(allText(tree)).toContain(t(key));
    press(byLabel(tree, t('trips.weather.retry')));
    await flush();

    expect(dayRow(tree, 'd1')).toBeDefined();
    expect(api.weather).toHaveBeenCalledTimes(2);
  });

  it('refreshes on request', async () => {
    const tree = await mount();
    press(byLabel(tree, t('trips.weather.refresh')));
    await flush();
    expect(api.weather).toHaveBeenCalledTimes(2);
  });
});

describe('WeatherWidget: one day', () => {
  it('shows the weather of each place of the day, and a place without a position says so', async () => {
    const tree = await mount();

    await openDay(tree);

    expect(api.dayWeather).toHaveBeenCalledWith('t1', 'd1');
    const place = tree.root.findAll(n => typeof n.type === 'string' && n.props.testID === 'weather-place-c1')[0];
    expect(text(place)).toContain('Hồ Xuân Hương');
    expect(text(place)).toContain('17° / 26°');
    expect(text(tree.root.findAll(n => typeof n.type === 'string' && n.props.testID === 'weather-place-c2')[0])).toContain(t('trips.weather.status.noLocation'));
    // closes again
    await openDay(tree);
    expect(tree.root.findAll(n => typeof n.type === 'string' && n.props.testID === 'weather-place-c1')).toHaveLength(0);
  });

  it('says so when the day has no places, and when the places cannot be loaded', async () => {
    api.dayWeather.mockResolvedValueOnce(dayWeather({places: []}));
    const tree = await mount();
    await openDay(tree);
    expect(allText(tree)).toContain(t('trips.weather.places.empty'));

    await openDay(tree);
    api.dayWeather.mockRejectedValueOnce(failure(503, 'WEATHER_RATE_LIMITED'));
    await openDay(tree, 'd2');
    expect(allText(tree)).toContain(t('trips.weather.errors.busy'));
  });

  it('shows a loading state while the places load', async () => {
    api.dayWeather.mockReturnValue(new Promise(() => undefined));
    const tree = await mount();
    await openDay(tree);
    expect(text(dayRow(tree, 'd1'))).toContain(t('trips.weather.loading'));
  });
});

describe('WeatherWidget: AI suggestion', () => {
  it('offers indoor activities on a bad day and outdoor ones on a good day', async () => {
    const tree = await mount();
    await openDay(tree);
    expect(byLabel(tree, t('trips.weather.ai.suggestIndoor'))).toBeDefined();
    expect(allText(tree)).toContain(t('trips.weather.ai.hint'));

    await openDay(tree);
    api.dayWeather.mockResolvedValue(dayWeather({day: day(2)}));
    await openDay(tree, 'd2');
    expect(byLabel(tree, t('trips.weather.ai.suggestOutdoor'))).toBeDefined();
  });

  it('shows the proposal with the reason and the day as it is now, and saves nothing until Accept', async () => {
    api.proposeWeatherSuggestion.mockResolvedValue(suggestion);
    const tree = await mount();
    await ask(tree);

    expect(api.proposeWeatherSuggestion).toHaveBeenCalledWith('t1', 'd1');
    expect(allText(tree)).toContain('Ngày 1 có mưa 85% nên chuyển vào trong nhà');
    const all = allText(tree);
    expect(all).toContain('Ngày cũ');
    expect(all).toContain('Ngày trong nhà');
    expect(all).toContain(`Bảo tàng (${t('trips.dayRegenNew')})`);
    // the place that is already in the day is not marked new
    expect(all).not.toContain(`Hồ Xuân Hương (${t('trips.dayRegenNew')})`);
    expect(api.applyDayRegeneration).not.toHaveBeenCalled();
  });

  it('gives the forecast as the reason when the AI gave none', async () => {
    api.proposeWeatherSuggestion.mockResolvedValue({...suggestion, proposal: {...suggestion.proposal, day: {...suggestion.proposal.day, reason: undefined}}});
    const tree = await mount();
    await ask(tree);

    expect(allText(tree)).toContain(
      t('trips.weather.ai.fallbackReason', {reasons: t('trips.weather.reason.rain')}),
    );
  });

  it('Accept saves the stored proposal through the day regeneration', async () => {
    api.proposeWeatherSuggestion.mockResolvedValue(suggestion);
    api.applyDayRegeneration.mockResolvedValue({});
    const tree = await mount();
    await ask(tree);

    press(byLabel(tree, t('trips.dayRegenAccept')));
    await flush();

    expect(api.applyDayRegeneration).toHaveBeenCalledWith('t1', 'p1');
    expect(alerts.some(a => a.title === t('trips.weather.ai.applied'))).toBe(true);
    expect(tree.root.findAll(n => typeof n.type === 'string' && n.props.testID === 'weather-ai-reason')).toHaveLength(0);
  });

  it('Reject forgets the proposal on the server and changes nothing', async () => {
    api.proposeWeatherSuggestion.mockResolvedValue(suggestion);
    api.rejectDayRegeneration.mockRejectedValue(failure(500));
    const tree = await mount();
    await ask(tree);

    press(byLabel(tree, t('trips.dayRegenReject')));
    await flush();

    expect(api.rejectDayRegeneration).toHaveBeenCalledWith('t1', 'p1');
    expect(api.applyDayRegeneration).not.toHaveBeenCalled();
    expect(tree.root.findAll(n => typeof n.type === 'string' && n.props.testID === 'weather-ai-reason')).toHaveLength(0);
    expect(alerted('trips.dayRegenRejected')).toBe(true);
  });

  it.each([
    [failure(409, 'WEATHER_NOT_AVAILABLE'), 'trips.weather.ai.noForecast'],
    [failure(503, 'WEATHER_RATE_LIMITED'), 'trips.weather.errors.busy'],
    [failure(502, 'AI_INVALID_RESPONSE'), 'trips.dayRegenInvalid'],
    [failure(503, 'AI_BUSY'), 'trips.dayRegenUnavailable'],
    [network, 'common.networkError'],
  ])('tells the person why there is no proposal (%#)', async (error, key) => {
    api.proposeWeatherSuggestion.mockRejectedValue(error);
    const tree = await mount();
    await ask(tree);

    expect(alerted(key)).toBe(true);
    expect(api.applyDayRegeneration).not.toHaveBeenCalled();
  });

  it.each([
    [failure(404), 'trips.dayRegenApplyInvalid'],
    [failure(409), 'trips.dayRegenApplyInvalid'],
    [failure(500), 'trips.dayRegenApplyFailed'],
    [network, 'common.networkError'],
  ])('keeps the proposal open and says why when Accept fails (%#)', async (error, key) => {
    api.proposeWeatherSuggestion.mockResolvedValue(suggestion);
    api.applyDayRegeneration.mockRejectedValue(error);
    const tree = await mount();
    await ask(tree);

    press(byLabel(tree, t('trips.dayRegenAccept')));
    await flush();

    expect(alerted(key)).toBe(true);
    expect(tree.root.findAll(n => typeof n.type === 'string' && n.props.testID === 'weather-ai-reason')).toHaveLength(1);
  });

  it('shows a loading state while the AI answers', async () => {
    api.proposeWeatherSuggestion.mockReturnValue(new Promise(() => undefined));
    const tree = await mount();
    await ask(tree);
    expect(allText(tree)).toContain(t('trips.weather.ai.loading'));
    expect(byLabel(tree, t('trips.weather.ai.suggestIndoor')).props.disabled).toBe(true);
  });

  it('a person who cannot edit the trip sees the weather but not the AI suggestion', async () => {
    const tree = await mount(false);
    await openDay(tree);

    expect(tree.root.findAll(n => typeof n.type === 'string' && n.props.testID === 'weather-place-c1').length).toBeGreaterThan(0);
    expect(byLabel(tree, t('trips.weather.ai.suggestIndoor'))).toBeUndefined();
    expect(byLabel(tree, t('trips.weather.ai.suggestOutdoor'))).toBeUndefined();
  });
});

describe('weather indicator of a day', () => {
  const shown = (extra: Partial<WeatherDay> = {}) => renderApp(<WeatherBadge day={day(1, extra)} />);

  it('shows the condition and the highest temperature of a day with a forecast', () => {
    const tree = shown();
    const badge = tree.root.findAll(n => typeof n.type === 'string' && n.props.testID === 'weather-badge-d1')[0];
    expect(text(badge)).toContain('26°');
    expect(badge.props.accessibilityLabel).toBe(t('trips.weather.badge', {condition: t('trips.weather.condition.clear'), temp: '26°'}));
  });

  it('marks an unfavourable day', () => {
    const tree = shown({warning: {level: 'caution', reasons: ['rain']}});
    expect(tree.root.findAll(n => typeof n.type === 'string' && n.props.testID === 'weather-badge-d1')).toHaveLength(1);
    const severe = shown({warning: {level: 'severe', reasons: ['storm']}});
    expect(severe.root.findAll(n => typeof n.type === 'string' && n.props.testID === 'weather-badge-d1')).toHaveLength(1);
  });

  it.each(['past', 'beyond_range', 'no_date', 'unavailable'] as const)('shows nothing for a day with status %s, and nothing without a day', status => {
    expect(shown({status, forecast: null}).root.findAll(n => typeof n.type === 'string' && n.props.testID === 'weather-badge-d1')).toHaveLength(0);
    expect(renderApp(<WeatherBadge />).root.findAll(n => typeof n.type === 'string' && n.props.testID === 'weather-badge-d1')).toHaveLength(0);
    expect(shown({forecast: null}).root.findAll(n => typeof n.type === 'string' && n.props.testID === 'weather-badge-d1')).toHaveLength(0);
  });

  it('is shown on the day card of the itinerary', () => {
    const tree = renderApp(
      <DayCard day={tripDays[0]} weather={day(1, {warning: {level: 'caution', reasons: ['rain']}})} open={false} onToggle={jest.fn()}>
        {null}
      </DayCard>,
    );
    expect(tree.root.findAll(n => typeof n.type === 'string' && n.props.testID === 'weather-badge-d1')).toHaveLength(1);
    const without = renderApp(<DayCard day={tripDays[0]} open={false} onToggle={jest.fn()}>{null}</DayCard>);
    expect(without.root.findAll(n => typeof n.type === 'string' && n.props.testID === 'weather-badge-d1')).toHaveLength(0);
  });
});
