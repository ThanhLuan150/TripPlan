import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {IoChevronDown, IoLocationOutline, IoRefreshOutline, IoPartlySunnyOutline, IoWarning} from 'react-icons/io5';
import {useTripWeather} from '../hooks/useTrips';
import type {TripDay} from '../types';
import {formatYmd, weatherErrorKey} from '../weatherUi';
import WeatherDayDetail from './weather/WeatherDayDetail';
import WeatherSummary from './weather/WeatherSummary';

// TRIP-005: the weather of the destination for each day of the trip, with the dates the weather provider really
// forecasts (a trip further away than that shows "no forecast yet" instead of made-up weather), a warning for the
// days with unfavourable weather, the weather at each place of a day, and the AI suggestion for a day.
export default function WeatherWidget({tripId, days, canEdit}: {tripId: string; days: TripDay[]; canEdit: boolean}) {
  const {t} = useTranslation();
  const {data, isLoading, isError, error, refetch, isFetching} = useTripWeather(tripId);
  const [openDay, setOpenDay] = useState<string | null>(null);

  const header = (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 id="weather-title" className="flex items-center gap-2 font-semibold text-slate-900">
          <IoPartlySunnyOutline size={18} />
          {t('trips.weather.title')}
        </h2>
        {data?.location?.name && (
          <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
            <IoLocationOutline size={13} className="shrink-0" />
            <span className="truncate">{data.location.name}</span>
          </p>
        )}
      </div>
      <button
        type="button"
        aria-label={t('trips.weather.refresh')}
        title={t('trips.weather.refresh')}
        disabled={isFetching}
        onClick={() => refetch()}
        className="grid size-8 shrink-0 place-items-center rounded-full text-slate-500 transition hover:bg-slate-100 disabled:opacity-50">
        <IoRefreshOutline size={16} className={isFetching ? 'animate-spin' : ''} />
      </button>
    </div>
  );

  if (isLoading) {
    return (
      <section className="card space-y-3 p-4" aria-labelledby="weather-title" aria-busy="true">
        {header}
        <p role="status" className="sr-only">
          {t('trips.weather.loading')}
        </p>
        {[0, 1, 2].map(i => (
          <div key={i} className="h-10 animate-pulse rounded-xl bg-slate-100" />
        ))}
      </section>
    );
  }

  if (isError || !data) {
    return (
      <section className="card space-y-3 p-4" aria-labelledby="weather-title">
        {header}
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
          <span>{t(weatherErrorKey(error))}</span>
          <button type="button" className="btn btn-outline px-3 py-1 text-xs" onClick={() => refetch()}>
            {t('trips.weather.retry')}
          </button>
        </div>
      </section>
    );
  }

  if (!data.available || !data.range) {
    return (
      <section className="card space-y-2 p-4" aria-labelledby="weather-title">
        {header}
        <p className="text-sm text-slate-600" role="status">
          {t('trips.weather.noLocation')}
        </p>
      </section>
    );
  }

  const withForecast = data.days.filter(day => day.status === 'forecast').length;

  return (
    <section className="card space-y-3 p-4" aria-labelledby="weather-title">
      {header}

      {/* the real forecast range: the provider does not know the weather further ahead */}
      <div className="rounded-xl bg-sky-50 p-3 text-xs text-sky-900">
        <p className="font-semibold">{t('trips.weather.range', {from: formatYmd(data.range.from), to: formatYmd(data.range.to)})}</p>
        <p className="mt-0.5">{t('trips.weather.rangeHint', {count: data.maxDays})}</p>
      </div>

      {data.warningDays > 0 && (
        <div role="alert" className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          <IoWarning size={18} className="mt-0.5 shrink-0 text-amber-600" aria-hidden="true" />
          <div>
            <p className="font-semibold">{t('trips.weather.warnings', {count: data.warningDays})}</p>
            <p className="text-xs">{t('trips.weather.warningsHint')}</p>
          </div>
        </div>
      )}
      {withForecast === 0 && data.days.length > 0 && <p className="text-sm text-slate-600">{t('trips.weather.noneInRange')}</p>}

      <ul className="space-y-2">
        {data.days.map(day => {
          const open = openDay === day.dayId;
          const canOpen = day.status === 'forecast';
          const tripDay = days.find(d => d._id === day.dayId);
          return (
            <li key={day.dayId} className={`overflow-hidden rounded-xl border ${day.warning ? 'border-amber-200' : 'border-slate-100'}`} data-testid={`weather-day-${day.dayId}`}>
              <button
                type="button"
                disabled={!canOpen}
                aria-expanded={canOpen ? open : undefined}
                onClick={() => setOpenDay(open ? null : day.dayId)}
                className="flex w-full items-center gap-3 p-3 text-left transition enabled:hover:bg-slate-50">
                <span className="w-24 shrink-0">
                  <span className="block text-sm font-semibold text-slate-900">{t('trips.weather.day', {day: day.day})}</span>
                  <span className="block text-xs text-slate-500">{formatYmd(day.date)}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <WeatherSummary entry={day} />
                </span>
                {canOpen && <IoChevronDown size={18} className={`shrink-0 text-slate-400 transition ${open ? 'rotate-180' : ''}`} />}
              </button>
              {open && canOpen && <WeatherDayDetail tripId={tripId} day={day} tripDay={tripDay} canEdit={canEdit} />}
            </li>
          );
        })}
      </ul>

      <p className="text-[11px] text-slate-400">
        <a href={data.provider.url} target="_blank" rel="noreferrer" className="underline">
          {t('trips.weather.source', {provider: data.provider.name})}
        </a>
        {data.fetchedAt && ` · ${t('trips.weather.updated', {time: new Date(data.fetchedAt).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})})}`}
      </p>
    </section>
  );
}
