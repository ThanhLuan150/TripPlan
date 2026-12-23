import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {Image, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View} from 'react-native';
import {useNavigation, useRoute} from '@react-navigation/native';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {launchImageLibrary} from 'react-native-image-picker';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {DISRUPTION_CATEGORIES, DisruptionCategory, DisruptionReport, disruptionApi, tripsApi} from '../api';
import {BackPill, Loading} from '../components';
import {Button, Disclaimer} from '../components/DisruptionParts';
import DropdownInput from '../components/DropdownInput';
import FieldError from '../components/FieldError';
import {queryKeys} from '../hooks/queries';
import {useApiMutation} from '../hooks/useApiMutation';
import {alert} from '../lib/alert';
import {formatDate} from '../lib/date';
import {disruptionError} from '../lib/disruption';
import {colors, radius, shadow} from '../lib/theme';
import {uploadImage} from '../lib/upload';

const MAX_PHOTOS = 3;
const MAX_DELAY = 10080;

// AI-009: report a disruption of a trip and see what was reported before (the recovery history).
export default function TripDisruptions() {
  const {t, i18n} = useTranslation();
  const navigation = useNavigation<any>();
  const {id} = useRoute<any>().params as {id: string};
  const client = useQueryClient();
  const trip = useQuery({queryKey: queryKeys.trip(id), queryFn: () => tripsApi.get(id)});
  const list = useQuery({queryKey: queryKeys.disruptions(id), queryFn: () => disruptionApi.list(id)});

  const [category, setCategory] = useState<DisruptionCategory>('flight');
  const [custom, setCustom] = useState('');
  const [date, setDate] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [description, setDescription] = useState('');
  const [delay, setDelay] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [open, setOpen] = useState<'category' | 'day' | null>(null);
  const [touched, setTouched] = useState(false);

  const report = useApiMutation((input: DisruptionReport) => disruptionApi.report(id, input), {
    onSuccess: created => {
      setDescription('');
      setSelected([]);
      setPhotos([]);
      client.invalidateQueries({queryKey: queryKeys.disruptions(id)});
      navigation.navigate('Disruption', {tripId: id, id: created.id});
    },
    onError: e => {
      const {key, params} = disruptionError(e);
      alert.error(t(key, params ?? {}));
    },
  });

  if (trip.isLoading || list.isLoading) {
    return <Loading />;
  }
  if (!trip.data || !list.data) {
    return (
      <View style={styles.center} accessibilityRole="alert">
        <BackPill onPress={() => navigation.goBack()} />
        <Text style={styles.muted}>{t('disruption.errors.loadFailed')}</Text>
        <Button
          outline
          label={t('copilot.retry')}
          onPress={() => {
            trip.refetch();
            list.refetch();
          }}
        />
      </View>
    );
  }

  const days = trip.data.dataTripDays;
  const categoryLabel = (value: DisruptionCategory) => t(`disruption.categories.${value}`);
  const dayOptions = [
    {value: '', label: t('disruption.noDay')},
    ...days.flatMap((day, i) =>
      day.date
        ? [{value: day.date.slice(0, 10), label: t('disruption.dayOption', {number: i + 1, date: formatDate(day.date, i18n.language)})}]
        : [],
    ),
  ];
  const descriptionError = !description.trim();
  const delayError = delay.trim() !== '' && !(/^\d+$/.test(delay.trim()) && Number(delay) <= MAX_DELAY);

  const toggle = (value: string) =>
    setSelected(current => (current.includes(value) ? current.filter(item => item !== value) : [...current, value]));

  const addPhoto = async () => {
    const picked = await launchImageLibrary({
      mediaType: 'photo',
      selectionLimit: 1,
      quality: 0.8,
      maxWidth: 1600,
      maxHeight: 1600,
    });
    const asset = picked.assets?.[0];
    if (!asset) {
      return;
    }
    setUploading(true);
    try {
      const url = await uploadImage(asset);
      setPhotos(current => [...current, url]);
    } catch (e) {
      alert.error(t(disruptionError(e).key));
    } finally {
      setUploading(false);
    }
  };

  const submit = () => {
    setTouched(true);
    if (descriptionError || delayError) {
      return;
    }
    report.mutate({
      category,
      ...(category === 'other' && custom.trim() && {customCategory: custom.trim()}),
      description: description.trim(),
      affectedActivityIds: selected,
      date: date || null,
      expectedDelayMinutes: delay.trim() === '' ? null : Number(delay),
      attachments: photos,
    });
  };

  return (
    <View style={styles.screen}>
      <BackPill onPress={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{t('disruption.title')}</Text>
        <Text style={styles.muted}>{t('disruption.intro')}</Text>
        <Disclaimer />

        {list.data.canEdit ? (
          <View style={[styles.card, shadow]}>
            <Text style={styles.heading}>{t('disruption.reportTitle')}</Text>
            <Text style={styles.label}>{t('disruption.category')}</Text>
            <DropdownInput
              editable={false}
              placeholder={t('disruption.category')}
              value={categoryLabel(category)}
              open={open === 'category'}
              options={DISRUPTION_CATEGORIES.map(categoryLabel)}
              onToggle={() => setOpen(open === 'category' ? null : 'category')}
              onPick={label => {
                setCategory(DISRUPTION_CATEGORIES.find(value => categoryLabel(value) === label)!);
                setOpen(null);
              }}
            />
            {category === 'other' && (
              <TextInput
                style={styles.input}
                maxLength={60}
                accessibilityLabel={t('disruption.customCategory')}
                placeholder={t('disruption.customCategory')}
                placeholderTextColor={colors.faint}
                value={custom}
                onChangeText={setCustom}
              />
            )}
            <Text style={styles.label}>{t('disruption.day')}</Text>
            <DropdownInput
              editable={false}
              placeholder={t('disruption.day')}
              value={dayOptions.find(option => option.value === date)!.label}
              open={open === 'day'}
              options={dayOptions.map(option => option.label)}
              onToggle={() => setOpen(open === 'day' ? null : 'day')}
              onPick={label => {
                setDate(dayOptions.find(option => option.label === label)!.value);
                setOpen(null);
              }}
            />

            <Text style={styles.label}>{t('disruption.activities')}</Text>
            <Text style={styles.muted}>{t('disruption.activitiesHint')}</Text>
            {days.flatMap(day => day.challenges).map(challenge => {
              const on = selected.includes(challenge._id);
              const name = challenge.nameLocation || challenge.challengeSummary;
              return (
                <TouchableOpacity
                  key={challenge._id}
                  accessibilityRole="checkbox"
                  accessibilityLabel={name}
                  accessibilityState={{checked: on}}
                  style={styles.check}
                  onPress={() => toggle(challenge._id)}>
                  <Ionicons name={on ? 'checkbox' : 'square-outline'} size={20} color={on ? colors.primary : colors.faint} />
                  <Text style={styles.checkText}>{name}</Text>
                </TouchableOpacity>
              );
            })}

            <Text style={styles.label}>{t('disruption.description')}</Text>
            <TextInput
              style={[styles.input, styles.multiline]}
              multiline
              maxLength={1000}
              accessibilityLabel={t('disruption.description')}
              placeholder={t('disruption.descriptionPlaceholder')}
              placeholderTextColor={colors.faint}
              value={description}
              onChangeText={setDescription}
            />
            <FieldError message={touched && descriptionError ? t('disruption.errors.description') : ''} />
            <Text style={styles.label}>{t('disruption.delay')}</Text>
            <TextInput
              style={styles.input}
              keyboardType="number-pad"
              accessibilityLabel={t('disruption.delay')}
              value={delay}
              onChangeText={setDelay}
            />
            <FieldError message={touched && delayError ? t('disruption.errors.delay') : ''} />

            <Text style={styles.label}>{t('disruption.attachments')}</Text>
            <View style={styles.photos}>
              {photos.map((url, i) => (
                <TouchableOpacity
                  key={url}
                  accessibilityRole="button"
                  accessibilityLabel={t('disruption.removePhoto', {number: i + 1})}
                  onPress={() => setPhotos(current => current.filter(item => item !== url))}>
                  <Image source={{uri: url}} style={styles.photo} />
                  <Ionicons name="close-circle" size={20} color={colors.text} style={styles.remove} />
                </TouchableOpacity>
              ))}
            </View>
            {photos.length < MAX_PHOTOS && (
              <Button outline label={t('disruption.addPhoto')} busy={uploading} disabled={uploading} onPress={addPhoto} />
            )}
            <Button
              label={t(report.isPending ? 'disruption.submitting' : 'disruption.submit')}
              busy={report.isPending}
              disabled={report.isPending || uploading}
              onPress={submit}
            />
          </View>
        ) : (
          <Text style={styles.muted}>{t('disruption.viewOnly')}</Text>
        )}

        <Text style={styles.heading}>{t('disruption.history')}</Text>
        {list.data.disruptions.length === 0 && <Text style={styles.muted}>{t('disruption.empty')}</Text>}
        {list.data.disruptions.map(item => (
          <TouchableOpacity
            key={item.id}
            accessibilityRole="button"
            style={[styles.card, shadow]}
            onPress={() => navigation.navigate('Disruption', {tripId: id, id: item.id})}>
            <Text style={styles.itemTitle}>{item.customCategory || categoryLabel(item.category)}</Text>
            <Text style={styles.muted} numberOfLines={2}>
              {item.description}
            </Text>
            <Text style={styles.status}>
              {t(`disruption.status.${item.status}`)} · {formatDate(item.createdAt, i18n.language)}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: colors.surface},
  content: {padding: 16, paddingTop: 96, paddingBottom: 40, gap: 10},
  center: {flex: 1, justifyContent: 'center', padding: 28, gap: 10},
  title: {color: colors.text, fontSize: 22, fontWeight: '700'},
  heading: {color: colors.text, fontSize: 17, fontWeight: '700', marginTop: 4},
  muted: {color: colors.faint, fontSize: 13, lineHeight: 19},
  card: {backgroundColor: '#fff', borderRadius: radius.lg, padding: 14},
  label: {color: colors.text, fontWeight: '600', marginTop: 12, marginBottom: 6},
  input: {
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 12,
    minHeight: 48,
    color: colors.text,
    marginTop: 6,
  },
  multiline: {minHeight: 96, textAlignVertical: 'top', paddingTop: 10},
  check: {flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 38},
  checkText: {color: colors.text, flex: 1},
  photos: {flexDirection: 'row', gap: 10},
  photo: {width: 72, height: 72, borderRadius: radius.md},
  remove: {position: 'absolute', top: -6, right: -6, backgroundColor: '#fff', borderRadius: 10},
  itemTitle: {color: colors.text, fontWeight: '700', marginBottom: 2},
  status: {color: colors.primaryDark, fontSize: 12, fontWeight: '700', marginTop: 6},
});
