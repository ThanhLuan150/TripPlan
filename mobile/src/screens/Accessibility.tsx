import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View} from 'react-native';
import {useNavigation, useRoute} from '@react-navigation/native';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {accessibilityApi, PlaceSummary} from '../api';
import {BackPill} from '../components';
import {Card, Disclaimer} from '../components/AccessibilityParts';
import {Button} from '../components/DisruptionParts';
import DropdownInput from '../components/DropdownInput';
import {queryKeys} from '../hooks/queries';
import {useApiMutation} from '../hooks/useApiMutation';
import {accessibilityError, useCategories, useCategoryLabel} from '../lib/accessibility';
import {alert} from '../lib/alert';
import {provices} from '../lib/provinces';
import {removeVietnameseTones} from '../lib/text';
import {colors, radius, shadow} from '../lib/theme';

const MAX_COMPARE = 4;
const plain = (value: string) => removeVietnameseTones(value.toLowerCase());

// AI-011: check a place, and browse places by what is recorded about them.
export default function Accessibility() {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  const params = (useRoute<any>().params ?? {}) as {name?: string; province?: string};
  const client = useQueryClient();
  const label = useCategoryLabel();
  const categories = useCategories();
  const preferences = useQuery({queryKey: queryKeys.accessibilityPreferences, queryFn: accessibilityApi.preferences});
  const [name, setName] = useState(params.name ?? '');
  const [province, setProvince] = useState(params.province ?? '');
  const [provinceOpen, setProvinceOpen] = useState(false);
  const [q, setQ] = useState('');
  const [features, setFeatures] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  // a half typed province does not filter the list
  const filterProvince = provices.includes(province) ? province : undefined;
  const places = useQuery({
    queryKey: queryKeys.accessibilityPlaces(q.trim(), filterProvince ?? '', features.join(',')),
    queryFn: () => accessibilityApi.places({q: q.trim() || undefined, province: filterProvince, features: features.join(',') || undefined}),
  });
  const assess = useApiMutation((input: {name: string; province?: string}) => accessibilityApi.assess(input), {
    onSuccess: result => {
      client.setQueryData(queryKeys.accessibilityAssessment(result.id), result);
      navigation.navigate('AccessibilityResult', {id: result.id});
    },
    onError: e => {
      const {key, params: values} = accessibilityError(e);
      alert.error(t(key, {...values}));
    },
  });

  const chosen = preferences.data ? [...preferences.data.requirements.map(key => label(key)), ...preferences.data.customRequirements] : [];
  const named = (place: PlaceSummary, key: string) =>
    place.unverified.includes(key) ? t('accessibility.places.unverifiedMark', {name: label(key)}) : label(key);
  const toggle = (list: string[], value: string) => (list.includes(value) ? list.filter(item => item !== value) : [...list, value]);
  const submit = () => {
    if (name.trim() && !assess.isPending) {
      assess.mutate({name: name.trim(), province: province.trim() || undefined});
    }
  };

  return (
    <View style={styles.screen}>
      <BackPill onPress={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{t('accessibility.title')}</Text>
        <Disclaimer />

        <Card title={t('accessibility.needs.title')}>
          <Text style={chosen.length ? styles.text : styles.muted}>{chosen.length ? chosen.join(' · ') : t('accessibility.needs.none')}</Text>
          <Button outline label={t('accessibility.needs.edit')} onPress={() => navigation.navigate('AccessibilityPreferences')} />
        </Card>

        <Card title={t('accessibility.check.title')}>
          <TextInput
            style={styles.input}
            maxLength={200}
            accessibilityLabel={t('accessibility.check.name')}
            placeholder={t('accessibility.check.name')}
            placeholderTextColor={colors.faint}
            value={name}
            onChangeText={setName}
            onSubmitEditing={submit}
          />
          <DropdownInput
            icon="location-outline"
            value={province}
            placeholder={t('accessibility.check.province')}
            open={provinceOpen}
            options={provinceOpen ? provices.filter(item => plain(item).includes(plain(province))).slice(0, 6) : []}
            onChangeText={text => {
              setProvince(text);
              setProvinceOpen(true);
            }}
            onToggle={() => setProvinceOpen(!provinceOpen)}
            onPick={option => {
              setProvince(option);
              setProvinceOpen(false);
            }}
          />
          <Button
            label={t(assess.isPending ? 'accessibility.check.checking' : 'accessibility.check.submit')}
            busy={assess.isPending}
            disabled={!name.trim() || assess.isPending}
            onPress={submit}
          />
        </Card>

        <Text style={styles.heading}>{t('accessibility.places.title')}</Text>
        <TextInput
          style={styles.input}
          maxLength={100}
          accessibilityLabel={t('accessibility.places.search')}
          placeholder={t('accessibility.places.search')}
          placeholderTextColor={colors.faint}
          value={q}
          onChangeText={setQ}
        />
        <Text style={styles.muted}>{t('accessibility.places.filters')}</Text>
        <View style={styles.chips}>
          {categories.data?.map(category => {
            const on = features.includes(category.key);
            const text = label(category.key);
            return (
              <TouchableOpacity
                key={category.key}
                accessibilityRole="checkbox"
                accessibilityLabel={text}
                accessibilityState={{checked: on}}
                style={[styles.chip, on && styles.chipOn]}
                onPress={() => setFeatures(toggle(features, category.key))}>
                <Text style={styles.text}>{text}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {places.isError && (
          <>
            <Text style={styles.muted}>{t(accessibilityError(places.error).key)}</Text>
            <Button outline label={t('accessibility.retry')} onPress={() => places.refetch()} />
          </>
        )}
        {places.data?.length === 0 && <Text style={styles.muted}>{t('accessibility.places.empty')}</Text>}
        {places.data?.map(place => {
          const on = selected.includes(place.id);
          return (
            <View key={place.id} style={[styles.place, shadow]}>
              <TouchableOpacity
                accessibilityRole="checkbox"
                accessibilityLabel={t('accessibility.places.select', {name: place.name})}
                accessibilityState={{checked: on}}
                disabled={!on && selected.length >= MAX_COMPARE}
                style={styles.check}
                onPress={() => setSelected(toggle(selected, place.id))}>
                <Ionicons name={on ? 'checkbox' : 'square-outline'} size={22} color={on ? colors.primary : colors.faint} />
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={place.name}
                style={styles.flex}
                onPress={() => navigation.navigate('AccessibilityPlace', {id: place.id})}>
                <Text style={styles.name}>{place.name}</Text>
                <Text style={styles.muted}>
                  {place.province} · {t(place.verified ? 'accessibility.places.verified' : 'accessibility.places.unverified')}
                </Text>
                <Text style={styles.text}>
                  {[
                    ...place.features.map(key => named(place, key)),
                    ...place.barriers.map(key => t('accessibility.places.barrier', {name: named(place, key)})),
                  ].join(' · ')}
                </Text>
              </TouchableOpacity>
            </View>
          );
        })}
        <Button
          outline
          label={t('accessibility.places.compare', {count: selected.length})}
          disabled={selected.length < 2}
          onPress={() => navigation.navigate('AccessibilityCompare', {ids: selected})}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: colors.surface},
  content: {padding: 16, paddingTop: 96, paddingBottom: 40, gap: 10},
  title: {color: colors.text, fontSize: 22, fontWeight: '700'},
  heading: {color: colors.text, fontSize: 15, fontWeight: '700', marginTop: 8},
  muted: {color: colors.faint, fontSize: 12},
  text: {color: colors.body, fontSize: 13},
  input: {borderWidth: 1.5, borderColor: colors.border, borderRadius: 14, paddingHorizontal: 12, minHeight: 48, color: colors.text},
  chips: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  chip: {borderWidth: 1, borderColor: colors.border, borderRadius: 20, paddingHorizontal: 12, minHeight: 36, justifyContent: 'center'},
  chipOn: {borderColor: colors.primary, backgroundColor: '#ECFDF5'},
  place: {flexDirection: 'row', gap: 10, backgroundColor: '#fff', borderRadius: radius.lg, padding: 12},
  check: {minWidth: 32, minHeight: 40, justifyContent: 'center'},
  flex: {flex: 1},
  name: {color: colors.text, fontWeight: '700', fontSize: 15},
});
