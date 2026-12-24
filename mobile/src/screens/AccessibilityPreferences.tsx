import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {accessibilityApi, AccessibilityCategory, AccessibilityPreferences as Preferences} from '../api';
import {BackPill, Loading} from '../components';
import {Button} from '../components/DisruptionParts';
import {queryKeys} from '../hooks/queries';
import {useApiMutation} from '../hooks/useApiMutation';
import {accessibilityError, useCategories, useCategoryLabel} from '../lib/accessibility';
import {alert} from '../lib/alert';
import {colors} from '../lib/theme';

const MAX_CUSTOM = 5;

// AI-011: what the person needs. Private, and no diagnosis is asked.
export default function AccessibilityPreferences() {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  const preferences = useQuery({queryKey: queryKeys.accessibilityPreferences, queryFn: accessibilityApi.preferences});
  const categories = useCategories();

  if (preferences.isLoading || categories.isLoading) {
    return <Loading />;
  }

  return (
    <View style={styles.screen}>
      <BackPill onPress={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{t('accessibility.preferences.title')}</Text>
        <Text style={styles.privacy}>{t('accessibility.preferences.privacy')}</Text>
        {preferences.data && categories.data ? (
          <Form initial={preferences.data} categories={categories.data} />
        ) : (
          <>
            <Text style={styles.muted}>{t(accessibilityError(preferences.error ?? categories.error).key)}</Text>
            <Button
              outline
              label={t('accessibility.retry')}
              onPress={() => {
                preferences.refetch();
                categories.refetch();
              }}
            />
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Form({initial, categories}: {initial: Preferences; categories: AccessibilityCategory[]}) {
  const {t} = useTranslation();
  const client = useQueryClient();
  const label = useCategoryLabel();
  // one an admin has switched off since is dropped instead of being refused on save
  const [requirements, setRequirements] = useState(initial.requirements.filter(key => categories.some(c => c.key === key)));
  const [custom, setCustom] = useState(initial.customRequirements);
  const [draft, setDraft] = useState('');
  const save = useApiMutation((input: Preferences) => accessibilityApi.savePreferences(input), {
    onSuccess: () => {
      alert.success(t('accessibility.preferences.saved'));
      client.invalidateQueries({queryKey: queryKeys.accessibility});
    },
    onError: e => alert.error(t(accessibilityError(e).key)),
  });

  const add = () => {
    const value = draft.trim();
    if (value && custom.length < MAX_CUSTOM && !custom.some(item => item.toLowerCase() === value.toLowerCase())) {
      setCustom([...custom, value]);
    }
    setDraft('');
  };

  return (
    <View style={styles.form}>
      <Text style={styles.label}>{t('accessibility.preferences.requirements')}</Text>
      {categories.map(category => {
        const on = requirements.includes(category.key);
        const name = label(category.key);
        return (
          <TouchableOpacity
            key={category.key}
            accessibilityRole="checkbox"
            accessibilityLabel={name}
            accessibilityState={{checked: on}}
            style={styles.check}
            onPress={() => setRequirements(on ? requirements.filter(key => key !== category.key) : [...requirements, category.key])}>
            <Ionicons name={on ? 'checkbox' : 'square-outline'} size={20} color={on ? colors.primary : colors.faint} />
            <Text style={styles.text}>{name}</Text>
          </TouchableOpacity>
        );
      })}
      <Text style={styles.label}>{t('accessibility.preferences.custom')}</Text>
      <TextInput
        style={styles.input}
        maxLength={120}
        accessibilityLabel={t('accessibility.preferences.custom')}
        placeholder={t('accessibility.preferences.customPlaceholder')}
        placeholderTextColor={colors.faint}
        value={draft}
        onChangeText={setDraft}
        onSubmitEditing={add}
      />
      <Button outline label={t('accessibility.preferences.add')} disabled={custom.length >= MAX_CUSTOM} onPress={add} />
      <View style={styles.chips}>
        {custom.map(item => (
          <TouchableOpacity
            key={item}
            accessibilityRole="button"
            accessibilityLabel={t('accessibility.preferences.remove', {name: item})}
            style={styles.chip}
            onPress={() => setCustom(custom.filter(other => other !== item))}>
            <Text style={styles.text}>{item}</Text>
            <Ionicons name="close" size={14} color={colors.text} />
          </TouchableOpacity>
        ))}
      </View>
      <Button
        label={t(save.isPending ? 'accessibility.preferences.saving' : 'accessibility.preferences.save')}
        busy={save.isPending}
        disabled={save.isPending}
        onPress={() => save.mutate({requirements, customRequirements: custom})}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: colors.surface},
  content: {padding: 16, paddingTop: 96, paddingBottom: 40, gap: 10},
  title: {color: colors.text, fontSize: 22, fontWeight: '700'},
  privacy: {backgroundColor: '#E0F2FE', color: '#075985', borderRadius: 12, padding: 10, fontSize: 13},
  muted: {color: colors.faint, fontSize: 13},
  form: {gap: 8},
  label: {color: colors.text, fontWeight: '700', marginTop: 8},
  check: {flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40},
  text: {color: colors.text},
  input: {borderWidth: 1.5, borderColor: colors.border, borderRadius: 14, paddingHorizontal: 12, minHeight: 48, color: colors.text},
  chips: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  chip: {flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#F1F5F9', borderRadius: 20, paddingHorizontal: 12, minHeight: 36},
});
