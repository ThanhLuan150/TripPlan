import {useTranslation} from 'react-i18next';
import {ScrollView, StyleSheet, Text, View} from 'react-native';
import {useNavigation, useRoute} from '@react-navigation/native';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {accessibilityApi} from '../api';
import {BackPill, Loading} from '../components';
import {AnalysisView, Disclaimer, Sources} from '../components/AccessibilityParts';
import {Button} from '../components/DisruptionParts';
import {queryKeys} from '../hooks/queries';
import {useApiMutation} from '../hooks/useApiMutation';
import {accessibilityError} from '../lib/accessibility';
import {alert} from '../lib/alert';
import {colors} from '../lib/theme';

// AI-011: what is recorded about one place.
export default function AccessibilityPlace() {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  const {id} = useRoute<any>().params as {id: string};
  const client = useQueryClient();
  const query = useQuery({queryKey: queryKeys.accessibilityPlace(id), queryFn: () => accessibilityApi.place(id)});
  const assess = useApiMutation(() => accessibilityApi.assess({destinationId: id}), {
    onSuccess: result => {
      client.setQueryData(queryKeys.accessibilityAssessment(result.id), result);
      navigation.navigate('AccessibilityResult', {id: result.id});
    },
    onError: e => {
      const {key, params} = accessibilityError(e);
      alert.error(t(key, {...params}));
    },
  });

  if (query.isLoading) {
    return <Loading />;
  }
  const data = query.data;

  return (
    <View style={styles.screen}>
      <BackPill onPress={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{data?.destination.name ?? t('accessibility.title')}</Text>
        <Disclaimer />
        {data ? (
          <>
            <Text style={styles.muted}>{data.destination.address || data.destination.province}</Text>
            <Button
              label={t(assess.isPending ? 'accessibility.check.checking' : 'accessibility.check.forMe')}
              busy={assess.isPending}
              disabled={assess.isPending}
              onPress={() => assess.mutate(undefined)}
            />
            <AnalysisView analysis={data.analysis} />
            <Sources sources={data.sourceReferences} />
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
  muted: {color: colors.faint, fontSize: 13},
});
