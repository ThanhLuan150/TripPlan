import {useTranslation} from 'react-i18next';
import {IoWarning} from 'react-icons/io5';
import type {WeatherEntry} from '../../types';
import {conditionIcon, formatTempRange, formatYmd} from '../../weatherUi';

// What the forecast says about one date (a day of the trip or one place), or why there is none.
export default function WeatherSummary({entry}: {entry: WeatherEntry}) {
  const {t} = useTranslation();
  const {forecast, warning} = entry;
  if (entry.status !== 'forecast' || !forecast) {
    const key =
      entry.status === 'beyond_range'
        ? 'trips.weather.status.beyond'
        : entry.status === 'past'
          ? 'trips.weather.status.past'
          : entry.status === 'no_date'
            ? 'trips.weather.status.noDate'
            : entry.status === 'no_location'
              ? 'trips.weather.status.noLocation'
              : 'trips.weather.status.unavailable';
    return <span className="text-xs text-slate-500">{t(key, {date: formatYmd(entry.availableFrom)})}</span>;
  }
  const Icon = conditionIcon(forecast.condition);
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-700">
      <span className="flex items-center gap-1.5 font-medium text-slate-900">
        <Icon size={18} aria-hidden="true" className="text-sky-600" />
        {t(`trips.weather.condition.${forecast.condition}`)}
      </span>
      <span>{formatTempRange(forecast)}</span>
      {/* the chance of rain only when the provider gives it */}
      {forecast.precipProbability !== null && <span>{t('trips.weather.rain', {percent: Math.round(forecast.precipProbability)})}</span>}
      {forecast.precipSum !== null && forecast.precipSum > 0 && <span>{t('trips.weather.rainAmount', {amount: forecast.precipSum})}</span>}
      {forecast.windMax !== null && <span>{t('trips.weather.wind', {speed: Math.round(forecast.windMax)})}</span>}
      {warning && (
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${
            warning.level === 'severe' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'
          }`}>
          <IoWarning size={13} aria-hidden="true" />
          {warning.reasons.map(reason => t(`trips.weather.reason.${reason}`)).join(', ')}
        </span>
      )}
    </span>
  );
}
