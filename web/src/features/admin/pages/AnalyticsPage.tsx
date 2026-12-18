import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {
  IoDocumentTextOutline,
  IoDownloadOutline,
  IoFlagOutline,
  IoMapOutline,
  IoPeopleOutline,
  IoPersonAddOutline,
  IoPulseOutline,
} from 'react-icons/io5';
import AdminBarChart from '../components/AdminBarChart';
import AdminCard from '../components/AdminCard';
import AdminEmptyState from '../components/AdminEmptyState';
import AdminFilter from '../components/AdminFilter';
import AdminLoadingState from '../components/AdminLoadingState';
import AdminMeter from '../components/AdminMeter';
import AdminPageHeader from '../components/AdminPageHeader';
import AdminStatCard from '../components/AdminStatCard';
import {adminButton, adminInput} from '../components/styles';
import {analyticsTable} from '../exports';
import {useAdminAnalytics} from '../hooks/useAdminData';
import {useAdminFormat} from '../hooks/useAdminFormat';
import {useAdminToast} from '../hooks/useAdminToast';
import {downloadPdf} from '../pdf';
import {moderationReasonLabel, moderationStatusBadge, moderationTypeLabel} from '../status';
import type {AdminAnalytics, AnalyticsGranularity, AnalyticsMetric, AnalyticsRange} from '../types';

type Preset = '7d' | '30d' | '90d' | '365d' | 'custom';

const PRESET_DAYS: Record<Exclude<Preset, 'custom'>, number> = {'7d': 7, '30d': 30, '90d': 90, '365d': 365};
const MAX_DAYS = 366;
// a daily chart is limited like on the server
const MAX_DAILY_DAYS = 92;
const DAY_MS = 86_400_000;

// The server counts UTC days, so the days here are UTC days too (and "today" is the last day it accepts).
const dayOf = (time: number) => new Date(time).toISOString().slice(0, 10);
const todayOf = () => dayOf(Date.now());
const presetRange = (days: number): AnalyticsRange => ({
  from: dayOf(Date.now() - (days - 1) * DAY_MS),
  to: todayOf(),
});
const spanOf = ({from, to}: AnalyticsRange) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS) + 1;
const isValid = (range: AnalyticsRange) =>
  Boolean(range.from && range.to) && spanOf(range) >= 1 && spanOf(range) <= MAX_DAYS && range.to <= todayOf();

type Series = keyof AdminAnalytics['series'];
const charts: {key: Series; titleKey: string; hintKey: string}[] = [
  {key: 'users', titleKey: 'admin.analytics.charts.users', hintKey: 'admin.analytics.charts.usersHint'},
  {key: 'trips', titleKey: 'admin.analytics.charts.trips', hintKey: 'admin.analytics.charts.tripsHint'},
  {key: 'posts', titleKey: 'admin.analytics.charts.posts', hintKey: 'admin.analytics.charts.postsHint'},
  {key: 'reports', titleKey: 'admin.analytics.charts.reports', hintKey: 'admin.analytics.charts.reportsHint'},
];

