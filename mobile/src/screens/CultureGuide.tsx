import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {ActivityIndicator, ScrollView, Text, TouchableOpacity, View} from 'react-native';
import {useNavigation, useRoute} from '@react-navigation/native';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {culturalApi, CulturalSection} from '../api';
import {BackPill} from '../components';
import {Card, Disclaimer, Failure, Items, Sources, styles} from '../components/CulturalParts';
import {Button} from '../components/DisruptionParts';
import {queryKeys} from '../hooks/queries';
import {useApiMutation} from '../hooks/useApiMutation';
import {colors} from '../lib/theme';

// AI-012: one guide: cards per category, the everyday situations, mistakes and what the statements rest on.
export default function CultureGuide() {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  const {id} = useRoute<any>().params as {id: string};
  const client = useQueryClient();
  const guide = useQuery({queryKey: queryKeys.culturalGuide(id), queryFn: () => culturalApi.guide(id)});
  const save = useApiMutation((saved: boolean) => culturalApi.save(id, saved), {
    onSuccess: result => {
      client.setQueryData(queryKeys.culturalGuide(id), result);
      client.invalidateQueries({queryKey: queryKeys.culturalGuides});
    },
  });
  const data = guide.data;

  return (
    <View style={styles.screen}>
      <BackPill onPress={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{data?.destinationName ?? t('cultural.title')}</Text>
        <Disclaimer />
        {guide.isError && (
          <>
            <Failure error={guide.error} />
            <Button outline label={t('cultural.retry')} onPress={() => guide.refetch()} />
          </>
        )}
        {guide.isLoading && <ActivityIndicator color={colors.primary} />}
        {data && (
          <>
            <Button
              outline={data.saved}
              label={t(data.saved ? 'cultural.guide.saved' : 'cultural.guide.save')}
              busy={save.isPending}
              disabled={save.isPending}
              onPress={() => save.mutate(!data.saved)}
            />
            {save.isError && <Failure error={save.error} />}
            <Button
              outline
              label={t('cultural.ask.open')}
              onPress={() => navigation.navigate('CultureAsk', {destination: data.destinationName, countryCode: data.countryCode})}
            />
            {data.stale && <Text style={styles.warning}>{t('cultural.guide.stale')}</Text>}
            {!!data.content.overview && (
              <Card>
                <Text style={styles.text}>{data.content.overview}</Text>
              </Card>
            )}
            {data.content.personal.length > 0 && (
              <Card title={t('cultural.guide.personal')}>
                <Items items={data.content.personal} />
              </Card>
            )}
            <Sections title={t('cultural.guide.categories')} prefix="cultural.categories" sections={data.content.categories} />
            <Sections title={t('cultural.guide.scenarios')} prefix="cultural.scenarios" sections={data.content.scenarios} />
            {data.content.mistakes.length > 0 && (
              <Card title={t('cultural.guide.mistakes')}>
                <Items items={data.content.mistakes} />
              </Card>
            )}
            <Sources sources={data.sourceReferences} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

// one card per category / situation, opened one at a time
function Sections({title, prefix, sections}: {title: string; prefix: string; sections: CulturalSection[]}) {
  const {t} = useTranslation();
  const [open, setOpen] = useState<string>();
  if (sections.length === 0) {
    return null;
  }
  return (
    <>
      <Text style={styles.heading}>{title}</Text>
      {sections.map(({key, items}) => (
        <Card key={key}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t(`${prefix}.${key}`)}
            accessibilityState={{expanded: open === key}}
            style={styles.touch}
            onPress={() => setOpen(open === key ? undefined : key)}>
            <Text style={styles.name}>{t(`${prefix}.${key}`)}</Text>
            <Text style={styles.muted}>{t('cultural.guide.tips', {count: items.length})}</Text>
          </TouchableOpacity>
          {open === key && <Items items={items} />}
        </Card>
      ))}
    </>
  );
}
