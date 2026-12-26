import {useEffect, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {ScrollView, Text, TextInput, TouchableOpacity, View} from 'react-native';
import {useNavigation, useRoute} from '@react-navigation/native';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {culturalApi, CulturalGenerateInput, CulturalGuideHead} from '../api';
import {BackPill} from '../components';
import ConfirmModal from '../components/ConfirmModal';
import {Card, Disclaimer, Failure, Place, PlaceFields, styles} from '../components/CulturalParts';
import DateRangeField from '../components/DateRangeField';
import {Button} from '../components/DisruptionParts';
import {queryKeys} from '../hooks/queries';
import {useApiMutation} from '../hooks/useApiMutation';
import {dayOf, toList} from '../lib/cultural';
import {colors} from '../lib/theme';

// AI-012: build a guide for a destination (or a trip), and come back to the saved ones.
export default function Culture() {
  const {t, i18n} = useTranslation();
  const navigation = useNavigation<any>();
  const params = (useRoute<any>().params ?? {}) as {tripId?: string; destination?: string};
  const client = useQueryClient();
  const options = useQuery({queryKey: queryKeys.culturalOptions, queryFn: culturalApi.options});
  const trip = useQuery({
    queryKey: queryKeys.culturalTrip(params.tripId ?? ''),
    queryFn: () => culturalApi.tripContext(params.tripId!),
    enabled: !!params.tripId,
  });
  const [place, setPlace] = useState<Place>({destination: params.destination ?? '', countryCode: 'VN', language: i18n.language.split('-')[0]});
  const [withDates, setWithDates] = useState(false);
  const [dates, setDates] = useState(() => ({start: new Date(), end: new Date()}));
  const [activities, setActivities] = useState('');
  const [points, setPoints] = useState('');
  const [picked, setPicked] = useState<string[]>([]);

  // a trip fills in what it knows, once
  const context = trip.data;
  useEffect(() => {
    if (!context) {
      return;
    }
    setPlace(current => ({...current, destination: current.destination || context.destination}));
    setPicked(context.pointsOfInterest);
    if (context.startDate) {
      setWithDates(true);
      setDates({start: new Date(`${context.startDate}T12:00:00`), end: new Date(`${context.endDate || context.startDate}T12:00:00`)});
    }
  }, [context]);

  const generate = useApiMutation((input: CulturalGenerateInput) => culturalApi.generate(input), {
    onSuccess: guide => {
      client.setQueryData(queryKeys.culturalGuide(guide.id), guide);
      client.invalidateQueries({queryKey: queryKeys.culturalGuides});
      navigation.navigate('CultureGuide', {id: guide.id});
    },
  });
  const ready = place.destination.trim().length >= 2 && !generate.isPending;
  const submit = () => {
    const end = dates.end < dates.start ? dates.start : dates.end;
    generate.mutate({
      ...place,
      destination: place.destination.trim(),
      tripPlanId: context?.tripPlanId,
      startDate: withDates ? dayOf(dates.start) : undefined,
      endDate: withDates ? dayOf(end) : undefined,
      activities: toList(activities),
      pointsOfInterest: [...new Set([...picked, ...toList(points)])].slice(0, 15),
    });
  };
  const check = (label: string, on: boolean, onPress: () => void) => (
    <TouchableOpacity
      key={label}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{checked: on}}
      style={[styles.row, styles.touch]}
      onPress={onPress}>
      <Ionicons name={on ? 'checkbox' : 'square-outline'} size={20} color={on ? colors.primary : colors.faint} />
      <Text style={styles.text}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={styles.screen}>
      <BackPill onPress={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{t('cultural.title')}</Text>
        <Disclaimer />
        <Button outline label={t('cultural.ask.open')} onPress={() => navigation.navigate('CultureAsk', {tripId: params.tripId})} />

        <Card title={t('cultural.form.title')}>
          <PlaceFields value={place} onChange={setPlace} options={options.data} />
          {check(t('cultural.form.withDates'), withDates, () => setWithDates(!withDates))}
          {withDates && (
            <DateRangeField
              startDate={dates.start}
              endDate={dates.end < dates.start ? dates.start : dates.end}
              onStart={start => setDates({...dates, start})}
              onEnd={end => setDates({...dates, end})}
            />
          )}
          {!!context?.pointsOfInterest.length && <Text style={styles.muted}>{t('cultural.form.tripPlaces')}</Text>}
          {context?.pointsOfInterest.map(item =>
            check(item, picked.includes(item), () =>
              setPicked(picked.includes(item) ? picked.filter(other => other !== item) : [...picked, item]),
            ),
          )}
          <TextInput
            style={styles.input}
            maxLength={500}
            accessibilityLabel={t('cultural.form.activities')}
            placeholder={t('cultural.form.activities')}
            placeholderTextColor={colors.faint}
            value={activities}
            onChangeText={setActivities}
          />
          <TextInput
            style={styles.input}
            maxLength={500}
            accessibilityLabel={t('cultural.form.points')}
            placeholder={t('cultural.form.points')}
            placeholderTextColor={colors.faint}
            value={points}
            onChangeText={setPoints}
          />
          {generate.isError && <Failure error={generate.error} />}
          <Button
            label={t(generate.isPending ? 'cultural.form.generating' : 'cultural.form.submit')}
            busy={generate.isPending}
            disabled={!ready}
            onPress={submit}
          />
        </Card>

        <Guides />
      </ScrollView>
    </View>
  );
}

function Guides() {
  const {t, i18n} = useTranslation();
  const navigation = useNavigation<any>();
  const client = useQueryClient();
  const [saved, setSaved] = useState(true);
  const [removing, setRemoving] = useState<CulturalGuideHead>();
  const guides = useQuery({queryKey: queryKeys.culturalGuideList(saved), queryFn: () => culturalApi.guides(saved)});
  const remove = useApiMutation((id: string) => culturalApi.removeGuide(id), {
    onSuccess: () => client.invalidateQueries({queryKey: queryKeys.culturalGuides}),
  });

  return (
    <>
      <Text style={styles.heading}>{t('cultural.guides.title')}</Text>
      <Button outline label={t(saved ? 'cultural.guides.showAll' : 'cultural.guides.showSaved')} onPress={() => setSaved(!saved)} />
      {guides.isError && (
        <>
          <Failure error={guides.error} />
          <Button outline label={t('cultural.retry')} onPress={() => guides.refetch()} />
        </>
      )}
      {remove.isError && <Failure error={remove.error} />}
      {guides.data?.length === 0 && <Text style={styles.muted}>{t('cultural.guides.empty')}</Text>}
      {guides.data?.map(guide => (
        <Card key={guide.id}>
          <View style={styles.row}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={guide.destinationName}
              style={[styles.flex, styles.touch]}
              onPress={() => navigation.navigate('CultureGuide', {id: guide.id})}>
              <Text style={styles.name}>{guide.destinationName}</Text>
              <Text style={styles.muted}>
                {[guide.countryCode, guide.language, new Date(guide.generatedAt).toLocaleDateString(i18n.language)].join(' · ')}
                {guide.stale ? ` · ${t('cultural.guides.stale')}` : ''}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t('cultural.guides.delete', {name: guide.destinationName})}
              style={styles.touch}
              onPress={() => setRemoving(guide)}>
              <Ionicons name="trash-outline" size={20} color={colors.faint} />
            </TouchableOpacity>
          </View>
        </Card>
      ))}
      <ConfirmModal
        visible={!!removing}
        title={t('cultural.guides.deleteTitle')}
        confirmText={t('cultural.guides.confirmDelete')}
        onCancel={() => setRemoving(undefined)}
        onConfirm={() => {
          remove.mutate(removing!.id);
          setRemoving(undefined);
        }}
      />
    </>
  );
}
