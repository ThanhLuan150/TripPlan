import {FormEvent, useId, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {
  IoAlertCircleOutline,
  IoChatbubblesOutline,
  IoDownloadOutline,
  IoFlashOutline,
  IoHourglassOutline,
  IoLockClosedOutline,
  IoPeopleOutline,
  IoSparklesOutline,
  IoSpeedometerOutline,
} from 'react-icons/io5';
import Field from '@/components/ui/Field';
import {apiMessage} from '@/lib/apiClient';
import AdminBarChart from '../components/AdminBarChart';
import AdminCard from '../components/AdminCard';
import AdminDataTable, {type AdminColumn} from '../components/AdminDataTable';
import AdminEmptyState from '../components/AdminEmptyState';
import AdminFilter from '../components/AdminFilter';
import AdminLoadingState from '../components/AdminLoadingState';
import AdminPageHeader from '../components/AdminPageHeader';
import AdminSelect from '../components/AdminSelect';
import AdminStatCard from '../components/AdminStatCard';
import {adminButton, adminInput} from '../components/styles';
import {travelAssistantTable} from '../exports';
import {useAdminFormat} from '../hooks/useAdminFormat';
import {useAdminToast} from '../hooks/useAdminToast';
import {downloadPdf} from '../pdf';
import {useAdminTravelAssistant, useSaveTravelAssistantSettings} from '../travelAssistant/hooks';
import {
  type NumberField,
  type SettingsDraft,
  draftOf,
  isDirty,
  validateSettings,
  wholeNumber,
} from '../travelAssistant/settings';
import {
  TRAVEL_ASSISTANT_PERIODS,
  type TravelAssistantOverview,
  type TravelAssistantSettingsInput,
} from '../travelAssistant/types';

// Live Travel Copilot (AI-008): how much it is used, how often it fails, and the rules of use (switch, quotas,
// time limit, model). Numbers only: what people write to the assistant is private and is never shown here.
export default function TravelAssistantPage() {
  const {t, i18n} = useTranslation();
  const format = useAdminFormat();
  const toast = useAdminToast();
  const [days, setDays] = useState<number>(14);
  const {data, isError, refetch} = useAdminTravelAssistant(days);

  return (
    <>
      <AdminPageHeader
        title={t('admin.travelAssistant.title')}
        description={t('admin.travelAssistant.description')}
        actions={
          <>
            <AdminFilter
              label={t('admin.travelAssistant.period')}
              value={String(days)}
              onChange={value => setDays(Number(value))}
              options={TRAVEL_ASSISTANT_PERIODS.map(value => ({
                value: String(value),
                label: t('admin.travelAssistant.periodDays', {count: value}),
              }))}
            />
            <button
              type="button"
              className={adminButton.secondary}
              disabled={!data}
              onClick={() => data && downloadPdf(travelAssistantTable(data, t, format, i18n.language)).catch(toast.failed)}>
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

function Overview({data}: {data: TravelAssistantOverview}) {
  const {t} = useTranslation();
  const format = useAdminFormat();
  const {stats, provider} = data;

  const failureColumns: AdminColumn<TravelAssistantOverview['failures'][number]>[] = [
    {
      key: 'code',
      header: t('admin.travelAssistant.failureCode'),
      cell: row => (
        <div>
          <p className="font-medium text-slate-900">{t(`admin.travelAssistant.codes.${row.code}`, {defaultValue: row.code})}</p>
          <p className="text-xs text-slate-500">{row.code}</p>
        </div>
      ),
    },
    {
      key: 'count',
      header: t('admin.travelAssistant.count'),
      align: 'right',
      cell: row => <span className="tabular-nums">{format.number(row.count)}</span>,
    },
  ];
  const userColumns: AdminColumn<TravelAssistantOverview['topUsers'][number]>[] = [
    {key: 'name', header: t('admin.travelAssistant.user'), cell: row => row.name || t('admin.travelAssistant.unknownUser')},
    {
      key: 'requests',
      header: t('admin.travelAssistant.requests'),
      align: 'right',
      cell: row => <span className="tabular-nums">{format.number(row.requests)}</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <p className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600 ring-1 ring-slate-200">
        <IoLockClosedOutline size={16} className="mt-0.5 shrink-0" aria-hidden />
        {t('admin.travelAssistant.privacy', {days: data.period.retentionDays})}
      </p>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <AdminStatCard
          label={t('admin.travelAssistant.stats.conversations')}
          value={format.number(stats.conversations)}
          icon={IoChatbubblesOutline}
        />
        <AdminStatCard
          label={t('admin.travelAssistant.stats.messages')}
          value={format.compact(stats.messages)}
          icon={IoSparklesOutline}
        />
        <AdminStatCard
          label={t('admin.travelAssistant.stats.activeUsers')}
          value={format.number(stats.activeUsers)}
          icon={IoPeopleOutline}
        />
        <AdminStatCard
          label={t('admin.travelAssistant.stats.requests')}
          value={format.number(stats.requests.total)}
          icon={IoFlashOutline}
        />
        <AdminStatCard
          label={t('admin.travelAssistant.stats.failureRate')}
          value={stats.failureRate === null ? t('admin.travelAssistant.none') : format.percent(stats.failureRate)}
          icon={IoAlertCircleOutline}
          goodWhen="down"
        />
        <AdminStatCard
          label={t('admin.travelAssistant.stats.failed')}
          value={format.number(stats.requests.failed)}
          icon={IoAlertCircleOutline}
          goodWhen="down"
        />
        <AdminStatCard
          label={t('admin.travelAssistant.stats.rateLimited')}
          value={format.number(stats.requests.rateLimited)}
          icon={IoSpeedometerOutline}
        />
        <AdminStatCard
          label={t('admin.travelAssistant.stats.latency')}
          value={
            stats.avgLatencyMs === null
              ? t('admin.travelAssistant.none')
              : t('admin.travelAssistant.seconds', {value: (stats.avgLatencyMs / 1000).toFixed(1)})
          }
          icon={IoHourglassOutline}
          goodWhen="down"
        />
      </div>

      <AdminCard title={t('admin.travelAssistant.daily')} description={t('admin.travelAssistant.dailyHint')}>
        <div className="p-5">
          <AdminBarChart
            title={t('admin.travelAssistant.daily')}
            data={data.daily.map(point => ({label: format.day(point.date), value: point.total}))}
            format={format.number}
          />
        </div>
      </AdminCard>

      <div className="grid gap-6 xl:grid-cols-2">
        <AdminCard title={t('admin.travelAssistant.failures')} description={t('admin.travelAssistant.failuresHint')}>
          <AdminDataTable
            caption={t('admin.travelAssistant.failures')}
            columns={failureColumns}
            rows={data.failures}
            rowKey={row => row.code}
            empty={<p className="p-6 text-center text-sm text-slate-500">{t('admin.travelAssistant.noFailures')}</p>}
          />
        </AdminCard>
        <AdminCard title={t('admin.travelAssistant.topUsers')} description={t('admin.travelAssistant.topUsersHint')}>
          <AdminDataTable
            caption={t('admin.travelAssistant.topUsers')}
            columns={userColumns}
            rows={data.topUsers}
            rowKey={row => row.id}
            empty={<p className="p-6 text-center text-sm text-slate-500">{t('admin.travelAssistant.noUsage')}</p>}
          />
        </AdminCard>
      </div>

      <AdminCard
        title={t('admin.travelAssistant.provider.title')}
        description={t('admin.travelAssistant.provider.hint')}>
        <div className="grid grid-cols-2 gap-3 p-5 sm:gap-4 xl:grid-cols-3">
          <AdminStatCard label={t('admin.travelAssistant.provider.name')} value={provider.name} icon={IoSparklesOutline} />
          <AdminStatCard
            label={t('admin.travelAssistant.provider.status')}
            value={t(provider.configured ? 'admin.travelAssistant.provider.ready' : 'admin.travelAssistant.provider.missing')}
            icon={IoFlashOutline}
          />
          <AdminStatCard
            label={t('admin.travelAssistant.provider.models')}
            value={provider.models.length ? provider.models.join(', ') : t('admin.travelAssistant.none')}
            icon={IoSparklesOutline}
          />
        </div>
      </AdminCard>

      <SettingsForm key={data.settings.updatedAt ?? 'default'} data={data} />
    </div>
  );
}


function SettingsForm({data}: {data: TravelAssistantOverview}) {
  const {t} = useTranslation();
  const fmt = useAdminFormat();
  const toast = useAdminToast();
  const save = useSaveTravelAssistantSettings();
  const {settings, bounds, defaults, provider} = data;
  const switchId = useId();
  const [draft, setDraft] = useState<SettingsDraft>(draftOf(settings));
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string>();

  const errors = validateSettings(draft, bounds);
  const valid = Object.keys(errors).length === 0;
  const dirty = isDirty(draft, settings);

  const set = <K extends keyof SettingsDraft>(key: K, value: SettingsDraft[K]) => setDraft(current => ({...current, [key]: value}));
  const shown = (field: NumberField) =>
    touched && errors[field] ? t(errors[field]!.key, errors[field]!.params) : undefined;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    setError(undefined);
    if (!valid || !dirty) {
      return;
    }
    const body: TravelAssistantSettingsInput = {
      enabled: draft.enabled,
      hourlyLimit: wholeNumber(draft.hourlyLimit),
      dailyLimit: wholeNumber(draft.dailyLimit),
      timeoutSeconds: wholeNumber(draft.timeoutSeconds),
      preferredModel: draft.preferredModel,
    };
    save.mutate(body, {
      onSuccess: () => toast.done(t('admin.travelAssistant.settings.saved')),
      onError: e2 => setError(apiMessage(e2) ?? t('admin.common.tryAgain')),
    });
  };

  const number = (field: NumberField, hint: string) => (
    <Field label={t(`admin.travelAssistant.settings.${field}`)} htmlFor={`copilot-${field}`} error={shown(field)}>
      <input
        id={`copilot-${field}`}
        type="number"
        inputMode="numeric"
        min={bounds[field][0]}
        max={bounds[field][1]}
        aria-invalid={!!shown(field)}
        value={draft[field]}
        onChange={e => set(field, e.target.value)}
        className={adminInput}
      />
      <p className="mt-1 text-xs text-slate-500">
        {hint} {t('admin.travelAssistant.settings.default', {value: defaults[field]})}
      </p>
    </Field>
  );

  return (
    <form onSubmit={submit} noValidate aria-label={t('admin.travelAssistant.settings.title')}>
      <AdminCard
        title={t('admin.travelAssistant.settings.title')}
        description={t('admin.travelAssistant.settings.hint')}>
        <div className="space-y-5 p-5">
          {error && (
            <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {error}
            </p>
          )}

          <div className="flex items-start gap-3">
            <input
              id={switchId}
              type="checkbox"
              className="mt-1 size-4 accent-brand-700"
              checked={draft.enabled}
              onChange={e => set('enabled', e.target.checked)}
            />
            <label htmlFor={switchId} className="text-sm">
              <span className="font-medium text-slate-800">{t('admin.travelAssistant.settings.enabled')}</span>
              <span className="block text-slate-500">{t('admin.travelAssistant.settings.enabledHint')}</span>
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            {number('hourlyLimit', t('admin.travelAssistant.settings.hourlyLimitHint'))}
            {number('dailyLimit', t('admin.travelAssistant.settings.dailyLimitHint'))}
            {number('timeoutSeconds', t('admin.travelAssistant.settings.timeoutSecondsHint'))}
          </div>

          <Field label={t('admin.travelAssistant.settings.preferredModel')} htmlFor="copilot-model">
            <AdminSelect
              id="copilot-model"
              value={draft.preferredModel}
              onChange={value => set('preferredModel', value)}
              options={[
                {
                  value: '',
                  label: t('admin.travelAssistant.settings.modelDefault', {model: provider.models[0] ?? '-'}),
                },
                ...provider.models.map(model => ({value: model, label: model})),
              ]}
            />
            <p className="mt-1 text-xs text-slate-500">{t('admin.travelAssistant.settings.preferredModelHint')}</p>
          </Field>

          <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-500">
              {settings.updatedAt
                ? t('admin.travelAssistant.settings.updated', {by: settings.updatedBy || '-', time: fmt.dateTime(settings.updatedAt)})
                : t('admin.travelAssistant.settings.neverChanged')}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                className={adminButton.secondary}
                disabled={!dirty || save.isPending}
                onClick={() => {
                  setTouched(false);
                  setDraft(draftOf(settings));
                }}>
                {t('admin.settings.reset')}
              </button>
              <button type="submit" className={adminButton.primary} disabled={!dirty || save.isPending}>
                {save.isPending ? t('admin.users.dialogs.saving') : t('admin.settings.save')}
              </button>
            </div>
          </div>
        </div>
      </AdminCard>
    </form>
  );
}
