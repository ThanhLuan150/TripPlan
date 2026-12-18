import {useQuery} from '@tanstack/react-query';
import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {IoArrowBack, IoDownloadOutline} from 'react-icons/io5';
import {useNavigate, useParams} from 'react-router-dom';
import {routes} from '@/app/routes';
import Toast from '@/components/ui/Toast';
import DisplayCurrencyPicker from '@/features/currency/components/DisplayCurrencyPicker';
import {currencyErrorKey} from '@/features/currency/format';
import {useDisplayCurrency} from '@/features/currency/hooks';
import {connectionErrorKey} from '@/lib/apiClient';
import {safeFileName, saveBlob} from '@/lib/download';
import {tripsApi} from '../api/tripsApi';
import ExpenseSummaryCard from '../components/ExpenseSummaryCard';
import {useTripDetail} from '../hooks/useTrips';

// Budget overview of one trip: what was spent against the AI budget, by category and by group, with
// the charts and the PDF report. Read only: expenses are added and edited on the trip page.
export default function BudgetOverviewPage() {
  const {t, i18n} = useTranslation();
  const navigate = useNavigate();
  const {idTrip = ''} = useParams();
  const [exporting, setExporting] = useState(false);
  const {data: trip} = useTripDetail(idTrip);
  // the currency the amounts are shown in (shared with the expense tracker and the AI budget of the trip)
  const [display, setDisplay] = useDisplayCurrency(idTrip);
  const summary = useQuery({
    queryKey: ['tripExpenseSummary', idTrip, display],
    queryFn: () => (display === 'VND' ? tripsApi.expenseSummary(idTrip) : tripsApi.expenseSummary(idTrip, display)),
  });
  const name = trip?.nameTrip ?? trip?.location;

  const exportPdf = async () => {
    setExporting(true);
    try {
      const blob = await tripsApi.exportExpensesPdf(idTrip, i18n.resolvedLanguage ?? 'vi');
      saveBlob(blob, `${safeFileName(name, 'trip')}-${t('trips.expenses.fileSuffix')}.pdf`);
    } catch (error) {
      Toast.show({type: 'error', text1: t('common.failed'), text2: t(connectionErrorKey(error) ?? 'trips.expenses.errors.exportFailed')});
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4">
      <button
        type="button"
        onClick={() => navigate(routes.DetailTripScreen(idTrip))}
        className="flex h-10 items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-slate-800 shadow transition hover:bg-slate-50">
        <IoArrowBack size={18} />
        {t('trips.expenses.overview.back')}
      </button>

      <section className="card space-y-4 p-4" aria-labelledby="budget-overview-title">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 id="budget-overview-title" className="text-lg font-semibold text-slate-900">
              {t('trips.expenses.overview.title')}
            </h1>
            {name && <p className="text-sm text-slate-500">{name}</p>}
          </div>
          <button type="button" className="btn btn-outline flex items-center gap-1 px-3 py-2 text-sm" disabled={exporting} onClick={exportPdf}>
            <IoDownloadOutline size={16} />
            {t(exporting ? 'trips.expenses.exporting' : 'trips.expenses.exportPdf')}
          </button>
        </div>

        <DisplayCurrencyPicker value={display} onChange={setDisplay} />

        {summary.isError && (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
            <span>{display !== 'VND' ? t(currencyErrorKey(summary.error)) : t('trips.expenses.loadFailed')}</span>
            <button type="button" className="font-semibold underline" onClick={() => summary.refetch()}>
              {t('trips.expenses.retry')}
            </button>
          </div>
        )}
        {summary.isLoading && <div className="h-24 animate-pulse rounded-xl bg-slate-100" />}
        {summary.data && <ExpenseSummaryCard summary={summary.data} />}
        {summary.data?.count === 0 && <p className="text-sm text-slate-500">{t('trips.expenses.empty')}</p>}

        <button type="button" className="btn btn-primary px-4 py-2 text-sm" onClick={() => navigate(routes.DetailTripScreen(idTrip))}>
          {t('trips.expenses.overview.manage')}
        </button>
      </section>
    </div>
  );
}
