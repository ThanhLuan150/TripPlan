import {useQuery} from '@tanstack/react-query';
import {useNavigate} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {IoAlertCircleOutline, IoCalendarOutline, IoLocationSharp, IoPeopleOutline} from 'react-icons/io5';
import {routes} from '@/app/routes';
import {formatShortDate} from '@/lib/date';
import {tripsApi} from '../api/tripsApi';
import {images} from '../data/provinceImages';
import {RoleBadge} from './TripMembersDialog';

const SHARED_WITH_ME_KEY = ['sharedWithMe'];

// Trips other people shared with the caller (TRIP-001), each with the caller's role: VIEW or EDIT.
export default function SharedWithMeList() {
  const {t} = useTranslation();
  const navigate = useNavigate();
  const shared = useQuery({
    queryKey: SHARED_WITH_ME_KEY,
    queryFn: tripsApi.sharedWithMe,
    refetchOnMount: 'always',
  });

  if (shared.isLoading) {
    return <div className="card h-28 animate-pulse bg-slate-100" />;
  }
  if (shared.isError) {
    return (
      <div role="alert" className="card flex flex-col items-center gap-3 p-10 text-center">
        <IoAlertCircleOutline size={40} className="text-rose-400" />
        <p className="font-medium text-slate-700">{t('trips.members.sharedError')}</p>
        <button type="button" className="btn btn-ghost text-brand-600" onClick={() => shared.refetch()}>
          {t('common.retry')}
        </button>
      </div>
    );
  }
  const items = shared.data ?? [];
  if (!items.length) {
    return (
      <div className="card flex flex-col items-center gap-2 p-10 text-center">
        <IoPeopleOutline size={40} className="text-slate-300" />
        <p className="font-medium text-slate-700">{t('trips.members.sharedEmptyTitle')}</p>
        <p className="text-sm text-slate-500">{t('trips.members.sharedEmptyText')}</p>
      </div>
    );
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label={t('trips.list.tabShared')}>
      {items.map(item => (
        <li key={item.id}>
          <button
            type="button"
            onClick={() => navigate(routes.DetailTripScreen(item.id))}
            className="card group w-full overflow-hidden text-left transition hover:-translate-y-0.5 hover:shadow-lg">
            <div className="relative h-32 bg-gradient-to-br from-brand-300 to-brand-700">
              {images[item.location] && (
                <img
                  src={images[item.location]}
                  alt=""
                  loading="lazy"
                  onError={e => (e.currentTarget.style.display = 'none')}
                  className="absolute inset-0 size-full object-cover"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
              <span className="absolute bottom-3 left-3 flex max-w-[80%] items-center gap-1 text-sm font-semibold text-white">
                <IoLocationSharp size={16} className="shrink-0" />
                <span className="truncate">{item.location}</span>
              </span>
              <span className="absolute top-2 right-2">
                <RoleBadge role={item.role} />
              </span>
            </div>
            <div className="p-4">
              <p className="line-clamp-2 font-semibold text-slate-900">{item.nameTrip}</p>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
                <IoCalendarOutline size={15} />
                {`${formatShortDate(item.startDate)} - ${formatShortDate(item.endDate)}`}
              </p>
              {item.owner && (
                <p className="mt-1 truncate text-xs text-slate-500">
                  {t('trips.members.sharedBy', {
                    name: item.owner.fullname || item.owner.username,
                  })}
                </p>
              )}
            </div>
          </button>
        </li>
      ))}
    </ul>
  );
}
