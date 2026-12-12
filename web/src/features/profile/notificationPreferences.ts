// Notification types a user can turn on or off (same types as the backend). "system" notices
// (maintenance, security, policy) are required: always sent, never switchable.
export const ANNOUNCEMENT_NOTIFICATION_TYPES = ['updates', 'tips', 'promotions'] as const;
// community activity (COMMUNITY-010): who liked, commented, replied, followed, mentioned me, or interacted with my content
export const ACTIVITY_NOTIFICATION_TYPES = ['likes', 'comments', 'replies', 'follows', 'mentions', 'interactions'] as const;
export const OPTIONAL_NOTIFICATION_TYPES = [...ANNOUNCEMENT_NOTIFICATION_TYPES, ...ACTIVITY_NOTIFICATION_TYPES] as const;
export const MANDATORY_NOTIFICATION_TYPES = ['system'] as const;

export type NotificationType = (typeof OPTIONAL_NOTIFICATION_TYPES)[number];
export type NotificationPreferences = Record<NotificationType, boolean>;

export interface NotificationPreferencesState {
  preferences: NotificationPreferences;
  mandatory: string[];
}

export const NOTIFICATION_PREFERENCES_KEY = ['notification-preferences'] as const;
