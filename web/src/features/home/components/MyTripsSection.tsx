import {Link} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {IoAdd, IoLocationOutline} from 'react-icons/io5';
import {routes} from '@/app/routes';
import SectionHeader from '@/components/ui/SectionHeader';
import {formatDate} from '@/lib/date';
import {useTrips} from '@/features/trips/hooks/useTrips';
import {pickHomeTrips} from '../homeTrips';

// "Your trips" on the home page: pick up a plan, or start the first one
export default function MyTripsSection() {
  const {t} = useTranslation();
  const {data, isLoading, isError} = useTrips();
  if (isError) return null;

  const trips = pickHomeTrips(data ?? []);

  return (
    <section aria-label={t('home.myTrips')}>
      <SectionHeader title={t('home.myTrips')} to={routes.AddNewTrip} />
      {isLoading && (
        <div className="grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map(i => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-slate-200" />
          ))}
        </div>
      )}
      {!isLoading && trips.length === 0 && (
        <Link
          to={routes.TripPlanChoose}
          className="card flex items-center gap-4 p-5 transition hover:-translate-y-0.5 hover:shadow-md">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
            <IoAdd size={24} />
          </span>
          <span>
            <span className="block font-semibold text-slate-900">{t('home.myTripsEmptyTitle')}</span>
            <span className="block text-sm text-slate-500">{t('home.myTripsEmptyText')}</span>
          </span>
        </Link>
      )}
      {trips.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-3">
          {trips.map(trip => (
            <Link
              key={trip._id}
              to={routes.DetailTripScreen(trip._id)}
              className="card flex flex-col gap-1.5 p-4 transition hover:-translate-y-0.5 hover:shadow-md">
              <span className="truncate font-semibold text-slate-900">{trip.nameTrip}</span>
              <span className="flex items-center gap-1 truncate text-sm text-slate-500">
                <IoLocationOutline size={15} className="shrink-0 text-brand-600" />
                {trip.location}
              </span>
              <span className="text-xs text-slate-400">
                {formatDate(trip.startDate)} – {formatDate(trip.endDate)}
              </span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
