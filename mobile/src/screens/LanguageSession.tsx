import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {ScrollView, Text, TextInput, TouchableOpacity, View} from 'react-native';
import {useNavigation, useRoute} from '@react-navigation/native';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {coachApi, CoachMessage, CoachSession} from '../api';
import {BackPill} from '../components';
import ConfirmModal from '../components/ConfirmModal';
import {Button} from '../components/DisruptionParts';
import {Card, Disclaimer, Failure, FeedbackPanel, styles, Words} from '../components/LanguageParts';
import {queryKeys} from '../hooks/queries';
import {useApiMutation} from '../hooks/useApiMutation';
import {colors} from '../lib/theme';

const MAX_MESSAGE = 500;

// AI-013: the roleplay itself: the AI's lines, the learner's answers and the feedback on each.
export default function LanguageSession() {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  const {id} = useRoute<any>().params as {id: string};
  const session = useQuery({queryKey: queryKeys.coachSession(id), queryFn: () => coachApi.session(id)});

  return (
    <View style={styles.screen}>
      <BackPill onPress={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{session.data?.scenarioName ?? t('languageCoach.title')}</Text>
        <Disclaimer emergency={session.data?.category === 'emergency'} />
        {session.isError && (
          <>
            <Failure error={session.error} />
            <Button outline label={t('languageCoach.retry')} onPress={() => session.refetch()} />
          </>
        )}
        {session.data && <Conversation key={session.data.id} session={session.data} />}
      </ScrollView>
    </View>
  );
}

function Conversation({session}: {session: CoachSession}) {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  const client = useQueryClient();
  const [text, setText] = useState('');
  const [hintOpen, setHintOpen] = useState(false);
  const [restarting, setRestarting] = useState(false);
  // the progress screen can stay mounted underneath, so it is told too
  const stale = () => {
    client.invalidateQueries({queryKey: queryKeys.coachHistory});
    client.invalidateQueries({queryKey: queryKeys.coachProgress});
  };

  const send = useApiMutation((content: string) => coachApi.send(session.id, content), {
    onSuccess: turn => {
      client.setQueryData<CoachSession>(queryKeys.coachSession(session.id), {
        ...turn.session,
        messages: [...session.messages, ...turn.messages],
      });
      setText('');
      setHintOpen(false);
      stale();
    },
  });
  const complete = useApiMutation(() => coachApi.complete(session.id), {
    onSuccess: done => {
      client.setQueryData(queryKeys.coachSession(session.id), done);
      stale();
    },
  });
  // the new conversation is opened first, so a failure leaves the old one in place
  const restart = useApiMutation(
    async () => {
      const next = await coachApi.start({
        scenarioId: session.scenarioId,
        sourceLanguage: session.sourceLanguage,
        targetLanguage: session.targetLanguage,
        proficiencyLevel: session.proficiencyLevel,
      });
      if (session.status === 'active') {
        // a leftover old session is harmless: it can be deleted from the history
        await coachApi.remove(session.id).catch(() => {});
      }
      return next;
    },
    {
      onSuccess: next => {
        client.setQueryData(queryKeys.coachSession(next.id), next);
        stale();
        navigation.replace('LanguageSession', {id: next.id});
      },
    },
  );

  const active = session.status === 'active';
  const full = session.turnCount >= session.maxTurns;
  const lastFeedback = [...session.messages].reverse().find(message => message.feedback)?.id;
  const hint = [...session.messages].reverse().find(message => message.role === 'assistant')?.hint;
  const canSend = !!text.trim() && !full && !send.isPending;

  return (
    <>
      <Text style={styles.muted}>
        {t('languageCoach.session.turns', {count: session.turnCount, max: session.maxTurns})} ·{' '}
        {t(`languageCoach.levels.${session.proficiencyLevel}`)}
      </Text>
      {session.messages.map(message => (
        <View key={message.id} style={{gap: 6}}>
          <Bubble message={message} />
          {message.feedback && <FeedbackPanel feedback={message.feedback} initiallyOpen={message.id === lastFeedback} />}
        </View>
      ))}

      {send.isError && <Failure error={send.error} />}
      {complete.isError && <Failure error={complete.error} />}
      {restart.isError && <Failure error={restart.error} />}

      {active ? (
        <Card>
          {full && <Text style={styles.muted}>{t('languageCoach.errors.full')}</Text>}
          {hintOpen && !!hint && <Text style={styles.text}>{hint}</Text>}
          <TextInput
            style={styles.input}
            multiline
            maxLength={MAX_MESSAGE}
            editable={!full}
            accessibilityLabel={t('languageCoach.session.answer')}
            placeholder={t('languageCoach.session.answer')}
            placeholderTextColor={colors.faint}
            value={text}
            onChangeText={setText}
          />
          <Button
            label={t(send.isPending ? 'languageCoach.session.checking' : 'languageCoach.session.send')}
            busy={send.isPending}
            disabled={!canSend}
            onPress={() => send.mutate(text.trim())}
          />
          <Button outline label={t('languageCoach.session.hint')} disabled={!hint} onPress={() => setHintOpen(!hintOpen)} />
          <Button
            outline
            label={t('languageCoach.session.finish')}
            busy={complete.isPending}
            disabled={!session.turnCount || complete.isPending || send.isPending}
            onPress={() => complete.mutate()}
          />
        </Card>
      ) : (
        <Text style={styles.heading}>{t('languageCoach.session.completed')}</Text>
      )}
      <Button
        outline
        label={t(restart.isPending ? 'languageCoach.setup.starting' : 'languageCoach.session.restart')}
        busy={restart.isPending}
        disabled={restart.isPending}
        onPress={() => setRestarting(true)}
      />

      {session.vocabulary.length > 0 && (
        <Card title={t('languageCoach.session.vocabulary')}>
          <Words words={session.vocabulary} />
        </Card>
      )}

      <ConfirmModal
        visible={restarting}
        title={t('languageCoach.session.restartTitle')}
        confirmText={t('languageCoach.session.restart')}
        onCancel={() => setRestarting(false)}
        onConfirm={() => {
          setRestarting(false);
          restart.mutate();
        }}>
        <Text style={styles.muted}>{t(active ? 'languageCoach.session.restartActive' : 'languageCoach.session.restartDone')}</Text>
      </ConfirmModal>
    </>
  );
}

function Bubble({message}: {message: CoachMessage}) {
  const {t} = useTranslation();
  const [translated, setTranslated] = useState(false);
  const mine = message.role === 'user';
  const toggle = t(translated ? 'languageCoach.session.hideTranslation' : 'languageCoach.session.showTranslation');
  return (
    <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
      <Text style={mine ? styles.mineText : styles.theirText}>{message.content}</Text>
      {translated && <Text style={styles.muted}>{message.translation}</Text>}
      {!!message.translation && (
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={toggle} onPress={() => setTranslated(!translated)}>
          <Text style={styles.link}>{toggle}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}
