import type {TFunction} from 'i18next';
import {routes} from '@/app/routes';

// Schedule reminders created by the server (NOTIFICATION-001): the history of the notification center
// and the settings. The server stores the facts (type + data); the text is built here in the user's language.
export type ReminderType = 'trip_start' | 'trip_end' | 'daily_itinerary';

// Community activity (COMMUNITY-010): somebody else did something on the user's account or posts. They share the
// notification center, the badge and the read / unread / delete endpoints with the reminders.
export const ACTIVITY_TYPES = [
  'post_like',
  'post_comment',
  'comment_reply',
  'comment_like',
  'new_follower',
  'mention',
  'post_save',
] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];
// TRIP-001: the owner of a trip invited the user as a member (always delivered)
// TRIP-002: the invited person accepted or declined (told to the owner)
export type SharingType = 'trip_invite' | 'trip_invite_accepted' | 'trip_invite_declined';
export type NotificationKind = ReminderType | ActivityType | SharingType;

export const isActivity = (type: string | null | undefined): type is ActivityType =>
  ACTIVITY_TYPES.includes(type as ActivityType);

// who did it (read live by the server); null when the account is gone
export interface NotificationActor {
  id: string;
  fullname: string;
  image: string;
}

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
  // activity: the post, the start of the comment, the reaction type
  postTitle?: string;
  snippet?: string;
  reaction?: string;
  // trip_invite: the role the user was given
  role?: 'view' | 'edit';
}

export interface ReminderNotification {
  id: string;
  type: NotificationKind | null;
  // for an activity, tripId is the post
  tripId: string | null;
  tripDayId: string | null;
  commentId?: string | null;
  actor?: NotificationActor | null;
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

// Where tapping a notification goes: the post (with the comment), the profile of the follower, or the trip.
export const notificationPath = (item: ReminderNotification): string | null => {
  if (item.type === 'trip_invite') {
    // the person is not a member yet: the invitation is answered on the invitations tab
    return routes.TripInvitations;
  }
  if (item.type === 'trip_invite_accepted' || item.type === 'trip_invite_declined') {
    return item.tripId ? routes.DetailTripScreen(item.tripId) : null;
  }
  if (item.type === 'new_follower') {
    return item.actor ? routes.UserProfile(item.actor.id) : null;
  }
  if (isActivity(item.type)) {
    if (!item.tripId) {
      return null;
    }
    return `${routes.PublicTrip(item.tripId)}${item.commentId ? `?comment=${item.commentId}` : ''}`;
  }
  if (item.tripId) {
    // a daily reminder opens that day of the trip
    return `${routes.DetailTripScreen(item.tripId)}${item.tripDayId ? `?day=${item.tripDayId}` : ''}`;
  }
  return null;
};

// The title and the text of a reminder, from its type and data.
export const reminderMessage = (
  t: TFunction,
  item: ReminderNotification,
  formatDate: (iso: string) => string,
): {title: string; body: string} => {
  const d = item.data ?? {};
  const base = {tripName: d.tripName ?? '', location: d.location ?? ''};
  if (item.type === 'trip_invite_accepted' || item.type === 'trip_invite_declined') {
    return {
      title: t(`profile.activity.${item.type}.title`, {
        name: item.actor?.fullname || t('profile.activity.someone'),
        trip: d.tripName ?? '',
      }),
      body: t(`trips.members.role.${d.role === 'edit' ? 'edit' : 'view'}`),
    };
  }
  if (item.type === 'trip_invite') {
    const name = item.actor?.fullname || t('profile.activity.someone');
    return {
      title: t('profile.activity.trip_invite.title', {
        name,
        trip: d.tripName ?? '',
      }),
      body: t(`trips.members.invitedAs.${d.role === 'edit' ? 'edit' : 'view'}`),
    };
  }
  if (isActivity(item.type)) {
    const name = item.actor?.fullname || t('profile.activity.someone');
    const title = t(`profile.activity.${item.type}.title`, {
      name,
      post: d.postTitle ?? '',
    });
    // what it is about: the start of the comment, else the post
    return {title, body: d.snippet ? `“${d.snippet}”` : (d.postTitle ?? '')};
  }
  if (item.type === 'trip_start' || item.type === 'trip_end') {
    const prefix = item.type === 'trip_start' ? 'profile.reminders.tripStart' : 'profile.reminders.tripEnd';
    const days = d.daysBefore ?? 0;
    const iso = item.type === 'trip_start' ? d.startDate : d.endDate;
    const date = iso ? formatDate(iso) : '';
    const key = days <= 0 ? 'today' : days === 1 ? 'tomorrow' : 'inDays';
    return {
      title: t(`${prefix}.title`),
      body: t(`${prefix}.${key}`, {...base, count: days, date}),
    };
  }
  if (item.type === 'daily_itinerary') {
    const activities = d.activities ?? [];
    const line = t('profile.reminders.daily.body', {
      day: d.dayNumber ?? '',
      title: d.title ?? '',
    });
    const rest = activities.length
      ? t('profile.reminders.daily.activities', {list: activities.join(', ')})
      : t('profile.reminders.daily.noActivities');
    return {
      title: t('profile.reminders.daily.title', base),
      body: `${line}. ${rest}`,
    };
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
