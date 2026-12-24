import {useTranslation} from 'react-i18next';
import {ScrollView, StyleSheet, Text, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {foodApi} from '../api';
import {BackPill, Loading} from '../components';
import {Button} from '../components/DisruptionParts';
import {Disclaimer, DishCard} from '../components/FoodParts';
import {queryKeys} from '../hooks/queries';
import {useApiMutation} from '../hooks/useApiMutation';
import {alert} from '../lib/alert';
import {foodError} from '../lib/food';
import {colors} from '../lib/theme';

// AI-010: the personal food collection.
export default function FoodSaved() {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  const client = useQueryClient();
  const query = useQuery({queryKey: queryKeys.foodSaved, queryFn: foodApi.saved});
  const remove = useApiMutation((id: string) => foodApi.unsave(id), {
    onSuccess: () => client.invalidateQueries({queryKey: queryKeys.food}),
    onError: e => alert.error(t(foodError(e).key)),
  });

  if (query.isLoading) {
    return <Loading />;
  }

  return (
    <View style={styles.screen}>
      <BackPill onPress={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{t('food.saved.title')}</Text>
        <Disclaimer />
        {query.isError && (
          <>
            <Text style={styles.muted}>{t(foodError(query.error).key)}</Text>
            <Button outline label={t('food.retry')} onPress={() => query.refetch()} />
          </>
        )}
        {query.data?.length === 0 && <Text style={styles.muted}>{t('food.saved.empty')}</Text>}
        {query.data?.map(dish => (
          <DishCard key={dish.id} dish={dish}>
            <Button outline label={t('food.saved.remove')} disabled={remove.isPending} onPress={() => remove.mutate(dish.id)} />
          </DishCard>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: colors.surface},
  content: {padding: 16, paddingTop: 96, paddingBottom: 40, gap: 10},
  title: {color: colors.text, fontSize: 22, fontWeight: '700'},
  muted: {color: colors.faint, fontSize: 13, lineHeight: 19},
});