// Analytics for the admin (ADMIN-005): summary cards, four charts and the moderation breakdown for a date
// range, each figure against the previous period of the same length. The server counts everything; this page
// only shows it, and the PDF is made from the same answer, so it always matches the range on screen.
export default function AnalyticsPage() {
  const {t, i18n} = useTranslation();
  const format = useAdminFormat();
  const toast = useAdminToast();
  const [preset, setPreset] = useState<Preset>('30d');
  // what the inputs show, and the last valid range (the one the data is asked for)
  const [draft, setDraft] = useState<AnalyticsRange>(() => presetRange(PRESET_DAYS['30d']));
  const [applied, setApplied] = useState<AnalyticsRange>(draft);
  // '' = the server picks the grouping for the length of the range
  const [grouping, setGrouping] = useState<'' | AnalyticsGranularity>('');
  // a chosen daily chart cannot cover a long range: the server would refuse it
  const effective = grouping === 'day' && spanOf(applied) > MAX_DAILY_DAYS ? '' : grouping;
  const {data, isError, isFetching, refetch} = useAdminAnalytics({...applied, ...(effective && {granularity: effective})});
  const invalid = !isValid(draft);

  const choosePreset = (value: string) => {
    const next = value as Preset;
    setPreset(next);
    if (next !== 'custom') {
      const range = presetRange(PRESET_DAYS[next]);
      setDraft(range);
      setApplied(range);
    }
  };
  const changeDate = (change: Partial<AnalyticsRange>) => {
    const next = {...draft, ...change};
    setPreset('custom');
    setDraft(next);
    if (isValid(next)) setApplied(next);
  };

  const label = (iso: string) => (data?.range.granularity === 'month' ? format.month(iso) : format.day(iso));
  const comparison = t('admin.common.vsPreviousPeriod');
  const metricCard = (key: 'newUsers' | 'trips' | 'posts' | 'reports', icon: typeof IoPeopleOutline) => {
    const metric: AnalyticsMetric = data!.summary[key];
    return (
      <AdminStatCard
        label={t(`admin.analytics.stats.${key}`)}
        value={format.number(metric.value)}
        // no previous value to compare with: say so instead of a made-up 0 %
        delta={metric.delta ?? undefined}
        deltaLabel={comparison}
        note={t('admin.analytics.noComparison')}
        icon={icon}
      />
    );
  };
  const empty =
    data !== undefined &&
    (Object.keys(data.series) as Series[]).every(key => data.series[key].every(point => point.value === 0));

  return (
    <>
      <AdminPageHeader
        title={t('admin.analytics.title')}
        description={t('admin.analytics.description')}
        actions={
          <>
            <AdminFilter
              label={t('admin.analytics.preset')}
              value={preset}
              onChange={choosePreset}
              options={[
                ...(Object.keys(PRESET_DAYS) as (keyof typeof PRESET_DAYS)[]).map(value => ({
                  value,
                  label: t(`admin.analytics.presets.${value}`),
                })),
                {value: 'custom', label: t('admin.analytics.presets.custom')},
              ]}
            />
            <AdminFilter
              label={t('admin.analytics.grouping')}
              value={effective || 'auto'}
              onChange={value => setGrouping(value === 'auto' ? '' : (value as AnalyticsGranularity))}
              options={[
                {value: 'auto', label: t('admin.analytics.groupings.auto')},
                ...(['day', 'week', 'month'] as const)
                  .filter(value => value !== 'day' || spanOf(applied) <= MAX_DAILY_DAYS)
                  .map(value => ({value, label: t(`admin.analytics.groupings.${value}`)})),
              ]}
            />
            <label className="flex items-center gap-2 text-sm text-slate-500">
              <span className="whitespace-nowrap">{t('admin.analytics.from')}</span>
              <input
                type="date"
                className={`${adminInput} sm:w-40`}
                value={draft.from}
                max={draft.to || todayOf()}
                onChange={e => changeDate({from: e.target.value})}
              />
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-500">
              <span className="whitespace-nowrap">{t('admin.analytics.to')}</span>
              <input
                type="date"
                className={`${adminInput} sm:w-40`}
                value={draft.to}
                min={draft.from || undefined}
                max={todayOf()}
                onChange={e => changeDate({to: e.target.value})}
              />
            </label>
            <button
              type="button"
              className={adminButton.secondary}
              disabled={!data || isFetching}
              onClick={() => data && downloadPdf(analyticsTable(data, t, format, i18n.language)).catch(toast.failed)}>
              <IoDownloadOutline size={16} aria-hidden />
              {t('admin.common.export')}
            </button>
          </>
        }
      />

      {invalid && (
        <p role="alert" className="mb-4 text-sm text-rose-700">
          {t('admin.analytics.invalidRange', {max: MAX_DAYS})}
        </p>
      )}

      {isError && !data ? (
        <AdminCard>
          <AdminEmptyState
            title={t('admin.analytics.loadFailed')}
            description={t('admin.analytics.loadFailedHint')}
            action={
              <button type="button" className={adminButton.secondary} onClick={() => refetch()}>
                {t('admin.common.refresh')}
              </button>
            }
          />
        </AdminCard>
      ) : !data ? (
        <AdminLoadingState variant="cards" />
      ) : (
        <div className="space-y-6">
          <p className="text-sm text-slate-500">
            {t('admin.analytics.rangeLabel', {
              from: format.date(data.range.from),
              to: format.date(data.range.to),
              days: data.range.days,
            })}
            {' · '}
            {t('admin.analytics.previousLabel', {
              from: format.date(data.previousRange.from),
              to: format.date(data.previousRange.to),
            })}
            {' · '}
            {t(`admin.analytics.granularity.${data.range.granularity}`)}
          </p>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3 2xl:grid-cols-6">
            <AdminStatCard
              label={t('admin.analytics.stats.totalUsers')}
              value={format.number(data.totals.users)}
              icon={IoPeopleOutline}
            />
            {metricCard('newUsers', IoPersonAddOutline)}
            <AdminStatCard
              label={t('admin.analytics.stats.activeUsers')}
              value={
                data.summary.activeUsers.available && data.summary.activeUsers.value !== null
                  ? format.number(data.summary.activeUsers.value)
                  : '—'
              }
              icon={IoPulseOutline}
            />
            {metricCard('trips', IoMapOutline)}
            {metricCard('posts', IoDocumentTextOutline)}
            {metricCard('reports', IoFlagOutline)}
          </div>
          {!data.summary.activeUsers.available && (
            <p className="text-xs text-slate-500">{t('admin.analytics.activeUnavailable')}</p>
          )}

          {empty ? (
            <AdminCard>
              <AdminEmptyState
                title={t('admin.analytics.emptyTitle')}
                description={t('admin.analytics.emptyDescription')}
              />
            </AdminCard>
          ) : (
            <div className="grid gap-6 xl:grid-cols-2">
              {charts.map(chart => (
                <AdminCard key={chart.key} title={t(chart.titleKey)} description={t(chart.hintKey)}>
                  <div className="p-5">
                    <AdminBarChart
                      title={t(chart.titleKey)}
                      data={data.series[chart.key].map(point => ({label: label(point.date), value: point.value}))}
                      format={format.number}
                    />
                  </div>
                </AdminCard>
              ))}
            </div>
          )}

          <div className="grid gap-6 xl:grid-cols-3">
            <Breakdown
              title={t('admin.analytics.moderation.byStatus')}
              rows={Object.entries(data.reports.byStatus).map(([key, value]) => ({
                key,
                label: t(moderationStatusBadge[key as keyof typeof moderationStatusBadge].labelKey),
                value,
              }))}
            />
            <Breakdown
              title={t('admin.analytics.moderation.byReason')}
              rows={Object.entries(data.reports.byReason).map(([key, value]) => ({
                key,
                label: t(moderationReasonLabel[key as keyof typeof moderationReasonLabel]),
                value,
              }))}
            />
            <Breakdown
              title={t('admin.analytics.moderation.byType')}
              rows={Object.entries(data.reports.byType).map(([key, value]) => ({
                key,
                label: t(moderationTypeLabel[key as keyof typeof moderationTypeLabel]),
                value,
              }))}
            />
          </div>
        </div>
      )}
    </>
  );
}

// Reports of the range split by one property: a bar per value, the biggest one is the full bar.
function Breakdown({title, rows}: {title: string; rows: {key: string; label: string; value: number}[]}) {
  const format = useAdminFormat();
  const top = Math.max(1, ...rows.map(row => row.value));
  return (
    <AdminCard title={title}>
      <ul className="space-y-4 p-5" aria-label={title}>
        {rows.map(row => (
          <li key={row.key}>
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
              <span className="font-medium text-slate-800">{row.label}</span>
              <span className="text-slate-500 tabular-nums">{format.number(row.value)}</span>
            </div>
            <AdminMeter ratio={row.value / top} />
          </li>
        ))}
      </ul>
    </AdminCard>
  );
}
