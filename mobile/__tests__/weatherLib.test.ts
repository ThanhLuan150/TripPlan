import {conditionIcon, formatTemp, formatTempRange, formatYmd, statusKey, suggestErrorKey, weatherErrorKey} from '../src/lib/weather';

const failure = (status: number, code?: string) => ({isAxiosError: true, response: {status, data: code ? {code} : {}}});
const network = {isAxiosError: true};

describe('weather helpers (TRIP-005)', () => {
  it('writes a calendar date as d/m/yyyy without shifting it by a time zone', () => {
    expect(formatYmd('2026-12-17')).toBe('17/12/2026');
    expect(formatYmd('2026-01-05')).toBe('5/1/2026');
    expect(formatYmd('2026-12-17T23:30:00Z')).toBe('17/12/2026');
    expect(formatYmd(null)).toBe('');
    expect(formatYmd(undefined)).toBe('');
    expect(formatYmd('soon')).toBe('');
  });

  it('rounds temperatures and shows a dash when the provider has none', () => {
    expect(formatTemp(26.4)).toBe('26°');
    expect(formatTemp(-3.6)).toBe('-4°');
    expect(formatTemp(null)).toBe('–');
    expect(formatTemp(undefined)).toBe('–');
    expect(formatTempRange({tempMin: 17.2, tempMax: 26.6})).toBe('17° / 27°');
    expect(formatTempRange({tempMin: null, tempMax: 26})).toBe('– / 26°');
  });

  it('picks an icon for each condition, with a fallback', () => {
    expect(conditionIcon('clear')).toBe('sunny-outline');
    expect(conditionIcon('heavy_rain')).toBe('rainy-outline');
    expect(conditionIcon('thunderstorm')).toBe('thunderstorm-outline');
    expect(conditionIcon('unknown')).toBe('help-circle-outline');
    expect(conditionIcon(undefined)).toBe('help-circle-outline');
    expect(conditionIcon('nonsense' as any)).toBe('help-circle-outline');
  });

  it('says why an entry has no forecast', () => {
    expect(statusKey({status: 'beyond_range'})).toBe('trips.weather.status.beyond');
    expect(statusKey({status: 'past'})).toBe('trips.weather.status.past');
    expect(statusKey({status: 'no_date'})).toBe('trips.weather.status.noDate');
    expect(statusKey({status: 'no_location'})).toBe('trips.weather.status.noLocation');
    expect(statusKey({status: 'unavailable'})).toBe('trips.weather.status.unavailable');
  });

  it('turns a weather failure into the right message', () => {
    expect(weatherErrorKey(failure(503, 'WEATHER_RATE_LIMITED'))).toBe('trips.weather.errors.busy');
    expect(weatherErrorKey(failure(503, 'WEATHER_UNAVAILABLE'))).toBe('trips.weather.errors.unavailable');
    expect(weatherErrorKey(failure(502, 'WEATHER_PROVIDER_ERROR'))).toBe('trips.weather.errors.provider');
    expect(weatherErrorKey(network)).toBe('common.networkError');
    expect(weatherErrorKey(failure(500))).toBe('trips.weather.errors.failed');
  });

  it('explains why no weather proposal came back', () => {
    expect(suggestErrorKey(failure(409, 'WEATHER_NOT_AVAILABLE'))).toBe('trips.weather.ai.noForecast');
    expect(suggestErrorKey(failure(502, 'AI_EMPTY_DAY'))).toBe('trips.dayRegenEmpty');
    expect(suggestErrorKey(failure(502, 'AI_INVALID_RESPONSE'))).toBe('trips.dayRegenInvalid');
    expect(suggestErrorKey(failure(502))).toBe('trips.dayRegenInvalid');
    expect(suggestErrorKey(failure(503, 'AI_BUSY'))).toBe('trips.dayRegenUnavailable');
    // the weather provider failing is not an AI failure
    expect(suggestErrorKey(failure(503, 'WEATHER_UNAVAILABLE'))).toBe('trips.weather.errors.unavailable');
    expect(suggestErrorKey(failure(502, 'WEATHER_PROVIDER_ERROR'))).toBe('trips.weather.errors.provider');
    expect(suggestErrorKey(network)).toBe('common.networkError');
    expect(suggestErrorKey(failure(500))).toBe('trips.weather.ai.failed');
  });
});
