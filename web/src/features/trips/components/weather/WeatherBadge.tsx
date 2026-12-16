import {useTranslation} from 'react-i18next';
import {IoWarning} from 'react-icons/io5';
import type {WeatherDay} from '../../types';
import {conditionIcon, formatTemp} from '../../weatherUi';

// Weather indicator on the header of a day of the itinerary: the condition and the highest temperature, and a
// warning mark when the day is unfavourable. Shows nothing when the provider has no forecast for the day.
export default function WeatherBadge({day}: {day: WeatherDay | undefined}) {
  const {t} = useTranslation();
  if (!day || day.status !== 'forecast' || !day.forecast) {
    return null;
  }
  const Icon = conditionIcon(day.forecast.condition);
  const label = t(`trips.weather.condition.${day.forecast.condition}`);
  const warned = day.warning;
  return (
    <span
      data-testid={`weather-badge-${day.dayId}`}
      title={warned ? `${label}: ${warned.reasons.map(reason => t(`trips.weather.reason.${reason}`)).join(', ')}` : label}
      aria-label={t('trips.weather.badge', {condition: label, temp: formatTemp(day.forecast.tempMax)})}
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${
        warned ? (warned.level === 'severe' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700') : 'bg-sky-50 text-sky-700'
      }`}>
      <Icon size={14} aria-hidden="true" />
      {formatTemp(day.forecast.tempMax)}
      {warned && <IoWarning size={13} aria-hidden="true" />}
    </span>
  );
}
