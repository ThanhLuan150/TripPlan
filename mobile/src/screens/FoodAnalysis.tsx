import {useTranslation} from 'react-i18next';
import {Image, ScrollView, StyleSheet, Text, View} from 'react-native';
import {useNavigation, useRoute} from '@react-navigation/native';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {Dish, foodApi} from '../api';
import {BackPill, Loading} from '../components';
import {Button} from '../components/DisruptionParts';
import {Disclaimer, DishCard, LinkRow} from '../components/FoodParts';
import {queryKeys} from '../hooks/queries';
import {useApiMutation} from '../hooks/useApiMutation';
import {alert} from '../lib/alert';
import {formatDate} from '../lib/date';
import {foodError, menuImageSource} from '../lib/food';
import {colors, radius} from '../lib/theme';

// AI-010: the results of one menu photo, dishes under their category.
export default function FoodAnalysis() {
  const {t, i18n} = useTranslation();
  const navigation = useNavigation<any>();
  const {id} = useRoute<any>().params as {id: string};
  const client = useQueryClient();
  const query = useQuery({queryKey: queryKeys.foodAnalysis(id), queryFn: () => foodApi.get(id)});
  const toggle = useApiMutation((dish: Dish) => (dish.savedId ? foodApi.unsave(dish.savedId) : foodApi.save(dish.id)), {
    onSuccess: () => client.invalidateQueries({queryKey: queryKeys.food}),
    onError: e => alert.error(t(foodError(e).key)),
  });

  if (query.isLoading) {
    return <Loading />;
  }
  const data = query.data;
  const groups = new Map<string, Dish[]>();
  for (const dish of data?.dishes ?? []) {
    const category = dish.category || t('food.results.otherCategory');
    groups.set(category, [...(groups.get(category) ?? []), dish]);
  }

  return (
    <View style={styles.screen}>
      <BackPill onPress={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{t('food.results.title')}</Text>
        {!data ? (
          <>
            <Text style={styles.muted}>{t(foodError(query.error).key)}</Text>
            <Button outline label={t('food.retry')} onPress={() => query.refetch()} />
          </>
        ) : (
          <>
            <Disclaimer />
            {data.analysis.hasImage && (
              <Image accessibilityLabel={t('food.results.photo')} source={menuImageSource(id)} style={styles.photo} resizeMode="contain" />
            )}
            <Text style={styles.muted}>
              {data.analysis.imageExpiresAt
                ? t('food.results.photoUntil', {date: formatDate(data.analysis.imageExpiresAt, i18n.language)})
                : t('food.results.photoDeleted')}
            </Text>
            {data.analysis.status !== 'completed' && <Text style={styles.muted}>{t(`food.history.${data.analysis.status}`)}</Text>}
            {data.preferences.preferenceType.length + data.preferences.excludedIngredients.length === 0 && (
              <LinkRow label={t('food.results.setPreferences')} onPress={() => navigation.navigate('FoodPreferences')} />
            )}
            {[...groups].map(([category, dishes]) => (
              <View key={category} style={styles.group}>
                <Text style={styles.heading}>{category}</Text>
                {dishes.map(dish => (
                  <DishCard key={dish.id} dish={dish}>
                    <Button
                      outline
                      label={t(dish.savedId ? 'food.dish.savedMark' : 'food.dish.save')}
                      disabled={toggle.isPending}
                      onPress={() => toggle.mutate(dish)}
                    />
                    <LinkRow label={t('food.dish.details')} onPress={() => navigation.push('FoodDish', {id: dish.id})} />
                  </DishCard>
                ))}
              </View>
            ))}
            {!!data.extractedText && (
              <>
                <Text style={styles.heading}>{t('food.results.text')}</Text>
                <Text style={styles.muted}>{data.extractedText}</Text>
              </>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: colors.surface},
  content: {padding: 16, paddingTop: 96, paddingBottom: 40, gap: 10},
  title: {color: colors.text, fontSize: 22, fontWeight: '700'},
  heading: {color: colors.text, fontSize: 17, fontWeight: '700', marginTop: 4},
  muted: {color: colors.faint, fontSize: 13, lineHeight: 19},
  photo: {width: '100%', height: 220, borderRadius: radius.md},
  group: {gap: 10},
});
