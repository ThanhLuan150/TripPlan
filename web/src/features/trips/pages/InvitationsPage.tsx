import {useQuery} from '@tanstack/react-query';
import {Link} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {IoArrowBack, IoMailOpenOutline} from 'react-icons/io5';
import {routes} from '@/app/routes';
import PendingInvitations from '../components/PendingInvitations';
import {tripsApi} from '../api/tripsApi';
import {INVITATION_COUNT_KEY} from '../invitationKeys';

// Page of its own for the invitations to other people's trips that wait for an answer (TRIP-002);
// notifications open it. The same list is also the "Invitations" tab of the trip list.
export default function InvitationsPage() {
  const {t} = useTranslation();
  const count = useQuery({queryKey: INVITATION_COUNT_KEY, queryFn: tripsApi.myInvitationCount}).data ?? 0;
  return (
    <div className="mx-auto w-full max-w-[880px] space-y-4 px-3 py-5 sm:px-4">
      <Link to={routes.AddNewTrip} className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-600">
        <IoArrowBack size={16} />
        {t('common.back')}
      </Link>
      <div>
        <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900">
          <IoMailOpenOutline size={22} className="text-brand-600" />
          {t('trips.invitations.title')}
          {count > 0 && (
            <span className="inline-grid min-w-5 place-items-center rounded-full bg-rose-500 px-1.5 text-xs text-white">
              {count}
            </span>
          )}
        </h1>
        <p className="mt-1 text-sm text-slate-500">{t('trips.invitations.pageSubtitle')}</p>
      </div>
      <PendingInvitations />
    </div>
  );
}
