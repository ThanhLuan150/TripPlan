import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {ScrollView, StyleSheet, Switch, Text, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {useQueryClient} from '@tanstack/react-query';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {reminderApi} from '../api';
import {BackHeader, Loading} from '../components';
import DropdownInput from '../components/DropdownInput';
import EmptyState from '../components/EmptyState';
import {queryKeys, useReminderSettings} from '../hooks/queries';
import {useApiMutation} from '../hooks/useApiMutation';
import {alert} from '../lib/alert';
import {errorText} from '../lib/apiClient';
import {
  deviceTimezone,
  ReminderSettings as Settings,
  ReminderSettingsChange,
  ReminderSettingsState,
  TIME_OPTIONS,
  timezoneOptions,
} from '../lib/reminders';
import {colors, radius, shadow} from '../lib/theme';

const merge = (current: Settings, changes: ReminderSettingsChange): Settings => ({
  ...current,
  ...(changes.timezone ? {timezone: changes.timezone} : {}),
  ...(changes.tripTime ? {tripTime: changes.tripTime} : {}),
  tripStart: {...current.tripStart, ...changes.tripStart},
  tripEnd: {...current.tripEnd, ...changes.tripEnd},
  daily: {...current.daily, ...changes.daily},
});

type Field = 'tripStartDays' | 'tripEndDays' | 'dailyTime' | 'tripTime' | 'timezone';

// Which schedule reminders the account gets, how long before, at what time and in which time zone.
// Every change is saved at once; a switch goes back if the server refuses.
export default function ReminderSettings() {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  const qc = useQueryClient();
  const query = useReminderSettings();
  const [open, setOpen] = useState<Field | null>(null);
  const state = query.data;
  // an account that never saved shows (and, on its first save, stores) the time zone of this device
  const settings: Settings | undefined =
    state &&
    (state.configured
      ? state.settings
      : {...state.settings, timezone: deviceTimezone()});

  const save = useApiMutation(
    (changes: ReminderSettingsChange) =>
      reminderApi.saveSettings(
        state?.configured ? changes : {timezone: deviceTimezone(), ...changes},
      ),
    {
      onMutate: async changes => {
        await qc.cancelQueries({queryKey: queryKeys.reminderSettings});
        const previous = qc.getQueryData<ReminderSettingsState>(
          queryKeys.reminderSettings,
        );
        if (previous && settings) {
          qc.setQueryData(queryKeys.reminderSettings, {
            ...previous,
            settings: merge(settings, changes),
          });
        }
        return {previous};
      },
      onSuccess: data => {
        qc.setQueryData(queryKeys.reminderSettings, {
          settings: data.settings,
          configured: data.configured,
          maxDaysBefore: data.maxDaysBefore,
        });
        alert.success(t('common.success'), t('profile.reminderSettings.saved'));
      },
      onError: (error, _changes, context: any) => {
        if (context?.previous) {
          qc.setQueryData(queryKeys.reminderSettings, context.previous);
        }
        alert.error(
          t('common.failed'),
          errorText(error) || t('profile.reminderSettings.saveFailed'),
        );
      },
    },
  );

  const daysLabel = (n: number) =>
    n === 0
      ? t('profile.reminderSettings.onTheDay')
      : t('profile.reminderSettings.daysOption', {count: n});
  const toggle = (field: Field) => setOpen(open === field ? null : field);

  const dayReminder = (key: 'tripStart' | 'tripEnd', icon: string) => {
    const title = t(`profile.reminderSettings.${key}.title`);
    const value = settings![key];
    const field = `${key}Days` as Field;
    const labels = Array.from({length: state!.maxDaysBefore + 1}, (_, n) =>
      daysLabel(n),
    );
    return (
      <View key={key} style={styles.block}>
        <View style={styles.row}>
          <Ionicons name={icon} size={22} color={colors.faint} />
          <View style={styles.texts}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.text}>
              {t(`profile.reminderSettings.${key}.text`)}
            </Text>
          </View>
          <Switch
            accessibilityLabel={title}
            value={value.enabled}
            onValueChange={enabled => save.mutate({[key]: {enabled}})}
            trackColor={{true: colors.primary}}
          />
        </View>
        {value.enabled && (
          <View style={styles.field}>
            <Text style={styles.label}>
              {t('profile.reminderSettings.daysBefore')}
            </Text>
            <DropdownInput
              icon="alarm-outline"
              value={daysLabel(value.daysBefore)}
              placeholder={t('profile.reminderSettings.daysBefore')}
              editable={false}
              open={open === field}
              options={labels}
              onToggle={() => toggle(field)}
              onPick={label => {
                setOpen(null);
                save.mutate({[key]: {daysBefore: labels.indexOf(label)}});
              }}
            />
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <BackHeader
        title={t('profile.reminderSettings.title')}
        onBack={() => navigation.goBack()}
      />
      {query.isLoading ? (
        <Loading />
      ) : !settings || !state ? (
        <EmptyState
          icon="notifications-off-outline"
          text={t('profile.reminderSettings.loadFailed')}
        />
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled">
          <Text style={styles.intro}>{t('profile.reminderSettings.intro')}</Text>

          <View style={[styles.card, shadow]}>
            {dayReminder('tripStart', 'alarm-outline')}
            {dayReminder('tripEnd', 'flag-outline')}
            <View style={styles.block}>
              <View style={styles.row}>
                <Ionicons name="calendar-outline" size={22} color={colors.faint} />
                <View style={styles.texts}>
                  <Text style={styles.title}>
                    {t('profile.reminderSettings.daily.title')}
                  </Text>
                  <Text style={styles.text}>
                    {t('profile.reminderSettings.daily.text')}
                  </Text>
                </View>
                <Switch
                  accessibilityLabel={t('profile.reminderSettings.daily.title')}
                  value={settings.daily.enabled}
                  onValueChange={enabled => save.mutate({daily: {enabled}})}
                  trackColor={{true: colors.primary}}
                />
              </View>
              {settings.daily.enabled && (
                <View style={styles.field}>
                  <Text style={styles.label}>
                    {t('profile.reminderSettings.dailyTime')}
                  </Text>
                  <DropdownInput
                    icon="time-outline"
                    value={settings.daily.time}
                    placeholder={t('profile.reminderSettings.dailyTime')}
                    editable={false}
                    open={open === 'dailyTime'}
                    options={TIME_OPTIONS}
                    onToggle={() => toggle('dailyTime')}
                    onPick={time => {
                      setOpen(null);
                      save.mutate({daily: {time}});
                    }}
                  />
                </View>
              )}
            </View>
          </View>

          <View style={[styles.card, styles.block, shadow]}>
            <View style={styles.field}>
              <Text style={styles.label}>
                {t('profile.reminderSettings.tripTime')}
              </Text>
              <DropdownInput
                icon="time-outline"
                value={settings.tripTime}
                placeholder={t('profile.reminderSettings.tripTime')}
                editable={false}
                open={open === 'tripTime'}
                options={TIME_OPTIONS}
                onToggle={() => toggle('tripTime')}
                onPick={tripTime => {
                  setOpen(null);
                  save.mutate({tripTime});
                }}
              />
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>
                {t('profile.reminderSettings.timezone')}
              </Text>
              <DropdownInput
                icon="globe-outline"
                value={settings.timezone}
                placeholder={t('profile.reminderSettings.timezone')}
                editable={false}
                open={open === 'timezone'}
                options={timezoneOptions(settings.timezone)}
                onToggle={() => toggle('timezone')}
                onPick={timezone => {
                  setOpen(null);
                  save.mutate({timezone});
                }}
              />
            </View>
          </View>
          <Text style={styles.note}>{t('profile.reminderSettings.pushNote')}</Text>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: colors.surface},
  content: {padding: 16, paddingBottom: 40, gap: 12},
  intro: {color: colors.body, fontSize: 14, lineHeight: 20},
  card: {backgroundColor: '#fff', borderRadius: radius.lg, padding: 6},
  block: {padding: 10, gap: 10},
  row: {flexDirection: 'row', alignItems: 'center', gap: 12},
  texts: {flex: 1},
  title: {color: colors.text, fontSize: 15, fontWeight: '700'},
  text: {color: colors.body, fontSize: 13, marginTop: 2, lineHeight: 18},
  field: {gap: 6},
  label: {color: colors.faint, fontSize: 12, fontWeight: '700'},
  note: {color: colors.faint, fontSize: 12, lineHeight: 17},
});
