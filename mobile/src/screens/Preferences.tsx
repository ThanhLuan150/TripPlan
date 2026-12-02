import {useEffect, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {useNavigation, useRoute} from '@react-navigation/native';
import {useQueryClient} from '@tanstack/react-query';
import {
  MAX_PREFERENCE_NOTES,
  PREFERENCE_GROUPS,
  PREFERENCE_LABEL_KEYS,
  PREFERENCE_OPTIONS,
  PreferenceGroup,
  PreferenceSelection,
  hasSelection,
  profileApi,
  selectionOf,
} from '../api';
import {BackHeader, Button, ConfirmModal, ErrorText} from '../components';
import {queryKeys, usePreferences} from '../hooks/queries';
import {useApiMutation} from '../hooks/useApiMutation';
import {alert} from '../lib/alert';
import {colors, radius, shadow} from '../lib/theme';

// i18n key of the problem with the form, or null when it can be saved
export const preferencesErrorKey = (
  selection: PreferenceSelection,
  notes: string,
) => {
  if (notes.trim().length > MAX_PREFERENCE_NOTES) {
    return 'profile.preferences.errors.notesLong';
  }
  if (!hasSelection(selection) && !notes.trim()) {
    return 'profile.preferences.errors.empty';
  }
  return null;
};

// The user's travel preferences: pick the kinds of trip, food, activities and places they like, add a
// short note, save, delete all, or skip the step. They are optional: the AI works without them and
// only uses them to personalize its answers.
export default function Preferences() {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  // first-time setup after sign-in: saving or skipping closes the screen
  const setup = !!useRoute<any>().params?.setup;
  const qc = useQueryClient();
  const query = usePreferences();
  const stored = query.data;
  const [selection, setSelection] = useState<PreferenceSelection>(selectionOf());
  const [notes, setNotes] = useState('');
  const [touched, setTouched] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const hasStored = !!stored && (hasSelection(selectionOf(stored)) || !!stored.notes);
  const errorKey = touched ? preferencesErrorKey(selection, notes) : null;

  // the form starts from what is stored
  useEffect(() => {
    if (stored) {
      setSelection(selectionOf(stored));
      setNotes(stored.notes);
    }
  }, [stored]);

  const done = (preferences: unknown, messageKey: string) => {
    qc.setQueryData(queryKeys.preferences, preferences);
    setTouched(false);
    alert.success(t('common.success'), t(messageKey));
    if (setup && messageKey === 'profile.preferences.saved') {
      navigation.goBack();
    }
  };
  const save = useApiMutation(
    () => profileApi.savePreferences({...selection, notes: notes.trim()}),
    {onSuccess: data => done(data.preferences, 'profile.preferences.saved')},
  );
  const remove = useApiMutation(profileApi.deletePreferences, {
    onSuccess: data => {
      setConfirmDelete(false);
      done(data.preferences, 'profile.preferences.deleted');
    },
    onError: () => setConfirmDelete(false),
  });

  const skip = useApiMutation(profileApi.skipPreferences, {
    onSuccess: data => {
      qc.setQueryData(queryKeys.preferences, data.preferences);
      navigation.goBack();
    },
  });

  const toggle = (group: PreferenceGroup, key: string) =>
    setSelection(current => ({
      ...current,
      [group]: current[group].includes(key)
        ? current[group].filter(item => item !== key)
        : [...current[group], key],
    }));
  const submit = () => {
    setTouched(true);
    if (!preferencesErrorKey(selection, notes)) {
      save.mutate();
    }
  };

  return (
    <View style={styles.container}>
      <BackHeader
        title={t('profile.preferences.title')}
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <View style={[styles.card, shadow]}>
          <Text style={styles.intro}>
            {t(setup ? 'profile.preferences.setupIntro' : 'profile.preferences.intro')}
          </Text>

          {query.isLoading && (
            <Text style={styles.info}>{t('common.loading')}</Text>
          )}
          {query.isError && (
            <TouchableOpacity onPress={() => query.refetch()}>
              <Text style={styles.errorLine}>
                {t('profile.preferences.loadFailed')} {t('common.retry')}
              </Text>
            </TouchableOpacity>
          )}

          {!query.isLoading && !query.isError && (
            <>
              {PREFERENCE_GROUPS.map(group => (
                <View key={group}>
                  <Text style={styles.label}>
                    {t(`profile.preferences.groups.${group}`)}
                  </Text>
                  <View style={styles.chips}>
                    {PREFERENCE_OPTIONS[group].map(key => {
                      const on = selection[group].includes(key);
                      return (
                        <TouchableOpacity
                          key={key}
                          accessibilityState={{selected: on}}
                          style={[styles.chip, on && styles.chipOn]}
                          onPress={() => toggle(group, key)}>
                          <Text style={[styles.chipText, on && styles.chipTextOn]}>
                            {t(`profile.preferences.${PREFERENCE_LABEL_KEYS[group]}.${key}`)}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              ))}

              <Text style={styles.label}>{t('profile.preferences.notes')}</Text>
              <TextInput
                style={styles.input}
                multiline
                value={notes}
                placeholder={t('profile.preferences.notesPlaceholder')}
                placeholderTextColor={colors.faint}
                onChangeText={setNotes}
                onBlur={() => setTouched(true)}
              />
              <Text style={styles.count}>
                {notes.trim().length}/{MAX_PREFERENCE_NOTES}
              </Text>
              <ErrorText message={errorKey ? t(errorKey) : save.errorMessage} />

              <Button
                title={save.isPending ? t('profile.saving') : t('profile.save')}
                onPress={submit}
                loading={save.isPending}
              />
              {!hasStored && (
                <Button
                  title={t('profile.preferences.skip')}
                  variant="outline"
                  onPress={() => skip.mutate()}
                  loading={skip.isPending}
                  style={styles.delete}
                />
              )}
              <ErrorText message={skip.errorMessage} />
              {hasStored && (
                <Button
                  title={t('profile.preferences.delete')}
                  variant="outline"
                  onPress={() => setConfirmDelete(true)}
                  style={styles.delete}
                />
              )}
              <ErrorText message={remove.errorMessage} />
            </>
          )}
        </View>
      </ScrollView>

      <ConfirmModal
        visible={confirmDelete}
        title={t('profile.preferences.deleteTitle')}
        confirmText={t('common.delete')}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => remove.mutate()}>
        <Text style={styles.info}>{t('profile.preferences.deleteText')}</Text>
      </ConfirmModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: colors.surface},
  content: {padding: 16, paddingBottom: 40},
  card: {
    backgroundColor: '#fff',
    borderRadius: radius.lg,
    padding: 16,
    gap: 10,
  },
  intro: {color: colors.body, fontSize: 14, lineHeight: 20},
  info: {color: colors.muted, fontSize: 14},
  errorLine: {color: colors.error, fontSize: 14},
  label: {color: colors.text, fontWeight: '700', fontSize: 14, marginTop: 6},
  chips: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#fff',
  },
  chipOn: {backgroundColor: colors.primary, borderColor: colors.primary},
  chipText: {color: colors.body, fontWeight: '600', fontSize: 14},
  chipTextOn: {color: '#fff'},
  input: {
    minHeight: 90,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: 12,
    color: colors.text,
    textAlignVertical: 'top',
  },
  count: {color: colors.faint, fontSize: 12, textAlign: 'right'},
  delete: {marginTop: 4},
});
