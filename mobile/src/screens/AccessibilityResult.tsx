import {useTranslation} from 'react-i18next';
import {ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {useNavigation, useRoute} from '@react-navigation/native';
import {useQuery} from '@tanstack/react-query';
import {accessibilityApi, AccessibilityAssessment, CategoryResult} from '../api';
import {BackPill, Loading} from '../components';
import {AnalysisView, Card, Disclaimer, FactLine, OverallBadge, restsOnUnverified, Sources, StatusBadge} from '../components/AccessibilityParts';
import {Button} from '../components/DisruptionParts';
import {queryKeys} from '../hooks/queries';
import {accessibilityError, useCategoryLabel} from '../lib/accessibility';
import {colors} from '../lib/theme';

// AI-011: how one place fits what the person needs.
export default function AccessibilityResult() {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  const {id} = useRoute<any>().params as {id: string};
  const query = useQuery({queryKey: queryKeys.accessibilityAssessment(id), queryFn: () => accessibilityApi.assessment(id)});

  if (query.isLoading) {
    return <Loading />;
  }

  return (
    <View style={styles.screen}>
      <BackPill onPress={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{query.data?.destination.name ?? t('accessibility.title')}</Text>
        <Disclaimer />
        {query.data ? (
          <Result data={query.data} />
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

function Result({data}: {data: AccessibilityAssessment}) {
  const {t, i18n} = useTranslation();
  const navigation = useNavigation<any>();
  const label = useCategoryLabel();
  const facts = new Map(data.analysis.facts.map(fact => [fact.id, fact]));
  const row = (key: string, name: string, item: Pick<CategoryResult, 'status' | 'basis' | 'evidence'> & {explanation: string; difficulty?: string}) => (
    <View key={key} style={styles.item}>
      <Text style={styles.strong}>{name}</Text>
      <StatusBadge status={item.status} basis={item.basis} />
      {!!item.explanation && <Text style={styles.text}>{item.explanation}</Text>}
      {!!item.difficulty && <Text style={styles.warning}>{item.difficulty}</Text>}
      {item.evidence.map(fact => (facts.has(fact) ? <FactLine key={fact} fact={facts.get(fact)!} /> : null))}
    </View>
  );

  return (
    <>
      <Card title={t('accessibility.result.title')}>
        <OverallBadge overall={data.overall} />
        <Text style={styles.muted}>
          {t('accessibility.result.confidence', {
            level: t(`accessibility.result.levels.${data.confidenceLevel}`),
            percent: Math.round(data.confidence * 100),
          })}
        </Text>
        {restsOnUnverified(data) && <Text style={styles.warning}>{t('accessibility.result.restsOnUnverified')}</Text>}
        {!!data.summary && <Text style={styles.text}>{data.summary}</Text>}
        {data.aiStatus === 'used' && <Text style={styles.muted}>{t('accessibility.result.aiNote')}</Text>}
        {data.aiStatus === 'failed' && <Text style={styles.warning}>{t('accessibility.result.aiFailed')}</Text>}
        <Text style={styles.muted}>
          {t('accessibility.result.assessedAt', {time: new Date(data.assessedAt).toLocaleString(i18n.language)})}
          {data.stale ? ` · ${t('accessibility.result.stale')}` : ''}
        </Text>
      </Card>

      <Card title={t('accessibility.result.requirements')}>
        {data.requirements.map(item => row(item.key, label(item.key, item.label), item))}
        {data.custom.map(item => row(`custom:${item.text}`, item.text, item))}
      </Card>

      {data.difficulties.length > 0 && (
        <Card title={t('accessibility.result.difficulties')}>
          {data.difficulties.map(item => (
            <Text key={item} style={styles.text}>
              • {item}
            </Text>
          ))}
        </Card>
      )}

      {data.alternatives.length > 0 && (
        <Card title={t('accessibility.result.alternatives')}>
          {data.alternatives.map(other => (
            <View key={other.id} style={styles.item}>
              <TouchableOpacity
                accessibilityRole="link"
                accessibilityLabel={other.name}
                onPress={() => navigation.push('AccessibilityPlace', {id: other.id})}>
                <Text style={styles.link}>{other.name}</Text>
              </TouchableOpacity>
              <Text style={styles.muted}>{t('accessibility.result.meets', {met: other.met, total: other.total})}</Text>
              <Button
                outline
                label={t('accessibility.result.compare')}
                onPress={() => navigation.navigate('AccessibilityCompare', {ids: [data.destination.id, other.id]})}
              />
            </View>
          ))}
        </Card>
      )}

      <AnalysisView analysis={data.analysis} />
      <Sources sources={data.sourceReferences} />
    </>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: colors.surface},
  content: {padding: 16, paddingTop: 96, paddingBottom: 40, gap: 10},
  title: {color: colors.text, fontSize: 22, fontWeight: '700'},
  muted: {color: colors.faint, fontSize: 12},
  text: {color: colors.body, fontSize: 13, lineHeight: 19},
  link: {color: colors.primaryDark, fontWeight: '700', fontSize: 14, textDecorationLine: 'underline'},
  strong: {color: colors.text, fontWeight: '700', fontSize: 13},
  warning: {color: '#92400E', fontSize: 13},
  item: {gap: 4, marginBottom: 6},
});
