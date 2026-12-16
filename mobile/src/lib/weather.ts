import {WeatherCondition, WeatherEntry} from '../api';

// TRIP-005: small helpers of the weather block and the day indicator.

const ICONS: Record<WeatherCondition, string> = {
  clear: 'sunny-outline',
  mostly_clear: 'sunny-outline',
  partly_cloudy: 'partly-sunny-outline',
  overcast: 'cloud-outline',
  fog: 'cloud-outline',
  drizzle: 'rainy-outline',
  showers: 'rainy-outline',
  rain: 'rainy-outline',
  heavy_rain: 'rainy-outline',
  snow: 'snow-outline',
  thunderstorm: 'thunderstorm-outline',
  unknown: 'help-circle-outline',
};

// Ionicons name of a condition
export const conditionIcon = (condition?: WeatherCondition) => ICONS[condition ?? 'unknown'] ?? 'help-circle-outline';

// "2026-12-17" -> "17/12/2026". The date is a calendar date at the destination: it is never shifted by a time zone.
export const formatYmd = (ymd?: string | null) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd ?? '');
  return match ? `${Number(match[3])}/${Number(match[2])}/${match[1]}` : '';
};

export const formatTemp = (value?: number | null) => (typeof value === 'number' ? `${Math.round(value)}°` : '–');

// "17° / 26°", or a dash when the provider does not give one of them
export const formatTempRange = (forecast: {tempMin: number | null; tempMax: number | null}) =>
  `${formatTemp(forecast.tempMin)} / ${formatTemp(forecast.tempMax)}`;

// i18n key of what an entry without a forecast says
export const statusKey = (entry: Pick<WeatherEntry, 'status'>) =>
  ({
    beyond_range: 'trips.weather.status.beyond',
    past: 'trips.weather.status.past',
    no_date: 'trips.weather.status.noDate',
    no_location: 'trips.weather.status.noLocation',
  } as Record<string, string>)[entry.status] ?? 'trips.weather.status.unavailable';

const code = (e: unknown) => (e as {response?: {data?: {code?: string}}})?.response?.data?.code;
const status = (e: unknown) => (e as {response?: {status?: number}})?.response?.status;
const isNetwork = (e: unknown) => !!(e as {isAxiosError?: boolean})?.isAxiosError && !status(e);

// i18n key of a weather request that failed. The weather service reports WEATHER_* codes; a 503 without one is the database.
export const weatherErrorKey = (e: unknown): string => {
  switch (code(e)) {
    case 'WEATHER_RATE_LIMITED':
      return 'trips.weather.errors.busy';
    case 'WEATHER_UNAVAILABLE':
      return 'trips.weather.errors.unavailable';
    case 'WEATHER_PROVIDER_ERROR':
      return 'trips.weather.errors.provider';
    default:
      return isNetwork(e) ? 'common.networkError' : 'trips.weather.errors.failed';
  }
};

// Why no weather proposal came back (the itinerary is untouched in every case)
export const suggestErrorKey = (e: unknown): string => {
  const c = code(e);
  if (c === 'WEATHER_NOT_AVAILABLE') {return 'trips.weather.ai.noForecast';}
  if (c === 'AI_EMPTY_DAY') {return 'trips.dayRegenEmpty';}
  if (c?.startsWith('WEATHER_')) {return weatherErrorKey(e);}
  if (c === 'AI_INVALID_RESPONSE' || status(e) === 502) {return 'trips.dayRegenInvalid';}
  if (c?.startsWith('AI_')) {return 'trips.dayRegenUnavailable';}
  return isNetwork(e) ? 'common.networkError' : 'trips.weather.ai.failed';
};
