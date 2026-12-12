import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {intlLocale} from '../i18n';
import {
  FlatList,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {useNavigation} from '@react-navigation/native';
import {useQueryClient} from '@tanstack/react-query';
import {reminderApi} from '../api';
import {BackHeader, Loading} from '../components';
import EmptyState from '../components/EmptyState';
import {queryKeys, useNotifications, useReminders} from '../hooks/queries';
import {useApiMutation} from '../hooks/useApiMutation';
import {alert} from '../lib/alert';
import {
  REMINDER_PAGE_SIZE,
  NotificationKind,
  notificationTarget,
  ReminderNotification,
  reminderMessage,
} from '../lib/reminders';
import {colors, radius, shadow} from '../lib/theme';

const ICONS: Record<NotificationKind, string> = {
  trip_start: 'alarm-outline',
  trip_end: 'flag-outline',
  daily_itinerary: 'calendar-outline',
  post_like: 'heart-outline',
  post_comment: 'chatbubble-outline',
  comment_reply: 'chatbubble-outline',
  comment_like: 'thumbs-up-outline',
  new_follower: 'person-add-outline',
  mention: 'at-outline',
  post_save: 'bookmark-outline',
  trip_invite: 'people-outline',
  trip_invite_accepted: 'people-outline',
  trip_invite_declined: 'people-outline',
};

// Notification center: what happened on the account (likes, comments, replies, follows, mentions) and its
// schedule reminders (read / unread, delete, open the post, the profile or the trip), then the announcements
// published by the admin.
export default function Notifications() {
  const {t, i18n} = useTranslation();
  const navigation = useNavigation<any>();
  const qc = useQueryClient();
  const list = useNotifications();
  const [limit, setLimit] = useState(REMINDER_PAGE_SIZE);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const reminders = useReminders(limit, unreadOnly);
  const items = reminders.data?.items ?? [];
  const unreadCount = reminders.data?.unreadCount ?? 0;
  const locale = intlLocale(i18n.language);
  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString(locale, {timeZone: 'UTC'});

  const refresh = () => {
    qc.invalidateQueries({queryKey: queryKeys.reminders});
  };
  const failed = () =>
    alert.error(t('common.failed'), t('profile.reminders.actionFailed'));
  const markRead = useApiMutation(reminderApi.markRead, {
    onSuccess: refresh,
    onError: failed,
  });
  const markUnread = useApiMutation(reminderApi.markUnread, {
    onSuccess: refresh,
    onError: failed,
  });
  const markAll = useApiMutation(reminderApi.markAllRead, {
    onSuccess: refresh,
    onError: failed,
  });
  const remove = useApiMutation(reminderApi.remove, {
    onSuccess: () => {
      refresh();
      alert.success(t('common.success'), t('profile.reminders.deleted'));
    },
    onError: failed,
  });
  const clear = useApiMutation(reminderApi.clear, {
    onSuccess: () => {
      refresh();
      alert.success(t('common.success'), t('profile.reminders.allDeleted'));
    },
    onError: failed,
  });

  // tapping a notification reads it and opens what it is about
  const open = (item: ReminderNotification) => {
    if (!item.isRead) {
      markRead.mutate(item.id);
    }
    const target = notificationTarget(item);
    if (target) {
      navigation.navigate(target.screen, target.params);
    }
  };
  const confirmClear = () =>
    alert.confirm({
      title: t('profile.reminders.deleteAllTitle'),
      message: t('profile.reminders.deleteAllText'),
      confirmText: t('profile.reminders.deleteAll'),
      destructive: true,
      onConfirm: () => clear.mutate(),
    });

  const header = (
    <View style={styles.header}>
      <TouchableOpacity
        style={[styles.settings, shadow]}
        onPress={() => navigation.navigate('NotificationPreferences')}>
        <Ionicons name="settings-outline" size={20} color={colors.body} />
        <Text style={styles.settingsText}>
          {t('profile.notificationPreferences.link')}
        </Text>
        <Ionicons name="chevron-forward" size={18} color={colors.faint} />
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.settings, shadow]}
        onPress={() => navigation.navigate('ReminderSettings')}>
        <Ionicons name="alarm-outline" size={20} color={colors.body} />
        <Text style={styles.settingsText}>
          {t('profile.reminders.settingsLink')}
        </Text>
        <Ionicons name="chevron-forward" size={18} color={colors.faint} />
      </TouchableOpacity>

      <View style={styles.sectionRow}>
        <Text style={styles.section}>{t('profile.reminders.title')}</Text>
        {unreadCount > 0 && (
          <Text style={styles.count}>{t('home.unread', {count: unreadCount})}</Text>
        )}
        <View style={styles.sectionActions}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityState={{selected: unreadOnly}}
            onPress={() => {
              setUnreadOnly(!unreadOnly);
              setLimit(REMINDER_PAGE_SIZE);
            }}>
            <Text style={[styles.link, !unreadOnly && styles.linkMuted]}>
              {t('profile.reminders.unreadOnly')}
            </Text>
          </TouchableOpacity>
          {unreadCount > 0 && (
            <TouchableOpacity onPress={() => markAll.mutate()}>
              <Text style={styles.link}>{t('profile.reminders.markAllRead')}</Text>
            </TouchableOpacity>
          )}
          {items.length > 0 && (
            <TouchableOpacity onPress={confirmClear}>
              <Text style={[styles.link, styles.danger]}>
                {t('profile.reminders.deleteAll')}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
      {reminders.isError && (
        <Text style={styles.error}>{t('profile.reminders.loadFailed')}</Text>
      )}
      {reminders.isSuccess && items.length === 0 && (
        <Text style={styles.empty}>
          {unreadOnly
            ? t('profile.reminders.emptyUnread')
            : t('profile.reminders.empty')}
        </Text>
      )}
      {items.map(item => {
        const {title, body} = reminderMessage(t as any, item, formatDate);
        return (
          <View
            key={item.id}
            style={[styles.card, shadow, !item.isRead && styles.unread]}>
            <TouchableOpacity
              style={styles.cardMain}
              accessibilityLabel={title}
              onPress={() => open(item)}>
              <View style={[styles.icon, !item.isRead && styles.iconOn]}>
                {item.actor?.image ? (
                  <Image
                    source={{uri: item.actor.image}}
                    style={styles.avatar}
                    accessibilityIgnoresInvertColors
                  />
                ) : (
                  <Ionicons
                    name={ICONS[item.type ?? 'trip_start'] ?? 'alarm-outline'}
                    size={22}
                    color={item.isRead ? colors.body : colors.primaryDark}
                  />
                )}
              </View>
              <View style={styles.texts}>
                <View style={styles.titleRow}>
                  <Text
                    style={[styles.title, item.isRead && styles.titleRead]}
                    numberOfLines={1}>
                    {title}
                  </Text>
                  {!item.isRead && <View style={styles.dot} />}
                </View>
                <Text style={styles.description}>{body}</Text>
                {!!item.createdAt && (
                  <Text style={styles.time}>
                    {new Date(item.createdAt).toLocaleString(locale)}
                  </Text>
                )}
              </View>
            </TouchableOpacity>
            <View style={styles.actions}>
              <TouchableOpacity
                onPress={() =>
                  item.isRead
                    ? markUnread.mutate(item.id)
                    : markRead.mutate(item.id)
                }>
                <Text style={styles.link}>
                  {item.isRead
                    ? t('profile.reminders.markUnread')
                    : t('profile.reminders.markRead')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityLabel={t('profile.reminders.delete')}
                onPress={() => remove.mutate(item.id)}>
                <Ionicons name="trash-outline" size={18} color={colors.faint} />
              </TouchableOpacity>
            </View>
          </View>
        );
      })}
      {!!reminders.data && reminders.data.total > items.length && (
        <TouchableOpacity
          style={styles.more}
          onPress={() => setLimit(limit + REMINDER_PAGE_SIZE)}>
          <Text style={styles.link}>{t('profile.reminders.loadMore')}</Text>
        </TouchableOpacity>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      <BackHeader
        title={t('profile.notificationsTitle')}
        onBack={() => navigation.goBack()}
      />
      {list.isLoading ? (
        <Loading />
      ) : (
        <FlatList
          contentContainerStyle={styles.list}
          data={list.data ?? []}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={header}
          keyExtractor={item => String(item.id)}
          ListEmptyComponent={
            <EmptyState
              icon="notifications-off-outline"
              text={
                list.isError
                  ? t('profile.notificationsFailed')
                  : t('profile.noNotifications')
              }
            />
          }
          renderItem={({item}) => (
            <View style={[styles.card, shadow]}>
              <Image
                source={require('../assets/images/Genz.png')}
                style={styles.image}
              />
              <View style={styles.texts}>
                <Text style={styles.title}>{item.title}</Text>
                <Text style={styles.description}>{item.message}</Text>
                {!!item.publishAt && (
                  <Text style={styles.time}>
                    {new Date(item.publishAt).toLocaleString(locale)}
                  </Text>
                )}
              </View>
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: colors.surface},
  list: {padding: 16, paddingBottom: 40, gap: 12},
  header: {gap: 12},
  settings: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#fff',
    borderRadius: radius.lg,
    padding: 14,
  },
  settingsText: {flex: 1, color: colors.text, fontSize: 15, fontWeight: '600'},
  sectionRow: {flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4},
  section: {
    color: colors.faint,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  count: {
    color: '#fff',
    backgroundColor: colors.error,
    fontSize: 11,
    fontWeight: '700',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  sectionActions: {flexDirection: 'row', gap: 14, marginLeft: 'auto'},
  link: {color: colors.primaryDark, fontSize: 13, fontWeight: '700'},
  linkMuted: {color: colors.body},
  avatar: {width: 44, height: 44, borderRadius: 22},
  danger: {color: colors.error},
  error: {color: colors.error, textAlign: 'center', fontSize: 14},
  empty: {color: colors.body, textAlign: 'center', fontSize: 14, padding: 16},
  more: {alignItems: 'center', padding: 8},
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#fff',
    borderRadius: radius.lg,
    padding: 14,
  },
  unread: {borderWidth: 1, borderColor: colors.primary},
  cardMain: {flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12},
  icon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  iconOn: {backgroundColor: '#E6F7F5'},
  titleRow: {flexDirection: 'row', alignItems: 'center', gap: 6},
  dot: {width: 8, height: 8, borderRadius: 4, backgroundColor: colors.error},
  titleRead: {fontWeight: '500'},
  actions: {alignItems: 'flex-end', gap: 10},
  image: {width: 52, height: 52, borderRadius: 26},
  texts: {flex: 1},
  title: {color: colors.text, fontSize: 16, fontWeight: '700', flexShrink: 1},
  description: {color: colors.body, fontSize: 14, marginTop: 2, lineHeight: 20},
  time: {color: colors.faint, fontSize: 11, marginTop: 6},
});
