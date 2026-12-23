import {Link} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {IoCalendarOutline, IoLocationOutline, IoPinOutline} from 'react-icons/io5';
import {routes} from '@/app/routes';
import type {CopilotReference} from '../types';

const chip =
  'inline-flex max-w-full items-center gap-1 rounded-full border border-brand-200 bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-800 transition hover:border-brand-400 hover:bg-brand-100';

// A day or a place of the itinerary the answer relies on. It opens that day of the trip; a place also links to
// the page of its destination.
export default function ReferenceChip({tripId, reference}: {tripId: string; reference: CopilotReference}) {
  const {t} = useTranslation();
  const dayId = reference.type === 'day' ? reference.id : reference.dayId;
  const to = dayId ? `${routes.DetailTripScreen(tripId)}?day=${dayId}` : routes.DetailTripScreen(tripId);
  const label =
    reference.type === 'day'
      ? t('copilot.reference.day', {number: reference.day, title: reference.label})
      : reference.label;

  return (
    <span className="inline-flex max-w-full items-center gap-1" data-testid="copilot-reference">
      <Link
        to={to}
        title={t(reference.type === 'day' ? 'copilot.reference.openDay' : 'copilot.reference.openActivity', {
          name: reference.label,
          day: reference.day,
        })}
        className={chip}>
        {reference.type === 'day' ? (
          <IoCalendarOutline size={13} aria-hidden />
        ) : (
          <IoPinOutline size={13} aria-hidden />
        )}
        <span className="truncate">{label}</span>
        {reference.type === 'activity' && (
          <span className="shrink-0 text-brand-600">{t('copilot.reference.dayShort', {number: reference.day})}</span>
        )}
      </Link>
      {reference.type === 'activity' && reference.destination && (
        <Link
          to={routes.Destination(reference.destination)}
          aria-label={t('copilot.reference.openDestination', {name: reference.destination})}
          title={t('copilot.reference.openDestination', {name: reference.destination})}
          className="grid size-6 shrink-0 place-items-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-brand-700">
          <IoLocationOutline size={14} aria-hidden />
        </Link>
      )}
    </span>
  );
}
