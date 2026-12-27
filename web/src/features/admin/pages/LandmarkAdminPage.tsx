import {FormEvent, useId, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {
  IoAlertCircleOutline,
  IoDownloadOutline,
  IoEyeOffOutline,
  IoFlashOutline,
  IoHourglassOutline,
  IoImageOutline,
  IoLockClosedOutline,
  IoPeopleOutline,
  IoSpeedometerOutline,
} from 'react-icons/io5';
import DropdownSelect from '@/components/ui/DropdownSelect';
import Field from '@/components/ui/Field';
import {apiMessage} from '@/lib/apiClient';
import AdminBarChart from '../components/AdminBarChart';
import AdminCard from '../components/AdminCard';
import AdminDataTable, {type AdminColumn} from '../components/AdminDataTable';
import AdminEmptyState from '../components/AdminEmptyState';
import AdminFilter from '../components/AdminFilter';
import AdminLoadingState from '../components/AdminLoadingState';
import AdminPageHeader from '../components/AdminPageHeader';
import AdminStatCard from '../components/AdminStatCard';
import {adminButton, adminInput} from '../components/styles';
import {landmarkTable} from '../exports';
import {putLandmarkSettings} from '../landmarks/api';
import {useAdminLandmarks, useLandmarkAdminChange} from '../landmarks/hooks';
import SourcesCard from '../landmarks/SourcesCard';
import type {LandmarkNumberField, LandmarkOverview} from '../landmarks/types';
import {useAdminFormat} from '../hooks/useAdminFormat';
import {useAdminToast} from '../hooks/useAdminToast';
import {downloadPdf} from '../pdf';
import {wholeNumber} from '../travelAssistant/settings';

const PERIODS = [7, 14, 30];
const NUMBERS: LandmarkNumberField[] = ['hourlyLimit', 'dailyLimit', 'timeoutSeconds', 'maxImageMb', 'retentionDays', 'maxCandidates'];

// AI-014 landmark recognition: usage, failed requests, the provider, the limits and the trusted sources.
export default function LandmarkAdminPage() {
  const {t, i18n} = useTranslation();
  const format = useAdminFormat();
  const toast = useAdminToast();
  const [days, setDays] = useState(14);
  const {data, isError, refetch} = useAdminLandmarks(days);

  return (
    <>
      <AdminPageHeader
        title={t('admin.landmarks.title')}
        description={t('admin.landmarks.description')}
        actions={
          <>
            <AdminFilter
              label={t('admin.landmarks.period')}
              value={String(days)}
              onChange={value => setDays(Number(value))}
              options={PERIODS.map(value => ({value: String(value), label: t('admin.landmarks.periodDays', {count: value})}))}
            />
            <button
              type="button"
              className={adminButton.secondary}
              disabled={!data}
              onClick={() => data && downloadPdf(landmarkTable(data, t, format, i18n.language)).catch(toast.failed)}>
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

function Overview({data}: {data: LandmarkOverview}) {
  const {t} = useTranslation();
  const format = useAdminFormat();
  const {stats} = data;

  const failureColumns: AdminColumn<LandmarkOverview['failures'][number]>[] = [
    {key: 'code', header: t('admin.landmarks.failureCode'), cell: row => t(`admin.travelAssistant.codes.${row.code}`, {defaultValue: row.code})},
    {key: 'count', header: t('admin.landmarks.count'), align: 'right', cell: row => <span className="tabular-nums">{format.number(row.count)}</span>},
  ];
  const recentColumns: AdminColumn<LandmarkOverview['recentFailures'][number]>[] = [
    {key: 'time', header: t('admin.landmarks.time'), cell: row => format.dateTime(row.createdAt)},
    {key: 'kind', header: t('admin.landmarks.kind'), cell: row => t(`admin.landmarks.kinds.${row.kind}`)},
    {key: 'code', header: t('admin.landmarks.failureCode'), cell: row => t(`admin.travelAssistant.codes.${row.code}`, {defaultValue: row.code})},
  ];
  const stat = (key: string, value: string, icon: typeof IoFlashOutline) => (
    <AdminStatCard label={t(`admin.landmarks.stats.${key}`)} value={value} icon={icon} />
  );

  return (
    <div className="space-y-6">
      <p className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600 ring-1 ring-slate-200">
        <IoLockClosedOutline size={16} className="mt-0.5 shrink-0" aria-hidden />
        {t('admin.landmarks.privacy', {days: data.period.retentionDays})}
      </p>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {stat('analyses', format.number(stats.requests.analyses), IoImageOutline)}
        {stat('questions', format.number(stats.requests.questions), IoFlashOutline)}
        {stat('activeUsers', format.number(stats.activeUsers), IoPeopleOutline)}
        {stat('storedImages', format.number(stats.storedImages), IoImageOutline)}
        {stat('failureRate', stats.failureRate === null ? t('admin.landmarks.none') : format.percent(stats.failureRate), IoAlertCircleOutline)}
        {stat('unknown', format.number(stats.requests.unknown), IoEyeOffOutline)}
        {stat('rateLimited', format.number(stats.requests.rateLimited), IoSpeedometerOutline)}
        {stat(
          'latency',
          stats.avgLatencyMs === null ? t('admin.landmarks.none') : t('admin.landmarks.seconds', {value: (stats.avgLatencyMs / 1000).toFixed(1)}),
          IoHourglassOutline,
        )}
      </div>

      <p className="text-sm text-slate-600">
        {t('admin.landmarks.provider', {name: data.provider.name, status: t(data.provider.configured ? 'admin.landmarks.ready' : 'admin.landmarks.missing')})}
      </p>

      <AdminCard title={t('admin.landmarks.daily')}>
        <div className="p-5">
          <AdminBarChart
            title={t('admin.landmarks.daily')}
            data={data.daily.map(point => ({label: format.day(point.date), value: point.total}))}
            format={format.number}
          />
        </div>
      </AdminCard>

      <AdminCard title={t('admin.landmarks.failures')}>
        <AdminDataTable
          caption={t('admin.landmarks.failures')}
          columns={failureColumns}
          rows={data.failures}
          rowKey={row => row.code}
          empty={<p className="p-6 text-center text-sm text-slate-500">{t('admin.landmarks.noFailures')}</p>}
        />
      </AdminCard>

      <AdminCard title={t('admin.landmarks.recent')}>
        <AdminDataTable
          caption={t('admin.landmarks.recent')}
          columns={recentColumns}
          rows={data.recentFailures}
          rowKey={row => `${row.createdAt}-${row.code}`}
          empty={<p className="p-6 text-center text-sm text-slate-500">{t('admin.landmarks.noFailures')}</p>}
        />
      </AdminCard>

      <SettingsForm key={data.settings.updatedAt ?? 'default'} data={data} />
      <SourcesCard />
    </div>
  );
}

function SettingsForm({data}: {data: LandmarkOverview}) {
  const {t} = useTranslation();
  const format = useAdminFormat();
  const toast = useAdminToast();
  const save = useLandmarkAdminChange(putLandmarkSettings);
  const {settings, bounds, defaults, provider} = data;
  const switchId = useId();
  const initial = {
    enabled: settings.enabled,
    wikipediaEnabled: settings.wikipediaEnabled,
    preferredModel: settings.preferredModel,
    hourlyLimit: String(settings.hourlyLimit),
    dailyLimit: String(settings.dailyLimit),
    timeoutSeconds: String(settings.timeoutSeconds),
    maxImageMb: String(settings.maxImageMb),
    retentionDays: String(settings.retentionDays),
    maxCandidates: String(settings.maxCandidates),
  };
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState<string>();

  const invalid = (field: LandmarkNumberField) => {
    const value = wholeNumber(draft[field]);
    return !(value >= bounds[field][0] && value <= bounds[field][1]);
  };
  const dailyTooLow = !invalid('hourlyLimit') && !invalid('dailyLimit') && wholeNumber(draft.dailyLimit) < wholeNumber(draft.hourlyLimit);
  const errorOf = (field: LandmarkNumberField) =>
    invalid(field)
      ? t('admin.travelAssistant.errors.range', {min: bounds[field][0], max: bounds[field][1]})
      : field === 'dailyLimit' && dailyTooLow
        ? t('admin.travelAssistant.errors.dailyBelowHourly')
        : undefined;
  const valid = !NUMBERS.some(invalid) && !dailyTooLow;
  const dirty =
    draft.enabled !== settings.enabled ||
    draft.wikipediaEnabled !== settings.wikipediaEnabled ||
    draft.preferredModel !== settings.preferredModel ||
    NUMBERS.some(field => wholeNumber(draft[field]) !== settings[field]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    if (!valid || !dirty) {
      return;
    }
    save.mutate(
      {
        enabled: draft.enabled,
        wikipediaEnabled: draft.wikipediaEnabled,
        preferredModel: draft.preferredModel,
        ...Object.fromEntries(NUMBERS.map(field => [field, wholeNumber(draft[field])])),
      },
      {
        onSuccess: () => toast.done(t('admin.landmarks.settings.saved')),
        onError: e2 => setError(apiMessage(e2) ?? t('admin.common.tryAgain')),
      },
    );
  };

  return (
    <form onSubmit={submit} noValidate aria-label={t('admin.landmarks.settings.title')}>
      <AdminCard title={t('admin.landmarks.settings.title')} description={t('admin.landmarks.settings.hint')}>
        <div className="space-y-5 p-5">
          {error && (
            <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {error}
            </p>
          )}
          <div className="flex items-center gap-3">
            <input
              id={switchId}
              type="checkbox"
              className="size-4 accent-brand-700"
              checked={draft.enabled}
              onChange={e => setDraft({...draft, enabled: e.target.checked})}
            />
            <label htmlFor={switchId} className="text-sm font-medium text-slate-800">
              {t('admin.landmarks.settings.enabled')}
            </label>
          </div>
          <label className="flex items-center gap-3 text-sm font-medium text-slate-800">
            <input
              type="checkbox"
              className="size-4 accent-brand-700"
              checked={draft.wikipediaEnabled}
              onChange={e => setDraft({...draft, wikipediaEnabled: e.target.checked})}
            />
            {t('admin.landmarks.settings.wikipediaEnabled')}
          </label>
          <Field label={t('admin.landmarks.settings.preferredModel')}>
            <DropdownSelect
              label={t('admin.landmarks.settings.preferredModel')}
              value={draft.preferredModel}
              onChange={preferredModel => setDraft({...draft, preferredModel})}
              options={[
                {value: '', label: t('admin.landmarks.settings.defaultModel')},
                ...provider.models.map(model => ({value: model, label: model})),
              ]}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            {NUMBERS.map(field => (
              <Field key={field} label={t(`admin.landmarks.settings.${field}`)} htmlFor={`landmark-${field}`} error={errorOf(field)}>
                <input
                  id={`landmark-${field}`}
                  type="number"
                  inputMode="numeric"
                  min={bounds[field][0]}
                  max={bounds[field][1]}
                  aria-invalid={!!errorOf(field)}
                  value={draft[field]}
                  onChange={e => setDraft({...draft, [field]: e.target.value})}
                  className={adminInput}
                />
                <p className="mt-1 text-xs text-slate-500">{t('admin.travelAssistant.settings.default', {value: defaults[field]})}</p>
              </Field>
            ))}
          </div>
          <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-500">
              {settings.updatedAt
                ? t('admin.travelAssistant.settings.updated', {by: settings.updatedBy || '-', time: format.dateTime(settings.updatedAt)})
                : t('admin.travelAssistant.settings.neverChanged')}
            </p>
            <div className="flex gap-2">
              <button type="button" className={adminButton.secondary} disabled={!dirty || save.isPending} onClick={() => setDraft(initial)}>
                {t('admin.settings.reset')}
              </button>
              <button type="submit" className={adminButton.primary} disabled={!dirty || !valid || save.isPending}>
                {save.isPending ? t('admin.users.dialogs.saving') : t('admin.settings.save')}
              </button>
            </div>
          </div>
        </div>
      </AdminCard>
    </form>
  );
}
