import {FormEvent, useId, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {
  IoAlertCircleOutline,
  IoDownloadOutline,
  IoFlashOutline,
  IoHourglassOutline,
  IoBookmarkOutline,
  IoChatbubblesOutline,
  IoDocumentTextOutline,
  IoEyeOffOutline,
  IoFlagOutline,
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
import {putCulturalSettings} from '../cultural/api';
import ContentCard from '../cultural/ContentCard';
import {useAdminCultural, useCulturalChange} from '../cultural/hooks';
import SourcesCard from '../cultural/SourcesCard';
import type {CulturalNumberField, CulturalOverview} from '../cultural/types';
import {culturalTable} from '../exports';
import {useAdminFormat} from '../hooks/useAdminFormat';
import {useAdminToast} from '../hooks/useAdminToast';
import {downloadPdf} from '../pdf';
import {wholeNumber} from '../travelAssistant/settings';

const PERIODS = [7, 14, 30];
const NUMBERS: CulturalNumberField[] = ['hourlyLimit', 'dailyLimit', 'timeoutSeconds', 'cacheDays'];
const SWITCHES = ['enabled', 'showUnsourced'] as const;
const toTerms = (value: string) => [...new Set(value.split(',').map(term => term.trim().toLowerCase()).filter(term => term.length > 1))];

// AI-012 cultural intelligence: usage and provider errors, limits and moderation, approved sources, generated content.
export default function CulturalAdminPage() {
  const {t, i18n} = useTranslation();
  const format = useAdminFormat();
  const toast = useAdminToast();
  const [days, setDays] = useState(14);
  const {data, isError, refetch} = useAdminCultural(days);

  return (
    <>
      <AdminPageHeader
        title={t('admin.cultural.title')}
        description={t('admin.cultural.description')}
        actions={
          <>
            <AdminFilter
              label={t('admin.cultural.period')}
              value={String(days)}
              onChange={value => setDays(Number(value))}
              options={PERIODS.map(value => ({value: String(value), label: t('admin.cultural.periodDays', {count: value})}))}
            />
            <button
              type="button"
              className={adminButton.secondary}
              disabled={!data}
              onClick={() => data && downloadPdf(culturalTable(data, t, format, i18n.language)).catch(toast.failed)}>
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

function Overview({data}: {data: CulturalOverview}) {
  const {t} = useTranslation();
  const format = useAdminFormat();
  const {stats} = data;

  const failureColumns: AdminColumn<CulturalOverview['failures'][number]>[] = [
    {key: 'code', header: t('admin.cultural.failureCode'), cell: row => t(`admin.travelAssistant.codes.${row.code}`, {defaultValue: row.code})},
    {key: 'count', header: t('admin.cultural.count'), align: 'right', cell: row => <span className="tabular-nums">{format.number(row.count)}</span>},
  ];
  const stat = (key: string, value: string, icon: typeof IoFlashOutline) => (
    <AdminStatCard label={t(`admin.cultural.stats.${key}`)} value={value} icon={icon} />
  );

  return (
    <div className="space-y-6">
      <p className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600 ring-1 ring-slate-200">
        <IoLockClosedOutline size={16} className="mt-0.5 shrink-0" aria-hidden />
        {t('admin.cultural.privacy', {days: data.period.retentionDays})}
      </p>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {stat('requests', format.number(stats.requests.total), IoFlashOutline)}
        {stat('guides', format.number(stats.guides), IoDocumentTextOutline)}
        {stat('savedGuides', format.number(stats.savedGuides), IoBookmarkOutline)}
        {stat('questions', format.number(stats.questions), IoChatbubblesOutline)}
        {stat('flagged', format.number(stats.flaggedGuides + stats.flaggedAnswers), IoFlagOutline)}
        {stat('hidden', format.number(stats.hiddenGuides), IoEyeOffOutline)}
        {stat('activeUsers', format.number(stats.activeUsers), IoPeopleOutline)}
        {stat('failureRate', stats.failureRate === null ? t('admin.cultural.none') : format.percent(stats.failureRate), IoAlertCircleOutline)}
        {stat('rateLimited', format.number(stats.requests.rateLimited), IoSpeedometerOutline)}
        {stat(
          'latency',
          stats.avgLatencyMs === null ? t('admin.cultural.none') : t('admin.cultural.seconds', {value: (stats.avgLatencyMs / 1000).toFixed(1)}),
          IoHourglassOutline,
        )}
      </div>

      <p className="text-sm text-slate-600">
        {t('admin.cultural.provider', {name: data.provider.name, status: t(data.provider.configured ? 'admin.cultural.ready' : 'admin.cultural.missing')})}
      </p>

      <AdminCard title={t('admin.cultural.daily')}>
        <div className="p-5">
          <AdminBarChart
            title={t('admin.cultural.daily')}
            data={data.daily.map(point => ({label: format.day(point.date), value: point.total}))}
            format={format.number}
          />
        </div>
      </AdminCard>

      <AdminCard title={t('admin.cultural.failures')}>
        <AdminDataTable
          caption={t('admin.cultural.failures')}
          columns={failureColumns}
          rows={data.failures}
          rowKey={row => row.code}
          empty={<p className="p-6 text-center text-sm text-slate-500">{t('admin.cultural.noFailures')}</p>}
        />
      </AdminCard>

      <SettingsForm key={data.settings.updatedAt ?? 'default'} data={data} />
      <SourcesCard />
      <ContentCard />
    </div>
  );
}

function SettingsForm({data}: {data: CulturalOverview}) {
  const {t} = useTranslation();
  const format = useAdminFormat();
  const toast = useAdminToast();
  const save = useCulturalChange(putCulturalSettings);
  const {settings, bounds, defaults, provider} = data;
  const switchId = useId();
  const initial = {
    enabled: settings.enabled,
    showUnsourced: settings.showUnsourced,
    blockedTerms: settings.blockedTerms.join(', '),
    preferredModel: settings.preferredModel,
    hourlyLimit: String(settings.hourlyLimit),
    dailyLimit: String(settings.dailyLimit),
    timeoutSeconds: String(settings.timeoutSeconds),
    cacheDays: String(settings.cacheDays),
  };
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState<string>();

  const invalid = (field: CulturalNumberField) => {
    const value = wholeNumber(draft[field]);
    return !(value >= bounds[field][0] && value <= bounds[field][1]);
  };
  const dailyTooLow = !invalid('hourlyLimit') && !invalid('dailyLimit') && wholeNumber(draft.dailyLimit) < wholeNumber(draft.hourlyLimit);
  const errorOf = (field: CulturalNumberField) =>
    invalid(field)
      ? t('admin.travelAssistant.errors.range', {min: bounds[field][0], max: bounds[field][1]})
      : field === 'dailyLimit' && dailyTooLow
        ? t('admin.travelAssistant.errors.dailyBelowHourly')
        : undefined;
  const valid = !NUMBERS.some(invalid) && !dailyTooLow;
  const dirty =
    SWITCHES.some(field => draft[field] !== settings[field]) ||
    draft.preferredModel !== settings.preferredModel ||
    toTerms(draft.blockedTerms).join() !== settings.blockedTerms.join() ||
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
        showUnsourced: draft.showUnsourced,
        blockedTerms: toTerms(draft.blockedTerms),
        preferredModel: draft.preferredModel,
        ...Object.fromEntries(NUMBERS.map(field => [field, wholeNumber(draft[field])])),
      },
      {
        onSuccess: () => toast.done(t('admin.cultural.settings.saved')),
        onError: e2 => setError(apiMessage(e2) ?? t('admin.common.tryAgain')),
      },
    );
  };

  return (
    <form onSubmit={submit} noValidate aria-label={t('admin.cultural.settings.title')}>
      <AdminCard title={t('admin.cultural.settings.title')} description={t('admin.cultural.settings.hint')}>
        <div className="space-y-5 p-5">
          {error && (
            <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {error}
            </p>
          )}
          {SWITCHES.map(field => (
            <div key={field} className="flex items-center gap-3">
              <input
                id={`${switchId}-${field}`}
                type="checkbox"
                className="size-4 accent-brand-700"
                checked={draft[field]}
                onChange={e => setDraft({...draft, [field]: e.target.checked})}
              />
              <label htmlFor={`${switchId}-${field}`} className="text-sm font-medium text-slate-800">
                {t(`admin.cultural.settings.${field}`)}
              </label>
            </div>
          ))}
          <Field label={t('admin.cultural.settings.blockedTerms')} htmlFor="cultural-terms">
            <input
              id="cultural-terms"
              value={draft.blockedTerms}
              onChange={e => setDraft({...draft, blockedTerms: e.target.value})}
              className={adminInput}
            />
            <p className="mt-1 text-xs text-slate-500">{t('admin.cultural.settings.blockedTermsHint')}</p>
          </Field>
          <Field label={t('admin.cultural.settings.preferredModel')}>
            <DropdownSelect
              label={t('admin.cultural.settings.preferredModel')}
              value={draft.preferredModel}
              onChange={preferredModel => setDraft({...draft, preferredModel})}
              options={[
                {value: '', label: t('admin.cultural.settings.defaultModel')},
                ...provider.models.map(model => ({value: model, label: model})),
              ]}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            {NUMBERS.map(field => (
              <Field key={field} label={t(`admin.cultural.settings.${field}`)} htmlFor={`cultural-${field}`} error={errorOf(field)}>
                <input
                  id={`cultural-${field}`}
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
