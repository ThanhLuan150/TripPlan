import {useQuery, useQueryClient} from '@tanstack/react-query';
import {storage, StorageKeys} from '@/lib/storage';
import {profileApi} from './api/profileApi';
import {REMINDER_UNREAD_KEY} from './reminders';

const readSeen = (): string[] => {
  try {
    const ids = JSON.parse(storage.getItem(StorageKeys.seenNotifications) ?? '[]');
    return Array.isArray(ids) ? ids.map(String) : [];
  } catch {
    return [];
  }
};

// how often the badge asks the server for new reminders while the app is open
export const REMINDER_POLL_MS = 60_000;

// Notifications the admin published (GET /announcements) and how many the user has not opened yet
// ("seen" is kept on this device), plus the unread schedule reminders of the account
// (GET /notifications/unread-count, kept on the server). `unread` is the number on the bell badge.
export const useNotifications = () => {
  const client = useQueryClient();
  const query = useQuery({queryKey: ['notifications'], queryFn: profileApi.notifications});
  const seen = useQuery({queryKey: ['notifications', 'seen'], queryFn: readSeen, staleTime: Infinity});
  const reminders = useQuery({
    queryKey: REMINDER_UNREAD_KEY,
    queryFn: profileApi.reminderUnread,
    refetchInterval: REMINDER_POLL_MS,
  });

  const items = query.data ?? [];
  const seenIds = seen.data ?? [];
  const unreadAnnouncements = items.filter(item => !seenIds.includes(String(item.id))).length;
  const unreadReminders = reminders.data ?? 0;

  const markAllSeen = () => {
    const ids = [...new Set([...seenIds, ...items.map(item => String(item.id))])];
    storage.setItem(StorageKeys.seenNotifications, JSON.stringify(ids));
    client.setQueryData(['notifications', 'seen'], ids);
  };

  return {...query, items, unread: unreadAnnouncements + unreadReminders, unreadReminders, markAllSeen};
};
