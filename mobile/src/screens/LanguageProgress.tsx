import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {ScrollView, Text, TouchableOpacity, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {coachApi, CoachProgress, CoachSessionHead} from '../api';
import {BackPill} from '../components';
import ConfirmModal from '../components/ConfirmModal';
import {Button} from '../components/DisruptionParts';
import {Card, Disclaimer, Failure, styles, Words} from '../components/LanguageParts';
import {queryKeys} from '../hooks/queries';
import {useApiMutation} from '../hooks/useApiMutation';
import {colors} from '../lib/theme';

// AI-013: what was practised: totals, the last 30 days, scenarios, words and every session.
export default function LanguageProgress() {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  const progress = useQuery({queryKey: queryKeys.coachProgress, queryFn: coachApi.progress});

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <BackPill onPress={() => navigation.goBack()} />
      <Text style={styles.title}>{t('languageCoach.progress.title')}</Text>
      <Disclaimer />
      {progress.isError && (
        <>
          <Failure error={progress.error} />
          <Button outline label={t('languageCoach.retry')} onPress={() => progress.refetch()} />
        </>
      )}
      {progress.data && <Summary progress={progress.data} />}
      <History />
    </ScrollView>
  );
}

function Summary({progress}: {progress: CoachProgress}) {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  const most = Math.max(1, ...progress.calendar.map(day => day.answers));
  const languages = [...new Set(progress.vocabulary.map(word => word.language))];
  return (
    <>
      <View style={styles.row}>
        {(['completedSessions', 'practiceDays', 'streak'] as const).map(key => (
          <View key={key} style={styles.stat}>
            <Text style={styles.statValue}>{progress[key]}</Text>
            <Text style={styles.muted}>{t(`languageCoach.progress.${key}`)}</Text>
          </View>
        ))}
      </View>
      <Card title={t('languageCoach.progress.frequency')}>
        <View style={styles.calendar}>
          {progress.calendar.map(day => (
            <View
              key={day.date}
              accessible
              accessibilityLabel={t('languageCoach.progress.day', {date: day.date, count: day.answers})}
              style={[styles.bar, day.answers > 0 && styles.barOn, {height: Math.max(4, (day.answers / most) * 56)}]}
            />
          ))}
        </View>
      </Card>
      <Card title={t('languageCoach.progress.scenarios')}>
        {progress.scenarios.length === 0 && <Text style={styles.muted}>{t('languageCoach.progress.noScenarios')}</Text>}
        {progress.scenarios.map(item => (
          <TouchableOpacity
            key={item.scenarioId}
            accessibilityRole="button"
            accessibilityLabel={`${t('languageCoach.progress.repeat')}: ${item.name}`}
            style={styles.touch}
            onPress={() => navigation.navigate('LanguageCoach', {scenarioId: item.scenarioId})}>
            <Text style={styles.text}>
              {item.name} · {t('languageCoach.progress.times', {count: item.count})}
            </Text>
            <Text style={styles.link}>{t('languageCoach.progress.repeat')}</Text>
          </TouchableOpacity>
        ))}
      </Card>
      <Card title={t('languageCoach.progress.vocabulary')}>
        {languages.length === 0 && <Text style={styles.muted}>{t('languageCoach.progress.noVocabulary')}</Text>}
        {languages.map(language => (
          <View key={language}>
            <Text style={styles.label}>{language.toUpperCase()}</Text>
            <Words words={progress.vocabulary.filter(word => word.language === language)} />
          </View>
        ))}
      </Card>
    </>
  );
}

function History() {
  const {t, i18n} = useTranslation();
  const navigation = useNavigation<any>();
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [removing, setRemoving] = useState<CoachSessionHead>();
  const history = useQuery({queryKey: queryKeys.coachHistoryPage(page), queryFn: () => coachApi.sessions(page)});
  const remove = useApiMutation((id: string) => coachApi.remove(id), {
    onSuccess: () => {
      client.invalidateQueries({queryKey: queryKeys.coachHistory});
      client.invalidateQueries({queryKey: queryKeys.coachProgress});
    },
  });

  return (
    <>
      <Text style={styles.heading}>{t('languageCoach.history.title')}</Text>
      {history.isError && <Failure error={history.error} />}
      {remove.isError && <Failure error={remove.error} />}
      {history.data?.sessions.length === 0 && <Text style={styles.muted}>{t('languageCoach.history.empty')}</Text>}
      {history.data?.sessions.map(session => (
        <Card key={session.id}>
          <View style={styles.row}>
            <View style={styles.flex}>
              <Text style={styles.name}>{session.scenarioName}</Text>
              <Text style={styles.muted}>
                {[
                  new Date(session.startedAt).toLocaleDateString(i18n.language),
                  session.targetLanguage.toUpperCase(),
                  t(`languageCoach.levels.${session.proficiencyLevel}`),
                  t(`languageCoach.history.${session.status}`),
                ].join(' · ')}
              </Text>
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t('languageCoach.history.delete', {name: session.scenarioName})}
              style={styles.touch}
              onPress={() => setRemoving(session)}>
              <Ionicons name="trash-outline" size={18} color={colors.faint} />
            </TouchableOpacity>
          </View>
          <Button
            outline
            label={t(session.status === 'active' ? 'languageCoach.history.continue' : 'languageCoach.history.review')}
            onPress={() => navigation.navigate('LanguageSession', {id: session.id})}
          />
          <Button
            outline
            label={t('languageCoach.progress.repeat')}
            onPress={() =>
              navigation.navigate('LanguageCoach', {
                scenarioId: session.scenarioId,
                targetLanguage: session.targetLanguage,
                level: session.proficiencyLevel,
              })
            }
          />
        </Card>
      ))}
      {page > 1 && <Button outline label={t('languageCoach.history.newer')} onPress={() => setPage(page - 1)} />}
      {history.data?.hasMore && <Button outline label={t('languageCoach.history.older')} onPress={() => setPage(page + 1)} />}
      <ConfirmModal
        visible={!!removing}
        title={t('languageCoach.history.deleteTitle')}
        confirmText={t('languageCoach.history.confirmDelete')}
        onCancel={() => setRemoving(undefined)}
        onConfirm={() => {
          remove.mutate(removing!.id);
          setRemoving(undefined);
        }}
      />
    </>
  );
}
