import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {useTranslation} from 'react-i18next';
import {IoAlarmOutline, IoCalendarOutline, IoFlagOutline} from 'react-icons/io5';
import Page from '@/components/layout/Page';
import DropdownSelect from '@/components/ui/DropdownSelect';
import Toast from '@/components/ui/Toast';
import {connectionErrorKey} from '@/lib/apiClient';
import {profileApi} from '../api/profileApi';
import {
  deviceTimezone,
  REMINDER_SETTINGS_KEY,
  TIME_OPTIONS,
  timezoneOptions,
  type ReminderSettings,
  type ReminderSettingsChange,
  type ReminderSettingsState,
} from '../reminders';

const merge = (current: ReminderSettings, changes: ReminderSettingsChange): ReminderSettings => ({
  ...current,
  ...(changes.timezone ? {timezone: changes.timezone} : {}),
  ...(changes.tripTime ? {tripTime: changes.tripTime} : {}),
  tripStart: {...current.tripStart, ...changes.tripStart},
  tripEnd: {...current.tripEnd, ...changes.tripEnd},
  daily: {...current.daily, ...changes.daily},
});

function Switch({checked, label, onChange}: {checked: boolean; label: string; onChange: () => void}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`relative h-6 w-11 shrink-0 rounded-full transition ${checked ? 'bg-sky-500' : 'bg-slate-300'}`}>
      <span className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition ${checked ? 'translate-x-5' : ''}`} />
    </button>
  );
}

// Which schedule reminders the account gets, how long before, at what time and in which time zone.
// Every change is saved at once; a switch goes back if the server refuses.
export default function ReminderSettingsPage() {
  const {t} = useTranslation();
  const queryClient = useQueryClient();
  const query = useQuery({queryKey: REMINDER_SETTINGS_KEY, queryFn: profileApi.reminderSettings});
  const notify = (type: 'error' | 'success', text2: string) =>
    Toast.show({type, text1: t(type === 'error' ? 'common.failed' : 'common.success'), text2});

  const state = query.data;
  // an account that never saved shows (and, on its first save, stores) the time zone of this device
  const settings: ReminderSettings | undefined = state && (state.configured ? state.settings : {...state.settings, timezone: deviceTimezone()});

  const save = useMutation({
    mutationFn: (changes: ReminderSettingsChange) =>
      profileApi.saveReminderSettings(state?.configured ? changes : {timezone: deviceTimezone(), ...changes}),
    onMutate: async changes => {
      await queryClient.cancelQueries({queryKey: REMINDER_SETTINGS_KEY});
      const previous = queryClient.getQueryData<ReminderSettingsState>(REMINDER_SETTINGS_KEY);
      if (previous && settings) {
        queryClient.setQueryData(REMINDER_SETTINGS_KEY, {...previous, settings: merge(settings, changes)});
      }
      return {previous};
    },
    onSuccess: data => {
      queryClient.setQueryData(REMINDER_SETTINGS_KEY, {settings: data.settings, configured: data.configured, maxDaysBefore: data.maxDaysBefore});
      notify('success', t('profile.reminderSettings.saved'));
    },
    onError: (error, _changes, context) => {
      if (context?.previous) {
        queryClient.setQueryData(REMINDER_SETTINGS_KEY, context.previous);
      }
      notify('error', t(connectionErrorKey(error) ?? 'profile.reminderSettings.saveFailed'));
    },
  });

  const daysOptions = (max: number) =>
    Array.from({length: max + 1}, (_, n) => ({
      value: String(n),
      label: n === 0 ? t('profile.reminderSettings.onTheDay') : t('profile.reminderSettings.daysOption', {count: n}),
    }));
  const timeOptions = TIME_OPTIONS.map(value => ({value, label: value}));

  const dayReminder = (
    key: 'tripStart' | 'tripEnd',
    Icon: typeof IoAlarmOutline,
  ) => {
    const title = t(`profile.reminderSettings.${key}.title`);
    const value = settings![key];
    return (
      <div key={key} className="space-y-3 px-4 py-3">
        <div className="flex items-center gap-4">
          <Icon size={22} className="shrink-0 text-slate-400" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-slate-900">{title}</p>
            <p className="text-sm text-slate-500">{t(`profile.reminderSettings.${key}.text`)}</p>
          </div>
          <Switch checked={value.enabled} label={title} onChange={() => save.mutate({[key]: {enabled: !value.enabled}})} />
        </div>
        {value.enabled && (
          <div className="pl-10">
            <label className="mb-1 block text-xs font-semibold text-slate-500">{t('profile.reminderSettings.daysBefore')}</label>
            <DropdownSelect
              label={`${title}: ${t('profile.reminderSettings.daysBefore')}`}
              value={String(value.daysBefore)}
              options={daysOptions(state!.maxDaysBefore)}
              onChange={days => save.mutate({[key]: {daysBefore: Number(days)}})}
            />
          </div>
        )}
      </div>
    );
  };

  return (
    <Page title={t('profile.reminderSettings.title')}>
      <div className="space-y-4">
        <p className="text-sm text-slate-500">{t('profile.reminderSettings.intro')}</p>
        {query.isError && (
          <p role="alert" className="card p-6 text-center text-sm text-rose-600">
            {t('profile.reminderSettings.loadFailed')}
          </p>
        )}
        {query.isLoading && <div className="card h-40 animate-pulse bg-slate-100" />}
        {settings && state && (
          <>
            <section className="card divide-y divide-slate-100">
              {dayReminder('tripStart', IoAlarmOutline)}
              {dayReminder('tripEnd', IoFlagOutline)}
              <div className="space-y-3 px-4 py-3">
                <div className="flex items-center gap-4">
                  <IoCalendarOutline size={22} className="shrink-0 text-slate-400" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-900">{t('profile.reminderSettings.daily.title')}</p>
                    <p className="text-sm text-slate-500">{t('profile.reminderSettings.daily.text')}</p>
                  </div>
                  <Switch
                    checked={settings.daily.enabled}
                    label={t('profile.reminderSettings.daily.title')}
                    onChange={() => save.mutate({daily: {enabled: !settings.daily.enabled}})}
                  />
                </div>
                {settings.daily.enabled && (
                  <div className="pl-10">
                    <label className="mb-1 block text-xs font-semibold text-slate-500">{t('profile.reminderSettings.dailyTime')}</label>
                    <DropdownSelect
                      label={t('profile.reminderSettings.dailyTime')}
                      value={settings.daily.time}
                      options={timeOptions}
                      onChange={time => save.mutate({daily: {time}})}
                    />
                  </div>
                )}
              </div>
            </section>

            <section className="card space-y-4 p-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500">{t('profile.reminderSettings.tripTime')}</label>
                <DropdownSelect
                  label={t('profile.reminderSettings.tripTime')}
                  value={settings.tripTime}
                  options={timeOptions}
                  onChange={tripTime => save.mutate({tripTime})}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500">{t('profile.reminderSettings.timezone')}</label>
                <DropdownSelect
                  label={t('profile.reminderSettings.timezone')}
                  value={settings.timezone}
                  options={timezoneOptions(settings.timezone).map(value => ({value, label: value.replace(/_/g, ' ')}))}
                  onChange={timezone => save.mutate({timezone})}
                />
              </div>
            </section>
            <p className="text-xs text-slate-400">{t('profile.reminderSettings.pushNote')}</p>
          </>
        )}
      </div>
    </Page>
  );
}
