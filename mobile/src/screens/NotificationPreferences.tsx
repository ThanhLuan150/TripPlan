import {useTranslation} from 'react-i18next';
import {
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {useQueryClient} from '@tanstack/react-query';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {
  NotificationPreferences as Preferences,
  NotificationPreferencesState,
  NotificationType,
  ACTIVITY_NOTIFICATION_TYPES,
  ANNOUNCEMENT_NOTIFICATION_TYPES,
  profileApi,
} from '../api';
import {BackHeader, Loading} from '../components';
import EmptyState from '../components/EmptyState';
import {queryKeys, useNotificationPreferences} from '../hooks/queries';
import {useApiMutation} from '../hooks/useApiMutation';
import {alert} from '../lib/alert';
import {errorText} from '../lib/apiClient';
import {colors, radius, shadow} from '../lib/theme';

// Which notifications the user wants. Each optional type is a switch saved at once; the required
// system notices are shown as always on and cannot be changed.
export default function NotificationPreferences() {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  const qc = useQueryClient();
  const query = useNotificationPreferences();
  const preferences = query.data?.preferences;

  const save = useApiMutation(
    (changes: Partial<Preferences>) =>
      profileApi.saveNotificationPreferences(changes),
    {
      // the switch moves at once; it goes back if the server refuses
      onMutate: async changes => {
        await qc.cancelQueries({queryKey: queryKeys.notificationPreferences});
        const previous = qc.getQueryData<NotificationPreferencesState>(
          queryKeys.notificationPreferences,
        );
        if (previous) {
          qc.setQueryData(queryKeys.notificationPreferences, {
            ...previous,
            preferences: {...previous.preferences, ...changes},
          });
        }
        return {previous};
      },
      onSuccess: data => {
        qc.setQueryData(queryKeys.notificationPreferences, {
          preferences: data.preferences,
          mandatory: data.mandatory,
        });
        alert.success(
          t('common.success'),
          t('profile.notificationPreferences.saved'),
        );
      },
      onError: (error, _changes, context: any) => {
        if (context?.previous) {
          qc.setQueryData(queryKeys.notificationPreferences, context.previous);
        }
        alert.error(
          t('common.failed'),
          errorText(error) || t('profile.notificationPreferences.saveFailed'),
        );
      },
    },
  );

  const toggle = (type: NotificationType, value: boolean) =>
    save.mutate({[type]: value});

  return (
    <View style={styles.container}>
      <BackHeader
        title={t('profile.notificationPreferences.title')}
        onBack={() => navigation.goBack()}
      />
      {query.isLoading ? (
        <Loading />
      ) : !preferences ? (
        <EmptyState
          icon="notifications-off-outline"
          text={t('profile.notificationPreferences.loadFailed')}
        />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.intro}>
            {t('profile.notificationPreferences.intro')}
          </Text>
          <TouchableOpacity
            style={[styles.link, shadow]}
            onPress={() => navigation.navigate('ReminderSettings')}>
            <Ionicons name="alarm-outline" size={20} color={colors.body} />
            <Text style={styles.linkText}>
              {t('profile.reminderSettings.link')}
            </Text>
            <Ionicons name="chevron-forward" size={18} color={colors.faint} />
          </TouchableOpacity>

          {[
            {key: 'optional', types: ANNOUNCEMENT_NOTIFICATION_TYPES},
            {key: 'activity', types: ACTIVITY_NOTIFICATION_TYPES},
          ].map(group => (
            <View key={group.key} style={styles.group}>
              <Text style={styles.section}>
                {t(`profile.notificationPreferences.${group.key}`)}
              </Text>
              <View style={[styles.card, shadow]}>
                {group.types.map(type => (
                  <View key={type} style={styles.row}>
                    <View style={styles.texts}>
                      <Text style={styles.title}>
                        {t(`profile.notificationPreferences.types.${type}.title`)}
                      </Text>
                      <Text style={styles.text}>
                        {t(`profile.notificationPreferences.types.${type}.text`)}
                      </Text>
                    </View>
                    <Switch
                      accessibilityLabel={t(
                        `profile.notificationPreferences.types.${type}.title`,
                      )}
                      value={preferences[type]}
                      onValueChange={value => toggle(type, value)}
                      trackColor={{true: colors.primary}}
                    />
                  </View>
                ))}
              </View>
            </View>
          ))}

          <Text style={styles.section}>
            {t('profile.notificationPreferences.required')}
          </Text>
          <View style={[styles.card, shadow]}>
            <View style={styles.row}>
              <Ionicons name="lock-closed-outline" size={20} color={colors.faint} />
              <View style={styles.texts}>
                <Text style={styles.title}>
                  {t('profile.notificationPreferences.types.system.title')}
                </Text>
                <Text style={styles.text}>
                  {t('profile.notificationPreferences.requiredText')}
                </Text>
              </View>
              <Text style={styles.badge}>
                {t('profile.notificationPreferences.alwaysOn')}
              </Text>
            </View>
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: colors.surface},
  content: {padding: 16, paddingBottom: 40, gap: 12},
  group: {gap: 12},
  intro: {color: colors.body, fontSize: 14, lineHeight: 20},
  section: {
    color: colors.faint,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginTop: 4,
  },
  card: {backgroundColor: '#fff', borderRadius: radius.lg, padding: 6},
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#fff',
    borderRadius: radius.lg,
    padding: 14,
  },
  linkText: {flex: 1, color: colors.text, fontSize: 15, fontWeight: '600'},
  row: {flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10},
  texts: {flex: 1},
  title: {color: colors.text, fontSize: 15, fontWeight: '700'},
  text: {color: colors.body, fontSize: 13, marginTop: 2, lineHeight: 18},
  badge: {
    color: colors.body,
    fontSize: 12,
    fontWeight: '600',
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
});
