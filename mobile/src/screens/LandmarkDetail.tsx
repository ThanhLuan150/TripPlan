import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {ScrollView, Text, TextInput, View} from 'react-native';
import {useNavigation, useRoute} from '@react-navigation/native';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {landmarkApi} from '../api';
import {BackPill, Loading} from '../components';
import {Button} from '../components/DisruptionParts';
import {Confidence, Disclaimer, LandmarkDetails, styles} from '../components/LandmarkParts';
import {queryKeys} from '../hooks/queries';
import {useApiMutation} from '../hooks/useApiMutation';
import {landmarkError} from '../lib/landmark';
import {shadow} from '../lib/theme';

const SUGGESTIONS = ['built', 'famous', 'events', 'nearby', 'visit'] as const;

// AI-014: one candidate: what trusted sources say about it, and follow-up questions.
export default function LandmarkDetail() {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  const {id, candidateId} = useRoute<any>().params as {id: string; candidateId: string};
  const client = useQueryClient();
  const result = useQuery({queryKey: queryKeys.landmarkRecognition(id), queryFn: () => landmarkApi.get(id)});
  const [question, setQuestion] = useState('');
  const refresh = () => client.invalidateQueries({queryKey: queryKeys.landmarks});
  const toggle = useApiMutation(
    (savedId: string | null) => (savedId ? landmarkApi.unsave(savedId) : landmarkApi.save(id, candidateId)),
    {onSuccess: refresh},
  );
  const ask = useApiMutation((text: string) => landmarkApi.ask(id, candidateId, text), {
    onSuccess: () => {
      setQuestion('');
      refresh();
    },
  });
  const data = result.data;
  const candidate = data?.candidates.find(item => item.id === candidateId);
  const turns = data?.conversation.filter(turn => turn.candidateId === candidateId) ?? [];
  const send = (text: string) => {
    if (text.trim() && !ask.isPending) {
      ask.mutate(text.trim());
    }
  };
  const failure = ask.error ? landmarkError(ask.error) : undefined;

  return (
    <View style={styles.screen}>
      <BackPill onPress={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{candidate?.landmarkName ?? t('landmarks.title')}</Text>
        {result.isLoading && <Loading />}
        {result.isError && (
          <>
            <Text style={styles.error}>{t(landmarkError(result.error).key)}</Text>
            <Button outline label={t('landmarks.retry')} onPress={() => result.refetch()} />
          </>
        )}
        {data && !candidate && <Text style={styles.error}>{t('landmarks.errors.notFound')}</Text>}
        {data && candidate && (
          <>
            {!!candidate.location && <Text style={styles.muted}>{candidate.location}</Text>}
            <Confidence landmark={candidate} />
            {!(data.certain && data.candidates[0].id === candidate.id) && <Text style={styles.warning}>{t('landmarks.result.possible')}</Text>}
            <Button
              outline={!!candidate.savedId}
              label={t(candidate.savedId ? 'landmarks.saved.remove' : 'landmarks.saved.add')}
              busy={toggle.isPending}
              disabled={toggle.isPending}
              onPress={() => toggle.mutate(candidate.savedId)}
            />
            {toggle.isError && <Text style={styles.error}>{t(landmarkError(toggle.error).key)}</Text>}
            <Disclaimer />
            <LandmarkDetails landmark={candidate} />

            <View style={[styles.card, shadow]}>
              <Text style={styles.heading}>{t('landmarks.chat.title')}</Text>
              {turns.map(turn => (
                <View key={turn.id}>
                  <Text style={styles.question}>{turn.question}</Text>
                  <Text style={styles.answer}>{turn.grounded ? turn.answer : t('landmarks.chat.notFound')}</Text>
                </View>
              ))}
              {SUGGESTIONS.map(key => (
                <Button
                  key={key}
                  outline
                  label={t(`landmarks.chat.suggestions.${key}`)}
                  disabled={ask.isPending}
                  onPress={() => send(t(`landmarks.chat.suggestions.${key}`))}
                />
              ))}
              {ask.isPending && <Text style={styles.muted}>{t('landmarks.chat.thinking')}</Text>}
              {failure && <Text style={styles.error}>{t(failure.key, failure.params ?? {})}</Text>}
              <TextInput
                accessibilityLabel={t('landmarks.chat.label')}
                placeholder={t('landmarks.chat.label')}
                maxLength={300}
                style={styles.input}
                value={question}
                onChangeText={setQuestion}
                onSubmitEditing={() => send(question)}
              />
              <Button label={t('landmarks.chat.send')} disabled={!question.trim() || ask.isPending} busy={ask.isPending} onPress={() => send(question)} />
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}
