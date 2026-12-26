import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {ScrollView, Text, TextInput, TouchableOpacity, View} from 'react-native';
import {useNavigation, useRoute} from '@react-navigation/native';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {culturalApi, CulturalAnswer, CulturalQuestionInput} from '../api';
import {BackPill} from '../components';
import ConfirmModal from '../components/ConfirmModal';
import {Card, Disclaimer, Failure, Items, Place, PlaceFields, Sources, styles} from '../components/CulturalParts';
import {Button} from '../components/DisruptionParts';
import {queryKeys} from '../hooks/queries';
import {useApiMutation} from '../hooks/useApiMutation';
import {colors} from '../lib/theme';

const SUGGESTIONS = ['temple', 'tipping', 'wear', 'photos', 'mistakes'];

// AI-012: ask about customs, and read earlier answers.
export default function CultureAsk() {
  const {t, i18n} = useTranslation();
  const navigation = useNavigation<any>();
  const params = (useRoute<any>().params ?? {}) as {tripId?: string; destination?: string; countryCode?: string};
  const client = useQueryClient();
  const options = useQuery({queryKey: queryKeys.culturalOptions, queryFn: culturalApi.options});
  const trip = useQuery({
    queryKey: queryKeys.culturalTrip(params.tripId ?? ''),
    queryFn: () => culturalApi.tripContext(params.tripId!),
    enabled: !!params.tripId,
  });
  const [question, setQuestion] = useState('');
  const [place, setPlace] = useState<Place>({
    destination: params.destination ?? '',
    countryCode: params.countryCode ?? 'VN',
    language: i18n.language.split('-')[0],
  });
  const destination = place.destination || trip.data?.destination || '';
  const ask = useApiMutation((input: CulturalQuestionInput) => culturalApi.ask(input), {
    onSuccess: () => {
      setQuestion('');
      client.invalidateQueries({queryKey: queryKeys.culturalHistory});
    },
  });
  const ready = destination.trim().length >= 2 && question.trim().length >= 3 && !ask.isPending;

  return (
    <View style={styles.screen}>
      <BackPill onPress={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{t('cultural.ask.title')}</Text>
        <Disclaimer />
        <Card>
          <PlaceFields value={{...place, destination}} onChange={setPlace} options={options.data} />
          <TextInput
            style={styles.input}
            multiline
            maxLength={500}
            accessibilityLabel={t('cultural.ask.question')}
            placeholder={t('cultural.ask.question')}
            placeholderTextColor={colors.faint}
            value={question}
            onChangeText={setQuestion}
          />
          {SUGGESTIONS.map(key => (
            <TouchableOpacity
              key={key}
              accessibilityRole="button"
              accessibilityLabel={t(`cultural.ask.suggestions.${key}`)}
              style={styles.touch}
              onPress={() => setQuestion(t(`cultural.ask.suggestions.${key}`))}>
              <Text style={styles.link}>{t(`cultural.ask.suggestions.${key}`)}</Text>
            </TouchableOpacity>
          ))}
          {ask.isError && <Failure error={ask.error} />}
          <Button
            label={t(ask.isPending ? 'cultural.ask.asking' : 'cultural.ask.submit')}
            busy={ask.isPending}
            disabled={!ready}
            onPress={() =>
              ask.mutate({...place, destination: destination.trim(), question: question.trim(), tripPlanId: trip.data?.tripPlanId})
            }
          />
        </Card>
        {ask.data && (
          <>
            <Text style={styles.heading}>{t('cultural.ask.answer')}</Text>
            <AnswerCard answer={ask.data} />
            <Sources sources={ask.data.sourceReferences} />
          </>
        )}
        <History />
      </ScrollView>
    </View>
  );
}

function AnswerCard({answer, onDelete}: {answer: CulturalAnswer; onDelete?: () => void}) {
  const {t} = useTranslation();
  return (
    <Card>
      <View style={styles.row}>
        <View style={styles.flex}>
          <Text style={styles.name}>{answer.question}</Text>
          <Text style={styles.muted}>{answer.destinationName}</Text>
        </View>
        {onDelete && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('cultural.history.delete', {question: answer.question})}
            style={styles.touch}
            onPress={onDelete}>
            <Ionicons name="trash-outline" size={18} color={colors.faint} />
          </TouchableOpacity>
        )}
      </View>
      <Text style={styles.text}>{answer.answer}</Text>
      {answer.verifyLocally && <Text style={styles.warning}>{t('cultural.verifyLocally')}</Text>}
      <Items items={answer.items} />
    </Card>
  );
}

function History() {
  const {t} = useTranslation();
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [removing, setRemoving] = useState<CulturalAnswer>();
  const history = useQuery({queryKey: queryKeys.culturalHistoryPage(page), queryFn: () => culturalApi.history(page)});
  const remove = useApiMutation((id: string) => culturalApi.removeQuery(id), {
    onSuccess: () => client.invalidateQueries({queryKey: queryKeys.culturalHistory}),
  });

  return (
    <>
      <Text style={styles.heading}>{t('cultural.history.title')}</Text>
      {history.isError && (
        <>
          <Failure error={history.error} />
          <Button outline label={t('cultural.retry')} onPress={() => history.refetch()} />
        </>
      )}
      {remove.isError && <Failure error={remove.error} />}
      {history.data?.queries.length === 0 && <Text style={styles.muted}>{t('cultural.history.empty')}</Text>}
      {history.data?.queries.map(answer => (
        <AnswerCard key={answer.id} answer={answer} onDelete={() => setRemoving(answer)} />
      ))}
      {page > 1 && <Button outline label={t('cultural.history.newer')} onPress={() => setPage(page - 1)} />}
      {history.data?.hasMore && <Button outline label={t('cultural.history.older')} onPress={() => setPage(page + 1)} />}
      <ConfirmModal
        visible={!!removing}
        title={t('cultural.history.deleteTitle')}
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
