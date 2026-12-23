import {useTranslation} from 'react-i18next';
import {Link, useNavigate, useParams} from 'react-router-dom';
import {routes} from '@/app/routes';
import BackHeader from '@/components/layout/BackHeader';
import Spinner from '@/components/ui/Spinner';
import {formatDate} from '@/lib/date';
import {useTripDetail} from '@/features/trips/hooks/useTrips';
import {Disclaimer, StatusBadge} from '../components/Parts';
import ReportForm from '../components/ReportForm';
import {disruptionError} from '../errors';
import {useDisruptions, useReportDisruption} from '../hooks';

// AI-009: report a disruption of this trip and see what was reported before (the recovery history).
export default function DisruptionsPage() {
  const {t} = useTranslation();
  const {idTrip} = useParams();
  const navigate = useNavigate();
  const trip = useTripDetail(idTrip);
  const list = useDisruptions(idTrip);
  const report = useReportDisruption(idTrip);
  const failure = report.error ? disruptionError(report.error) : null;

  return (
    <>
      <BackHeader title={t('disruption.title')} onBack={() => navigate(routes.DetailTripScreen(idTrip!))} />
      <main className="mx-auto max-w-3xl space-y-4 p-4">
        <p className="text-sm text-slate-600">{t('disruption.intro')}</p>
        <Disclaimer />

        {list.isError ? (
          <div className="card space-y-3 p-4 text-center">
            <p role="alert" className="text-sm text-slate-600">
              {t(disruptionError(list.error).key)}
            </p>
            <button type="button" className="btn btn-outline" onClick={() => list.refetch()}>
              {t('copilot.retry')}
            </button>
          </div>
        ) : !list.data || !trip.data ? (
          <div className="grid place-items-center p-8">
            <Spinner />
          </div>
        ) : (
          <>
            {list.data.canEdit ? (
              <ReportForm
                days={trip.data.dataTripDays}
                busy={report.isPending}
                error={failure ? t(failure.key, failure.params) : undefined}
                onSubmit={input =>
                  report.mutate(input, {
                    onSuccess: created => navigate(routes.DisruptionScreen(idTrip!, created.id)),
                  })
                }
              />
            ) : (
              <p className="card p-4 text-sm text-slate-600">{t('disruption.viewOnly')}</p>
            )}

            <section aria-label={t('disruption.history')} className="space-y-2">
              <h2 className="text-lg font-semibold text-slate-900">{t('disruption.history')}</h2>
              {list.data.disruptions.length === 0 && <p className="text-sm text-slate-500">{t('disruption.empty')}</p>}
              {list.data.disruptions.map(item => (
                <Link
                  key={item.id}
                  to={routes.DisruptionScreen(idTrip!, item.id)}
                  className="card flex items-center justify-between gap-3 p-3 transition hover:bg-slate-50">
                  <span className="min-w-0">
                    <span className="block font-semibold text-slate-900">
                      {item.customCategory || t(`disruption.categories.${item.category}`)}
                    </span>
                    <span className="block truncate text-sm text-slate-600">{item.description}</span>
                    <span className="block text-xs text-slate-400">{formatDate(item.createdAt)}</span>
                  </span>
                  <StatusBadge status={item.status} />
                </Link>
              ))}
            </section>
          </>
        )}
      </main>
    </>
  );
}
