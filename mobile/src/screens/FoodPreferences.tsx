import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {foodApi, FoodPreferences as Preferences, PREFERENCE_TYPES, PreferenceType} from '../api';
import {BackPill, Loading} from '../components';
import {Button} from '../components/DisruptionParts';
import {Disclaimer} from '../components/FoodParts';
import {queryKeys} from '../hooks/queries';
import {useApiMutation} from '../hooks/useApiMutation';
import {alert} from '../lib/alert';
import {foodError} from '../lib/food';
import {colors} from '../lib/theme';

const MAX_EXCLUDED = 30;

// AI-010: what the person avoids.
export default function FoodPreferences() {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  const query = useQuery({queryKey: queryKeys.foodPreferences, queryFn: foodApi.preferences});

  if (query.isLoading) {
    return <Loading />;
  }

  return (
    <View style={styles.screen}>
      <BackPill onPress={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{t('food.preferences.title')}</Text>
        <Disclaimer />
        {query.data ? (
          <Form initial={query.data} />
        ) : (
          <>
            <Text style={styles.muted}>{t(foodError(query.error).key)}</Text>
            <Button outline label={t('food.retry')} onPress={() => query.refetch()} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Form({initial}: {initial: Preferences}) {
  const {t} = useTranslation();
  const client = useQueryClient();
  const [types, setTypes] = useState<PreferenceType[]>(initial.preferenceType);
  const [excluded, setExcluded] = useState(initial.excludedIngredients);
  const [draft, setDraft] = useState('');
  const save = useApiMutation((input: Preferences) => foodApi.savePreferences(input), {
    onSuccess: () => {
      alert.success(t('food.preferences.saved'));
      client.invalidateQueries({queryKey: queryKeys.food});
    },
    onError: e => alert.error(t(foodError(e).key)),
  });

  const add = () => {
    const value = draft.trim();
    if (value && excluded.length < MAX_EXCLUDED && !excluded.some(item => item.toLowerCase() === value.toLowerCase())) {
      setExcluded([...excluded, value]);
    }
    setDraft('');
  };

  return (
    <View style={styles.form}>
      <Text style={styles.label}>{t('food.preferences.diet')}</Text>
      {PREFERENCE_TYPES.map(type => {
        const on = types.includes(type);
        const name = t(`food.preferences.types.${type}`);
        return (
          <TouchableOpacity
            key={type}
            accessibilityRole="checkbox"
            accessibilityLabel={name}
            accessibilityState={{checked: on}}
            style={styles.check}
            onPress={() => setTypes(on ? types.filter(item => item !== type) : [...types, type])}>
            <Ionicons name={on ? 'checkbox' : 'square-outline'} size={20} color={on ? colors.primary : colors.faint} />
            <Text style={styles.text}>{name}</Text>
          </TouchableOpacity>
        );
      })}
      <Text style={styles.label}>{t('food.preferences.excluded')}</Text>
      <TextInput
        style={styles.input}
        maxLength={40}
        accessibilityLabel={t('food.preferences.excluded')}
        placeholder={t('food.preferences.excludedPlaceholder')}
        placeholderTextColor={colors.faint}
        value={draft}
        onChangeText={setDraft}
        onSubmitEditing={add}
      />
      <Button outline label={t('food.preferences.add')} onPress={add} />
      <View style={styles.chips}>
        {excluded.map(item => (
          <TouchableOpacity
            key={item}
            accessibilityRole="button"
            accessibilityLabel={t('food.preferences.remove', {name: item})}
            style={styles.chip}
            onPress={() => setExcluded(excluded.filter(other => other !== item))}>
            <Text style={styles.text}>{item}</Text>
            <Ionicons name="close" size={14} color={colors.text} />
          </TouchableOpacity>
        ))}
      </View>
      <Button
        label={t(save.isPending ? 'food.preferences.saving' : 'food.preferences.save')}
        busy={save.isPending}
        disabled={save.isPending}
        onPress={() => save.mutate({preferenceType: types, excludedIngredients: excluded})}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: colors.surface},
  content: {padding: 16, paddingTop: 96, paddingBottom: 40, gap: 10},
  title: {color: colors.text, fontSize: 22, fontWeight: '700'},
  muted: {color: colors.faint, fontSize: 13},
  form: {gap: 8},
  label: {color: colors.text, fontWeight: '700', marginTop: 8},
  check: {flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40},
  text: {color: colors.text},
  input: {borderWidth: 1.5, borderColor: colors.border, borderRadius: 14, paddingHorizontal: 12, minHeight: 48, color: colors.text},
  chips: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  chip: {flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#F1F5F9', borderRadius: 20, paddingHorizontal: 12, minHeight: 36},
});
