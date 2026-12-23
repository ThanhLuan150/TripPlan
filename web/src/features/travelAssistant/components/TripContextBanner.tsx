import {Link} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {IoCalendarOutline, IoInformationCircleOutline, IoLocationOutline, IoMapOutline} from 'react-icons/io5';
import {routes} from '@/app/routes';
import {formatDate} from '@/lib/date';
import type {CopilotTripContext} from '../types';

// The trip the Copilot works from, always visible: its name, place, dates, the day the questions are about, and
// what the assistant does NOT know.
export default function TripContextBanner({
  context,
  date,
}: {
  context: CopilotTripContext;
  date: string | null;
}) {
  const {t} = useTranslation();
  const {trip, itinerary} = context;
  const activities = itinerary.days.reduce((sum, day) => sum + day.activities.length, 0);
  const day = date ? itinerary.days.find(item => item.date === date) : undefined;

  return (
    <section
      aria-label={t('copilot.context.title')}
      data-testid="copilot-context"
      className="space-y-1.5 border-b border-slate-200/70 bg-brand-50/50 px-4 py-2 text-xs text-slate-600 md:px-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Link
          to={routes.DetailTripScreen(trip.id)}
          className="inline-flex min-w-0 items-center gap-1.5 text-sm font-semibold text-brand-800 hover:underline">
          <IoMapOutline size={15} aria-hidden />
          <span className="truncate">{trip.name}</span>
        </Link>
        <Link
          to={routes.Destination(trip.location)}
          className="inline-flex items-center gap-1 hover:text-brand-700 hover:underline">
          <IoLocationOutline size={13} aria-hidden />
          {trip.location}
        </Link>
        {trip.startDate && trip.endDate && (
          <span className="inline-flex items-center gap-1">
            <IoCalendarOutline size={13} aria-hidden />
            {`${formatDate(trip.startDate)} - ${formatDate(trip.endDate)}`}
          </span>
        )}
        <span>{t('copilot.context.counts', {days: itinerary.days.length, activities})}</span>
      </div>
      <p>
        <span className="font-medium text-slate-700">{t('copilot.context.focus')}</span>{' '}
        {day
          ? t('copilot.context.day', {number: day.number, date: formatDate(day.date!)})
          : t('copilot.wholeTrip')}
        {itinerary.omittedDays > 0 && (
          <span className="ml-2 text-amber-700">{t('copilot.context.omitted', {count: itinerary.omittedDays})}</span>
        )}
      </p>
      <p className="flex items-start gap-1 text-slate-500">
        <IoInformationCircleOutline size={14} className="mt-px shrink-0" aria-hidden />
        {t('copilot.context.noLiveData')}
      </p>
    </section>
  );
}
