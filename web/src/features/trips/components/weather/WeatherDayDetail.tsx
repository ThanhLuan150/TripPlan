import {useQuery} from '@tanstack/react-query';
import {useTranslation} from 'react-i18next';
import {tripsApi} from '../../api/tripsApi';
import {WEATHER_STALE_MS} from '../../hooks/useTrips';
import type {TripDay, WeatherDay} from '../../types';
import {weatherErrorKey} from '../../weatherUi';
import WeatherSuggestionPanel from './WeatherSuggestionPanel';
import WeatherSummary from './WeatherSummary';

// The weather of each place of ONE day (each at its own position), and the AI suggestion for that day.
export default function WeatherDayDetail({tripId, day, tripDay, canEdit}: {tripId: string; day: WeatherDay; tripDay?: TripDay; canEdit: boolean}) {
  const {t} = useTranslation();
  const query = useQuery({
    queryKey: ['trip', tripId, 'weather', day.dayId],
    queryFn: () => tripsApi.dayWeather(tripId, day.dayId),
    staleTime: WEATHER_STALE_MS,
    retry: false,
  });

  return (
    <div className="space-y-3 border-t border-slate-100 bg-slate-50/60 p-3">
      <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{t('trips.weather.places.title')}</p>
      {query.isLoading && (
        <p role="status" className="text-sm text-slate-500">
          {t('trips.weather.loading')}
        </p>
      )}
      {query.isError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-sm text-rose-600">
          <span>{t(weatherErrorKey(query.error))}</span>
          <button type="button" className="btn btn-outline px-3 py-1 text-xs" onClick={() => query.refetch()}>
            {t('trips.weather.retry')}
          </button>
        </div>
      )}
      {query.data && query.data.places.length === 0 && <p className="text-sm text-slate-500">{t('trips.weather.places.empty')}</p>}
      {query.data && query.data.places.length > 0 && (
        <ul className="space-y-2">
          {query.data.places.map(place => (
            <li key={place.challengeId} className="rounded-lg bg-white p-2.5 shadow-sm" data-testid={`weather-place-${place.challengeId}`}>
              <p className="text-sm font-medium text-slate-900">{place.name}</p>
              <WeatherSummary entry={place} />
            </li>
          ))}
        </ul>
      )}
      {canEdit && <WeatherSuggestionPanel tripId={tripId} day={day} tripDay={tripDay} />}
    </div>
  );
}
