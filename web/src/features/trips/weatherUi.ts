import type {IconType} from 'react-icons';
import {
  IoCloudOutline,
  IoCloudyNightOutline,
  IoHelpCircleOutline,
  IoPartlySunnyOutline,
  IoRainyOutline,
  IoSnowOutline,
  IoSunnyOutline,
  IoThunderstormOutline,
} from 'react-icons/io5';
import {apiBody, apiStatus, connectionErrorKey, isAiError} from '@/lib/apiClient';
import type {WeatherCondition, WeatherEntry, WeatherForecast} from './types';

// TRIP-005: small helpers shared by the weather widget and the day indicator.

const ICONS: Record<WeatherCondition, IconType> = {
  clear: IoSunnyOutline,
  mostly_clear: IoSunnyOutline,
  partly_cloudy: IoPartlySunnyOutline,
  overcast: IoCloudyNightOutline,
  fog: IoCloudOutline,
  drizzle: IoRainyOutline,
  showers: IoRainyOutline,
  rain: IoRainyOutline,
  heavy_rain: IoRainyOutline,
  snow: IoSnowOutline,
  thunderstorm: IoThunderstormOutline,
  unknown: IoHelpCircleOutline,
};

export const conditionIcon = (condition: WeatherCondition | undefined): IconType => ICONS[condition ?? 'unknown'] ?? IoHelpCircleOutline;

// "2026-12-17" -> "17/12/2026". The date is a calendar date at the destination: it is never shifted by a time zone.
export const formatYmd = (ymd: string | null | undefined) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd ?? '');
  return match ? `${Number(match[3])}/${Number(match[2])}/${match[1]}` : '';
};

export const formatTemp = (value: number | null | undefined) => (typeof value === 'number' ? `${Math.round(value)}°` : '–');

// "17° / 26°", or one number / a dash when the provider does not give both
export const formatTempRange = (forecast: Pick<WeatherForecast, 'tempMin' | 'tempMax'>) => `${formatTemp(forecast.tempMin)} / ${formatTemp(forecast.tempMax)}`;

export const isWarned = (entry: Pick<WeatherEntry, 'warning'> | undefined) => Boolean(entry?.warning);

// i18n key of a request that failed. The weather service reports WEATHER_* codes; a 503 without one is the database.
export const weatherErrorKey = (error: unknown): string => {
  const code = apiBody<{code?: string}>(error)?.code;
  if (code === 'WEATHER_RATE_LIMITED') {
    return 'trips.weather.errors.busy';
  }
  if (code === 'WEATHER_UNAVAILABLE') {
    return 'trips.weather.errors.unavailable';
  }
  if (code === 'WEATHER_PROVIDER_ERROR') {
    return 'trips.weather.errors.provider';
  }
  return connectionErrorKey(error) ?? 'trips.weather.errors.failed';
};

// Why no weather proposal came back (the itinerary is untouched in every case)
export const suggestErrorKey = (error: unknown): string => {
  const code = apiBody<{code?: string}>(error)?.code;
  if (code === 'WEATHER_NOT_AVAILABLE') {
    return 'trips.weather.ai.noForecast';
  }
  if (code === 'AI_EMPTY_DAY') {
    return 'trips.dayRegen.empty';
  }
  if (code === 'AI_INVALID_RESPONSE' || (apiStatus(error) === 502 && !code?.startsWith('WEATHER_'))) {
    return 'trips.dayRegen.invalid';
  }
  if (code?.startsWith('WEATHER_')) {
    return weatherErrorKey(error);
  }
  if (isAiError(error)) {
    return 'trips.dayRegen.unavailable';
  }
  return connectionErrorKey(error) ?? 'trips.weather.ai.failed';
};
