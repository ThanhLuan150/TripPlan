import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {ScrollView, Text, TouchableOpacity} from 'react-native';
import {useNavigation, useRoute} from '@react-navigation/native';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {CoachCatalogue, coachApi, CoachLevel, CoachStartInput} from '../api';
import {BackPill} from '../components';
import {Button} from '../components/DisruptionParts';
import {Card, Choice, Disclaimer, Failure, styles} from '../components/LanguageParts';
import {queryKeys} from '../hooks/queries';
import {useApiMutation} from '../hooks/useApiMutation';
import {shadow} from '../lib/theme';

type Params = {scenarioId?: string; targetLanguage?: string; level?: CoachLevel};

// AI-013: pick a situation, the languages and the difficulty; params repeat an earlier one.
export default function LanguageCoach() {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  const catalogue = useQuery({queryKey: queryKeys.coachCatalogue, queryFn: coachApi.catalogue});

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <BackPill onPress={() => navigation.goBack()} />
      <Text style={styles.title}>{t('languageCoach.title')}</Text>
      <Disclaimer />
      <Button outline label={t('languageCoach.progress.open')} onPress={() => navigation.navigate('LanguageProgress')} />
      {catalogue.isError && (
        <>
          <Failure error={catalogue.error} />
          <Button outline label={t('languageCoach.retry')} onPress={() => catalogue.refetch()} />
        </>
      )}
      {catalogue.data &&
        (catalogue.data.enabled ? (
          <Setup catalogue={catalogue.data} />
        ) : (
          <Text style={styles.muted}>{t('languageCoach.errors.disabled')}</Text>
        ))}
    </ScrollView>
  );
}

function Setup({catalogue}: {catalogue: CoachCatalogue}) {
  const {t, i18n} = useTranslation();
  const navigation = useNavigation<any>();
  const params = (useRoute<any>().params ?? {}) as Params;
  const client = useQueryClient();
  const [scenarioId, setScenarioId] = useState(params.scenarioId ?? '');
  const [source, setSource] = useState(i18n.language.split('-')[0]);
  const [picked, setTarget] = useState(params.targetLanguage ?? '');
  const [level, setLevel] = useState<CoachLevel | ''>(params.level ?? '');
  const start = useApiMutation((input: CoachStartInput) => coachApi.start(input), {
    onSuccess: session => {
      client.setQueryData(queryKeys.coachSession(session.id), session);
      client.invalidateQueries({queryKey: queryKeys.coachHistory});
      navigation.navigate('LanguageSession', {id: session.id});
    },
  });

  const scenario = catalogue.scenarios.find(item => item.id === scenarioId);
  // only languages the scenario offers, and never the learner's own
  const targets = catalogue.targetLanguages.filter(
    ({code}) => code !== source && (!scenario || scenario.supportedLanguages.includes(code)),
  );
  const target = targets.some(({code}) => code === picked) ? picked : (targets[0]?.code ?? '');
  const wanted = level || scenario?.difficulty;
  const difficulty = wanted && catalogue.levels.includes(wanted) ? wanted : catalogue.levels[0];

  return (
    <>
      <Text style={styles.heading}>{t('languageCoach.setup.scenario')}</Text>
      {catalogue.scenarios.length === 0 && <Text style={styles.muted}>{t('languageCoach.setup.empty')}</Text>}
      {catalogue.scenarios.map(item => (
        <TouchableOpacity
          key={item.id}
          accessibilityRole="button"
          accessibilityLabel={item.name}
          accessibilityState={{selected: item.id === scenarioId}}
          style={[styles.card, shadow, item.id === scenarioId && styles.selected]}
          onPress={() => {
            setScenarioId(item.id);
            setLevel('');
          }}>
          <Text style={styles.name}>{item.name}</Text>
          <Text style={styles.muted}>{item.description}</Text>
          <Text style={styles.link}>{t(`languageCoach.levels.${item.difficulty}`)}</Text>
        </TouchableOpacity>
      ))}
      <Card>
        <Choice
          label={t('languageCoach.setup.source')}
          icon="person-outline"
          value={source}
          items={catalogue.sourceLanguages}
          onPick={setSource}
        />
        <Choice label={t('languageCoach.setup.target')} icon="language-outline" value={target} items={targets} onPick={setTarget} />
        <Choice
          label={t('languageCoach.setup.level')}
          icon="speedometer-outline"
          value={difficulty}
          items={catalogue.levels.map(code => ({code, name: t(`languageCoach.levels.${code}`)}))}
          onPick={code => setLevel(code as CoachLevel)}
        />
        {start.isError && <Failure error={start.error} />}
        <Button
          label={t(start.isPending ? 'languageCoach.setup.starting' : 'languageCoach.setup.start')}
          busy={start.isPending}
          disabled={!scenario || !target || start.isPending}
          onPress={() =>
            start.mutate({scenarioId: scenario!.id, sourceLanguage: source, targetLanguage: target, proficiencyLevel: difficulty})
          }
        />
      </Card>
    </>
  );
}
