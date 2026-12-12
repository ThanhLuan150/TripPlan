import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {useTranslation} from 'react-i18next';
import {IoAlarmOutline, IoChevronForward, IoLockClosedOutline} from 'react-icons/io5';
import {Link} from 'react-router-dom';
import {routes} from '@/app/routes';
import Page from '@/components/layout/Page';
import Toast from '@/components/ui/Toast';
import {connectionErrorKey} from '@/lib/apiClient';
import {profileApi} from '../api/profileApi';
import {
  NOTIFICATION_PREFERENCES_KEY,
  ACTIVITY_NOTIFICATION_TYPES,
  ANNOUNCEMENT_NOTIFICATION_TYPES,
  type NotificationPreferences,
  type NotificationPreferencesState,
  type NotificationType,
} from '../notificationPreferences';

// Which notifications the user wants. Each optional type is a switch saved at once; the required
// system notices are shown as always on and cannot be changed.
export default function NotificationPreferencesPage() {
  const {t} = useTranslation();
  const queryClient = useQueryClient();
  const query = useQuery({queryKey: NOTIFICATION_PREFERENCES_KEY, queryFn: profileApi.notificationPreferences});
  const notify = (type: 'error' | 'success', text2: string) =>
    Toast.show({type, text1: t(type === 'error' ? 'common.failed' : 'common.success'), text2});

  const save = useMutation({
    mutationFn: (changes: Partial<NotificationPreferences>) => profileApi.saveNotificationPreferences(changes),
    // the switch moves at once; it goes back if the server refuses
    onMutate: async changes => {
      await queryClient.cancelQueries({queryKey: NOTIFICATION_PREFERENCES_KEY});
      const previous = queryClient.getQueryData<NotificationPreferencesState>(NOTIFICATION_PREFERENCES_KEY);
      if (previous) {
        queryClient.setQueryData(NOTIFICATION_PREFERENCES_KEY, {...previous, preferences: {...previous.preferences, ...changes}});
      }
      return {previous};
    },
    onSuccess: data => {
      queryClient.setQueryData(NOTIFICATION_PREFERENCES_KEY, {preferences: data.preferences, mandatory: data.mandatory});
      notify('success', t('profile.notificationPreferences.saved'));
    },
    onError: (error, _changes, context) => {
      if (context?.previous) {
        queryClient.setQueryData(NOTIFICATION_PREFERENCES_KEY, context.previous);
      }
      notify('error', t(connectionErrorKey(error) ?? 'profile.notificationPreferences.saveFailed'));
    },
  });

  const preferences = query.data?.preferences;
  const toggle = (type: NotificationType) => preferences && save.mutate({[type]: !preferences[type]});

  return (
    <Page title={t('profile.notificationPreferences.title')}>
      <div className="space-y-4">
        <p className="text-sm text-slate-500">{t('profile.notificationPreferences.intro')}</p>
        <Link to={routes.ReminderSettings} className="card flex items-center gap-3 p-4 font-semibold text-slate-800 transition hover:shadow-md">
          <IoAlarmOutline size={20} className="text-slate-500" />
          {t('profile.reminderSettings.link')}
          <IoChevronForward size={16} className="ml-auto text-slate-400" />
        </Link>
        {query.isError && (
          <p role="alert" className="card p-6 text-center text-sm text-rose-600">
            {t('profile.notificationPreferences.loadFailed')}
          </p>
        )}
        {query.isLoading && <div className="card h-40 animate-pulse bg-slate-100" />}
        {preferences && (
          <>
            {[
              {key: 'optional', types: ANNOUNCEMENT_NOTIFICATION_TYPES},
              {key: 'activity', types: ACTIVITY_NOTIFICATION_TYPES},
            ].map(group => (
              <section
                key={group.key}
                className="card divide-y divide-slate-100"
                aria-label={t(`profile.notificationPreferences.${group.key}`)}>
                <h2 className="px-4 pt-3 pb-2 text-xs font-semibold tracking-wider text-slate-400 uppercase">
                  {t(`profile.notificationPreferences.${group.key}`)}
                </h2>
                {group.types.map(type => {
                  const title = t(`profile.notificationPreferences.types.${type}.title`);
                  return (
                    <div key={type} className="flex items-center gap-4 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-slate-900">{title}</p>
                        <p className="text-sm text-slate-500">{t(`profile.notificationPreferences.types.${type}.text`)}</p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={preferences[type]}
                        aria-label={title}
                        onClick={() => toggle(type)}
                        className={`relative h-6 w-11 shrink-0 rounded-full transition ${preferences[type] ? 'bg-sky-500' : 'bg-slate-300'}`}>
                        <span
                          className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition ${preferences[type] ? 'translate-x-5' : ''}`}
                        />
                      </button>
                    </div>
                  );
                })}
              </section>
            ))}

            <section className="card divide-y divide-slate-100" aria-label={t('profile.notificationPreferences.required')}>
              <h2 className="px-4 pt-3 pb-2 text-xs font-semibold tracking-wider text-slate-400 uppercase">
                {t('profile.notificationPreferences.required')}
              </h2>
              <div className="flex items-center gap-4 px-4 py-3">
                <IoLockClosedOutline size={20} className="shrink-0 text-slate-400" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-900">{t('profile.notificationPreferences.types.system.title')}</p>
                  <p className="text-sm text-slate-500">{t('profile.notificationPreferences.requiredText')}</p>
                </div>
                <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                  {t('profile.notificationPreferences.alwaysOn')}
                </span>
              </div>
            </section>
          </>
        )}
      </div>
    </Page>
  );
}
