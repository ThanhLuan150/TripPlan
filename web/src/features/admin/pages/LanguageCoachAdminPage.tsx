import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {
  IoAlertCircleOutline,
  IoChatbubblesOutline,
  IoCheckmarkDoneOutline,
  IoDownloadOutline,
  IoFlashOutline,
  IoHourglassOutline,
  IoLockClosedOutline,
  IoPeopleOutline,
  IoSpeedometerOutline,
} from 'react-icons/io5';
import AdminBarChart from '../components/AdminBarChart';
import AdminCard from '../components/AdminCard';
import AdminDataTable, {type AdminColumn} from '../components/AdminDataTable';
import AdminEmptyState from '../components/AdminEmptyState';
import AdminFilter from '../components/AdminFilter';
import AdminLoadingState from '../components/AdminLoadingState';
import AdminPageHeader from '../components/AdminPageHeader';
import AdminStatCard from '../components/AdminStatCard';
import {adminButton} from '../components/styles';
import {languageCoachTable} from '../exports';
import {useAdminFormat} from '../hooks/useAdminFormat';
import {useAdminToast} from '../hooks/useAdminToast';
import {useCoachOverview} from '../language/hooks';
import ScenariosCard from '../language/ScenariosCard';
import SettingsForm from '../language/SettingsForm';
import type {CoachOverview} from '../language/types';
import {downloadPdf} from '../pdf';

const PERIODS = [7, 14, 30];

// AI-013 language coach: usage and provider errors, scenarios and prompts, languages, levels and limits.
export default function LanguageCoachAdminPage() {
  const {t, i18n} = useTranslation();
  const format = useAdminFormat();
  const toast = useAdminToast();
  const [days, setDays] = useState(14);
  const {data, isError, refetch} = useCoachOverview(days);

  return (
    <>
      <AdminPageHeader
        title={t('admin.languageCoach.title')}
        description={t('admin.languageCoach.description')}
        actions={
          <>
            <AdminFilter
              label={t('admin.languageCoach.period')}
              value={String(days)}
              onChange={value => setDays(Number(value))}
              options={PERIODS.map(value => ({value: String(value), label: t('admin.languageCoach.periodDays', {count: value})}))}
            />
            <button
              type="button"
              className={adminButton.secondary}
              disabled={!data}
              onClick={() => data && downloadPdf(languageCoachTable(data, t, format, i18n.language)).catch(toast.failed)}>
              <IoDownloadOutline size={16} aria-hidden />
              {t('admin.common.export')}
            </button>
          </>
        }
      />

      {data ? (
        <Overview data={data} />
      ) : isError ? (
        <AdminCard>
          <AdminEmptyState
            title={t('admin.users.errors.loadFailed')}
            description={t('admin.users.errors.loadFailedHint')}
            action={
              <button type="button" className={adminButton.secondary} onClick={() => refetch()}>
                {t('admin.common.refresh')}
              </button>
            }
          />
        </AdminCard>
      ) : (
        <AdminLoadingState variant="cards" />
      )}
    </>
  );
}

function Overview({data}: {data: CoachOverview}) {
  const {t} = useTranslation();
  const format = useAdminFormat();
  const {stats} = data;

  const failureColumns: AdminColumn<CoachOverview['failures'][number]>[] = [
    {key: 'code', header: t('admin.languageCoach.failureCode'), cell: row => t(`admin.travelAssistant.codes.${row.code}`, {defaultValue: row.code})},
    {key: 'count', header: t('admin.languageCoach.count'), align: 'right', cell: row => <span className="tabular-nums">{format.number(row.count)}</span>},
  ];
  const stat = (key: string, value: string, icon: typeof IoFlashOutline) => (
    <AdminStatCard label={t(`admin.languageCoach.stats.${key}`)} value={value} icon={icon} />
  );

  return (
    <div className="space-y-6">
      <p className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600 ring-1 ring-slate-200">
        <IoLockClosedOutline size={16} className="mt-0.5 shrink-0" aria-hidden />
        {t('admin.languageCoach.privacy', {days: data.period.retentionDays})}
      </p>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {stat('requests', format.number(stats.requests.total), IoFlashOutline)}
        {stat('sessions', format.number(stats.sessions), IoChatbubblesOutline)}
        {stat('completedSessions', format.number(stats.completedSessions), IoCheckmarkDoneOutline)}
        {stat('answers', format.number(stats.answers), IoChatbubblesOutline)}
        {stat('activeUsers', format.number(stats.activeUsers), IoPeopleOutline)}
        {stat('failureRate', stats.failureRate === null ? t('admin.languageCoach.none') : format.percent(stats.failureRate), IoAlertCircleOutline)}
        {stat('rateLimited', format.number(stats.requests.rateLimited), IoSpeedometerOutline)}
        {stat(
          'latency',
          stats.avgLatencyMs === null
            ? t('admin.languageCoach.none')
            : t('admin.languageCoach.seconds', {value: (stats.avgLatencyMs / 1000).toFixed(1)}),
          IoHourglassOutline,
        )}
      </div>

      <p className="text-sm text-slate-600">
        {t('admin.languageCoach.provider', {
          name: data.provider.name,
          status: t(data.provider.configured ? 'admin.languageCoach.ready' : 'admin.languageCoach.missing'),
        })}
      </p>

      <AdminCard title={t('admin.languageCoach.daily')}>
        <div className="p-5">
          <AdminBarChart
            title={t('admin.languageCoach.daily')}
            data={data.daily.map(point => ({label: format.day(point.date), value: point.total}))}
            format={format.number}
          />
        </div>
      </AdminCard>

      <AdminCard title={t('admin.languageCoach.failures')}>
        <AdminDataTable
          caption={t('admin.languageCoach.failures')}
          columns={failureColumns}
          rows={data.failures}
          rowKey={row => row.code}
          empty={<p className="p-6 text-center text-sm text-slate-500">{t('admin.languageCoach.noFailures')}</p>}
        />
      </AdminCard>

      <SettingsForm key={data.settings.updatedAt ?? 'default'} data={data} />
      <ScenariosCard data={data} />
    </div>
  );
}
