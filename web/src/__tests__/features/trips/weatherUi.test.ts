import {IoHelpCircleOutline, IoRainyOutline, IoSunnyOutline} from 'react-icons/io5';
import {describe, expect, it} from 'vitest';
import {conditionIcon, formatTemp, formatTempRange, formatYmd, isWarned, suggestErrorKey, weatherErrorKey} from '@/features/trips/weatherUi';
import {httpError, networkError} from '../../utils/render';

describe('weatherUi', () => {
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
    expect(conditionIcon('clear')).toBe(IoSunnyOutline);
    expect(conditionIcon('heavy_rain')).toBe(IoRainyOutline);
    expect(conditionIcon('unknown')).toBe(IoHelpCircleOutline);
    expect(conditionIcon(undefined)).toBe(IoHelpCircleOutline);
    expect(conditionIcon('nonsense' as never)).toBe(IoHelpCircleOutline);
  });

  it('knows whether an entry carries a warning', () => {
    expect(isWarned({warning: {level: 'caution', reasons: ['rain']}})).toBe(true);
    expect(isWarned({warning: null})).toBe(false);
    expect(isWarned(undefined)).toBe(false);
  });

  it('turns a weather failure into the right message', () => {
    expect(weatherErrorKey(httpError(503, {code: 'WEATHER_RATE_LIMITED'}))).toBe('trips.weather.errors.busy');
    expect(weatherErrorKey(httpError(503, {code: 'WEATHER_UNAVAILABLE'}))).toBe('trips.weather.errors.unavailable');
    expect(weatherErrorKey(httpError(502, {code: 'WEATHER_PROVIDER_ERROR'}))).toBe('trips.weather.errors.provider');
    expect(weatherErrorKey(networkError())).toBe('common.networkError');
    expect(weatherErrorKey(httpError(503))).toBe('common.databaseError');
    expect(weatherErrorKey(httpError(500))).toBe('trips.weather.errors.failed');
  });

  it('explains why no weather proposal came back', () => {
    expect(suggestErrorKey(httpError(409, {code: 'WEATHER_NOT_AVAILABLE'}))).toBe('trips.weather.ai.noForecast');
    expect(suggestErrorKey(httpError(502, {code: 'AI_EMPTY_DAY'}))).toBe('trips.dayRegen.empty');
    expect(suggestErrorKey(httpError(502, {code: 'AI_INVALID_RESPONSE'}))).toBe('trips.dayRegen.invalid');
    expect(suggestErrorKey(httpError(502))).toBe('trips.dayRegen.invalid');
    expect(suggestErrorKey(httpError(503, {code: 'AI_BUSY'}))).toBe('trips.dayRegen.unavailable');
    // the weather provider failing is not an AI failure
    expect(suggestErrorKey(httpError(503, {code: 'WEATHER_UNAVAILABLE'}))).toBe('trips.weather.errors.unavailable');
    expect(suggestErrorKey(httpError(502, {code: 'WEATHER_PROVIDER_ERROR'}))).toBe('trips.weather.errors.provider');
    expect(suggestErrorKey(networkError())).toBe('common.networkError');
    expect(suggestErrorKey(httpError(500))).toBe('trips.weather.ai.failed');
  });
});
