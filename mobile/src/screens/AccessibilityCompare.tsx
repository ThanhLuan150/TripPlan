import {useTranslation} from 'react-i18next';
import {ScrollView, StyleSheet, Text, View} from 'react-native';
import {useNavigation, useRoute} from '@react-navigation/native';
import {useQuery} from '@tanstack/react-query';
import {accessibilityApi} from '../api';
import {BackPill, Loading} from '../components';
import {Card, Disclaimer, OverallBadge, restsOnUnverified, StatusBadge} from '../components/AccessibilityParts';
import {Button} from '../components/DisruptionParts';
import {queryKeys} from '../hooks/queries';
import {accessibilityError, useCategoryLabel} from '../lib/accessibility';
import {colors} from '../lib/theme';

// AI-011: several places, one card each so nothing is cut off on a narrow screen.
export default function AccessibilityCompare() {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  const {ids} = useRoute<any>().params as {ids: string[]};
  const label = useCategoryLabel();
  // a comparison can cost quota: it is asked once for a set of places
  const query = useQuery({
    queryKey: queryKeys.accessibilityCompare(ids.join(',')),
    queryFn: () => accessibilityApi.compare(ids),
    staleTime: 5 * 60 * 1000,
  });

  if (query.isLoading) {
    return <Loading />;
  }
  const data = query.data;
  const best = data?.assessments.find(item => item.destination.id === data.best);

  return (
    <View style={styles.screen}>
      <BackPill onPress={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{t('accessibility.compare.title')}</Text>
        <Disclaimer />
        {data ? (
          <>
            <Text style={styles.text}>
              {best ? t('accessibility.compare.best', {name: best.destination.name}) : t('accessibility.compare.noBest')}
            </Text>
            {data.assessments.map((item, column) => (
              <Card key={item.id} title={item.destination.name}>
                <OverallBadge overall={item.overall} />
                {restsOnUnverified(item) && <Text style={styles.muted}>{t('accessibility.result.restsOnUnverified')}</Text>}
                <Text style={styles.muted}>
                  {t('accessibility.compare.confidence')}: {t(`accessibility.result.levels.${item.confidenceLevel}`)}
                </Text>
                {data.criteria.map(criterion => (
                  <View key={criterion.key} style={styles.row}>
                    <Text style={styles.criterion}>
                      {criterion.key.startsWith('custom:') ? criterion.label : label(criterion.key, criterion.label)}
                    </Text>
                    <StatusBadge status={criterion.results[column]} basis={criterion.bases[column]} />
                  </View>
                ))}
                <Button outline label={t('accessibility.result.placeLink')} onPress={() => navigation.navigate('AccessibilityResult', {id: item.id})} />
              </Card>
            ))}
          </>
        ) : (
          <>
            <Text style={styles.muted}>{t(accessibilityError(query.error).key)}</Text>
            <Button outline label={t('accessibility.retry')} onPress={() => query.refetch()} />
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
  muted: {color: colors.faint, fontSize: 12},
  text: {color: colors.body, fontSize: 13},
  row: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8},
  criterion: {flex: 1, color: colors.text, fontSize: 13},
});
