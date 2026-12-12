import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {useEffect, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {
  IoAlarmOutline,
  IoAtOutline,
  IoBookmarkOutline,
  IoPeopleOutline,
  IoCalendarOutline,
  IoChatbubbleOutline,
  IoChevronForward,
  IoFlagOutline,
  IoHeartOutline,
  IoPersonAddOutline,
  IoThumbsUpOutline,
  IoNotificationsOffOutline,
  IoSettingsOutline,
  IoTrashOutline,
} from 'react-icons/io5';
import {Link, useNavigate} from 'react-router-dom';
import {routes} from '@/app/routes';
import Page from '@/components/layout/Page';
import ConfirmModal from '@/components/ui/ConfirmModal';
import Toast from '@/components/ui/Toast';
import {useAdminFormat} from '@/features/admin/hooks/useAdminFormat';
import {profileApi} from '../api/profileApi';
import {
  REMINDER_PAGE_SIZE,
  REMINDER_UNREAD_KEY,
  REMINDERS_KEY,
  reminderMessage,
  notificationPath,
  type NotificationKind,
  type ReminderNotification,
} from '../reminders';
import {useNotifications} from '../useNotifications';
import genz from '@/assets/images/Genz.png';

const ICONS: Record<NotificationKind, typeof IoAlarmOutline> = {
  trip_start: IoAlarmOutline,
  trip_end: IoFlagOutline,
  daily_itinerary: IoCalendarOutline,
  post_like: IoHeartOutline,
  post_comment: IoChatbubbleOutline,
  comment_reply: IoChatbubbleOutline,
  comment_like: IoThumbsUpOutline,
  new_follower: IoPersonAddOutline,
  mention: IoAtOutline,
  post_save: IoBookmarkOutline,
  trip_invite: IoPeopleOutline,
  trip_invite_accepted: IoPeopleOutline,
  trip_invite_declined: IoPeopleOutline,
};

// Notification center: what happened on the account (likes, comments, replies, follows, mentions) and its
// schedule reminders (read / unread, delete, open the post, the profile or the trip), then the announcements
// published by the admin.
export default function NotificationsPage() {
  const {t} = useTranslation();
  const format = useAdminFormat();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const {items: data, isLoading, isError, markAllSeen, isSuccess} = useNotifications();
  const [limit, setLimit] = useState(REMINDER_PAGE_SIZE);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  // opening the screen reads all the announcements
  useEffect(() => {
    if (isSuccess && data.length) {
      markAllSeen();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSuccess, data.length]);

  const reminders = useQuery({
    queryKey: [...REMINDERS_KEY, limit, unreadOnly],
    queryFn: () => profileApi.reminders(1, limit, unreadOnly),
    refetchOnWindowFocus: true,
  });
  const list = reminders.data?.items ?? [];
  const unreadCount = reminders.data?.unreadCount ?? 0;

  const refresh = () => {
    queryClient.invalidateQueries({queryKey: REMINDERS_KEY});
    queryClient.invalidateQueries({queryKey: REMINDER_UNREAD_KEY});
  };
  const failed = () => Toast.show({type: 'error', text1: t('common.failed'), text2: t('profile.reminders.actionFailed')});
  const run = {onSuccess: refresh, onError: failed};
  const markRead = useMutation({mutationFn: profileApi.markReminderRead, ...run});
  const markUnread = useMutation({mutationFn: profileApi.markReminderUnread, ...run});
  const markAll = useMutation({mutationFn: profileApi.markAllRemindersRead, ...run});
  const remove = useMutation({
    mutationFn: profileApi.deleteReminder,
    onSuccess: () => {
      refresh();
      Toast.show({type: 'success', text1: t('common.success'), text2: t('profile.reminders.deleted')});
    },
    onError: failed,
  });
  const clear = useMutation({
    mutationFn: profileApi.clearReminders,
    onSuccess: () => {
      refresh();
      Toast.show({type: 'success', text1: t('common.success'), text2: t('profile.reminders.allDeleted')});
    },
    onError: failed,
  });

  // tapping a notification reads it and opens what it is about
  const open = (item: ReminderNotification) => {
    if (!item.isRead) {
      markRead.mutate(item.id);
    }
    const path = notificationPath(item);
    if (path) {
      navigate(path);
    }
  };

  return (
    <Page title={t('profile.notificationsTitle')}>
      <div className="space-y-3">
        <Link to={routes.NotificationPreferences} className="card flex items-center gap-3 p-4 font-semibold text-slate-800 transition hover:shadow-md">
          <IoSettingsOutline size={20} className="text-slate-500" />
          {t('profile.notificationPreferences.link')}
          <IoChevronForward size={16} className="ml-auto text-slate-400" />
        </Link>
        <Link to={routes.ReminderSettings} className="card flex items-center gap-3 p-4 font-semibold text-slate-800 transition hover:shadow-md">
          <IoAlarmOutline size={20} className="text-slate-500" />
          {t('profile.reminders.settingsLink')}
          <IoChevronForward size={16} className="ml-auto text-slate-400" />
        </Link>

        {/* schedule reminders */}
        <section aria-label={t('profile.reminders.title')} className="space-y-3">
          <div className="flex items-center gap-2 pt-2">
            <h2 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">{t('profile.reminders.title')}</h2>
            {unreadCount > 0 && (
              <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[11px] font-bold text-white">
                {t('home.unread', {count: unreadCount})}
              </span>
            )}
            <div className="ml-auto flex gap-3 text-sm font-semibold">
              <button
                type="button"
                aria-pressed={unreadOnly}
                className={unreadOnly ? 'text-slate-900 underline' : 'text-slate-500 hover:underline'}
                onClick={() => {
                  setUnreadOnly(!unreadOnly);
                  setLimit(REMINDER_PAGE_SIZE);
                }}>
                {t('profile.reminders.unreadOnly')}
              </button>
              {unreadCount > 0 && (
                <button type="button" className="text-brand-600 hover:underline" onClick={() => markAll.mutate()}>
                  {t('profile.reminders.markAllRead')}
                </button>
              )}
              {list.length > 0 && (
                <button type="button" className="text-rose-600 hover:underline" onClick={() => setConfirmClear(true)}>
                  {t('profile.reminders.deleteAll')}
                </button>
              )}
            </div>
          </div>
          {reminders.isLoading && <div className="card h-20 animate-pulse bg-slate-100" />}
          {reminders.isError && (
            <p role="alert" className="card p-6 text-center text-sm text-rose-600">
              {t('profile.reminders.loadFailed')}
            </p>
          )}
          {reminders.isSuccess && !list.length && (
            <div className="card flex flex-col items-center gap-2 p-8 text-center text-sm text-slate-500">
              <IoAlarmOutline size={32} className="text-slate-300" />
              {unreadOnly ? t('profile.reminders.emptyUnread') : t('profile.reminders.empty')}
            </div>
          )}
          {list.map(item => {
            const {title, body} = reminderMessage(t, item, format.date);
            const Icon = ICONS[item.type ?? 'trip_start'] ?? IoAlarmOutline;
            return (
              <article
                key={item.id}
                data-unread={!item.isRead}
                className={`card flex items-start gap-3 p-4 transition hover:shadow-md ${item.isRead ? '' : 'ring-1 ring-brand-200'}`}>
                <button type="button" onClick={() => open(item)} className="flex min-w-0 flex-1 items-start gap-3 text-left">
                  <span className={`relative grid size-11 shrink-0 place-items-center rounded-full ${item.isRead ? 'bg-slate-100 text-slate-500' : 'bg-brand-50 text-brand-600'}`}>
                    {item.actor?.image ? <img src={item.actor.image} alt="" className="size-11 rounded-full object-cover" /> : <Icon size={22} />}
                    {item.actor?.image && (
                      <span className="absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full bg-white text-brand-600 shadow">
                        <Icon size={12} />
                      </span>
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-2">
                      <span className={`truncate ${item.isRead ? 'font-medium text-slate-700' : 'font-semibold text-slate-900'}`}>{title}</span>
                      {!item.isRead && <span aria-label={t('profile.reminders.unreadLabel')} className="size-2 shrink-0 rounded-full bg-rose-500" />}
                    </span>
                    <span className="block text-sm text-slate-500">{body}</span>
                    {item.createdAt && <span className="mt-0.5 block text-xs text-slate-400">{format.dateTime(item.createdAt)}</span>}
                  </span>
                </button>
                <div className="flex shrink-0 flex-col items-end gap-1 text-xs font-semibold">
                  <button
                    type="button"
                    className="text-brand-600 hover:underline"
                    onClick={() => (item.isRead ? markUnread : markRead).mutate(item.id)}>
                    {item.isRead ? t('profile.reminders.markUnread') : t('profile.reminders.markRead')}
                  </button>
                  <button
                    type="button"
                    aria-label={t('profile.reminders.delete')}
                    title={t('profile.reminders.delete')}
                    className="grid size-7 place-items-center rounded-full text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                    onClick={() => remove.mutate(item.id)}>
                    <IoTrashOutline size={16} />
                  </button>
                </div>
              </article>
            );
          })}
          {reminders.data && reminders.data.total > list.length && (
            <button type="button" className="btn btn-outline w-full" onClick={() => setLimit(limit + REMINDER_PAGE_SIZE)}>
              {t('profile.reminders.loadMore')}
            </button>
          )}
        </section>

        {/* announcements of the admin */}
        {isLoading &&
          [0, 1, 2].map(i => (
            <div key={i} className="card flex animate-pulse items-center gap-4 p-4">
              <div className="size-12 rounded-full bg-slate-200" />
              <div className="flex-1 space-y-2">
                <div className="h-3 w-1/3 rounded bg-slate-200" />
                <div className="h-3 w-2/3 rounded bg-slate-100" />
              </div>
            </div>
          ))}
        {isError && <p className="card p-6 text-center text-sm text-rose-600">{t('profile.notificationsFailed')}</p>}
        {!isLoading && !isError && !data.length && (
          <div className="card flex flex-col items-center gap-2 p-10 text-center text-slate-500">
            <IoNotificationsOffOutline size={36} className="text-slate-300" />
            {t('profile.noNotifications')}
          </div>
        )}
        {data.map(item => (
          <div key={item.id.toString()} className="card flex items-center gap-4 p-4 transition hover:shadow-md">
            <img src={genz} alt="" className="size-12 shrink-0 rounded-full" />
            <div className="min-w-0">
              <p className="font-semibold text-slate-900">{item.name}</p>
              <p className="text-sm text-slate-500">{item.description}</p>
              {item.publishAt && <p className="mt-0.5 text-xs text-slate-400">{format.dateTime(item.publishAt)}</p>}
            </div>
          </div>
        ))}
      </div>

      <ConfirmModal
        visible={confirmClear}
        danger
        title={t('profile.reminders.deleteAllTitle')}
        confirmText={t('profile.reminders.deleteAll')}
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => {
          setConfirmClear(false);
          clear.mutate();
        }}>
        <p className="text-center text-sm text-slate-500">{t('profile.reminders.deleteAllText')}</p>
      </ConfirmModal>
    </Page>
  );
}
