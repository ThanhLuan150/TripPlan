import type {TFunction} from 'i18next';

// Schedule reminders created by the server (NOTIFICATION-001): the history of the notification center
// and the settings. The server stores the facts (type + data); the text is built here in the user's language.
export type ReminderType = 'trip_start' | 'trip_end' | 'daily_itinerary';

export interface ReminderData {
  tripName?: string;
  location?: string;
  startDate?: string;
  endDate?: string;
  // days left when the reminder was created (0 = today)
  daysBefore?: number;
  // daily itinerary of ONE day
  date?: string;
  dayNumber?: number;
  title?: string;
  activities?: string[];
  activityCount?: number;
}

export interface ReminderNotification {
  id: string;
  type: ReminderType | null;
  tripId: string | null;
  tripDayId: string | null;
  data: ReminderData;
  isRead: boolean;
  createdAt: string | null;
  readAt: string | null;
}

export interface ReminderPage {
  items: ReminderNotification[];
  page: number;
  limit: number;
  total: number;
  unreadCount: number;
}

export interface ReminderSettings {
  timezone: string;
  tripTime: string;
  tripStart: {enabled: boolean; daysBefore: number};
  tripEnd: {enabled: boolean; daysBefore: number};
  daily: {enabled: boolean; time: string};
}

export interface ReminderSettingsState {
  settings: ReminderSettings;
  // false until the user saved the settings once
  configured: boolean;
  maxDaysBefore: number;
}

// what a save may send: only the fields that change
export type ReminderSettingsChange = {
  timezone?: string;
  tripTime?: string;
  tripStart?: Partial<ReminderSettings['tripStart']>;
  tripEnd?: Partial<ReminderSettings['tripEnd']>;
  daily?: Partial<ReminderSettings['daily']>;
};

export const REMINDER_SETTINGS_KEY = ['reminder-settings'] as const;
export const REMINDERS_KEY = ['notifications', 'reminders'] as const;
export const REMINDER_UNREAD_KEY = ['notifications', 'reminders', 'unread'] as const;
export const REMINDER_PAGE_SIZE = 20;

// The title and the text of a reminder, from its type and data.
export const reminderMessage = (
  t: TFunction,
  item: ReminderNotification,
  formatDate: (iso: string) => string,
): {title: string; body: string} => {
  const d = item.data ?? {};
  const base = {tripName: d.tripName ?? '', location: d.location ?? ''};
  if (item.type === 'trip_start' || item.type === 'trip_end') {
    const prefix = item.type === 'trip_start' ? 'profile.reminders.tripStart' : 'profile.reminders.tripEnd';
    const days = d.daysBefore ?? 0;
    const iso = item.type === 'trip_start' ? d.startDate : d.endDate;
    const date = iso ? formatDate(iso) : '';
    const key = days <= 0 ? 'today' : days === 1 ? 'tomorrow' : 'inDays';
    return {title: t(`${prefix}.title`), body: t(`${prefix}.${key}`, {...base, count: days, date})};
  }
  if (item.type === 'daily_itinerary') {
    const activities = d.activities ?? [];
    const line = t('profile.reminders.daily.body', {day: d.dayNumber ?? '', title: d.title ?? ''});
    const rest = activities.length
      ? t('profile.reminders.daily.activities', {list: activities.join(', ')})
      : t('profile.reminders.daily.noActivities');
    return {title: t('profile.reminders.daily.title', base), body: `${line}. ${rest}`};
  }
  return {title: d.title ?? d.tripName ?? '', body: ''};
};

// Times of the day offered in the settings: every 30 minutes
export const TIME_OPTIONS = Array.from({length: 48}, (_, i) => {
  const hours = String(Math.floor(i / 2)).padStart(2, '0');
  return `${hours}:${i % 2 ? '30' : '00'}`;
});

// Common time zones (the device's own is always added to the list)
export const COMMON_TIMEZONES = [
  'Asia/Ho_Chi_Minh',
  'Asia/Bangkok',
  'Asia/Singapore',
  'Asia/Shanghai',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Asia/Kolkata',
  'Asia/Dubai',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Moscow',
  'Africa/Cairo',
  'Australia/Sydney',
  'Pacific/Auckland',
  'America/Sao_Paulo',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Pacific/Honolulu',
  'UTC',
];

export const deviceTimezone = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
};

export const timezoneOptions = (current: string): string[] =>
  [...new Set([current, deviceTimezone(), ...COMMON_TIMEZONES])].filter(Boolean);
