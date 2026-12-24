import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {ScrollView, StyleSheet, Text, TextInput, View} from 'react-native';
import {useNavigation, useRoute} from '@react-navigation/native';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {foodApi} from '../api';
import {BackPill, Loading} from '../components';
import {Button} from '../components/DisruptionParts';
import {Disclaimer, DishCard, LinkRow} from '../components/FoodParts';
import {queryKeys} from '../hooks/queries';
import {useApiMutation} from '../hooks/useApiMutation';
import {alert} from '../lib/alert';
import {foodError} from '../lib/food';
import {colors, radius} from '../lib/theme';

// AI-010: one dish, its alternatives and follow-up questions.
export default function FoodDish() {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  const {id} = useRoute<any>().params as {id: string};
  const client = useQueryClient();
  const query = useQuery({queryKey: queryKeys.foodDish(id), queryFn: () => foodApi.dish(id)});
  const [question, setQuestion] = useState('');
  const refresh = () => client.invalidateQueries({queryKey: queryKeys.food});
  const fail = (e: unknown) => {
    const {key, params} = foodError(e);
    alert.error(t(key, params ?? {}));
  };
  const ask = useApiMutation((text: string) => foodApi.ask(id, text), {
    onSuccess: () => {
      setQuestion('');
      refresh();
    },
    onError: fail,
  });
  const toggle = useApiMutation((savedId: string | null) => (savedId ? foodApi.unsave(savedId) : foodApi.save(id)), {
    onSuccess: refresh,
    onError: fail,
  });

  if (query.isLoading) {
    return <Loading />;
  }
  const data = query.data;

  return (
    <View style={styles.screen}>
      <BackPill onPress={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {!data ? (
          <>
            <Text style={styles.muted}>{t(foodError(query.error).key)}</Text>
            <Button outline label={t('food.retry')} onPress={() => query.refetch()} />
          </>
        ) : (
          <>
            <Disclaimer />
            <DishCard dish={data.dish}>
              <Button
                outline
                label={t(data.dish.savedId ? 'food.dish.savedMark' : 'food.dish.save')}
                disabled={toggle.isPending}
                onPress={() => toggle.mutate(data.dish.savedId)}
              />
            </DishCard>
            {data.dish.alternatives.length > 0 && (
              <>
                <Text style={styles.heading}>{t('food.dish.alternatives')}</Text>
                {data.dish.alternatives.map(other => (
                  <LinkRow
                    key={other.id}
                    label={other.translatedName ? `${other.name} (${other.translatedName})` : other.name}
                    onPress={() => navigation.push('FoodDish', {id: other.id})}
                  />
                ))}
                <Text style={styles.muted}>{t('food.dish.alternativesHint')}</Text>
              </>
            )}
            <Text style={styles.heading}>{t('food.questions.title')}</Text>
            {data.questions.map(item => (
              <View key={`${item.createdAt}-${item.question}`}>
                <Text style={styles.question}>{item.question}</Text>
                <Text style={styles.answer}>{item.answer}</Text>
              </View>
            ))}
            <TextInput
              style={styles.input}
              maxLength={300}
              accessibilityLabel={t('food.questions.label')}
              placeholder={t('food.questions.placeholder')}
              placeholderTextColor={colors.faint}
              value={question}
              onChangeText={setQuestion}
            />
            <Button
              label={t(ask.isPending ? 'food.questions.asking' : 'food.questions.send')}
              busy={ask.isPending}
              disabled={ask.isPending || !question.trim()}
              onPress={() => ask.mutate(question.trim())}
            />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: colors.surface},
  content: {padding: 16, paddingTop: 96, paddingBottom: 40, gap: 10},
  heading: {color: colors.text, fontSize: 17, fontWeight: '700', marginTop: 4},
  muted: {color: colors.faint, fontSize: 13, lineHeight: 19},
  question: {color: colors.text, fontWeight: '700', marginBottom: 4},
  answer: {color: colors.body, backgroundColor: '#fff', borderRadius: radius.md, padding: 10, lineHeight: 19},
  input: {borderWidth: 1.5, borderColor: colors.border, borderRadius: 14, paddingHorizontal: 12, minHeight: 48, color: colors.text},
});
