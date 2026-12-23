import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {Image, ScrollView, StyleSheet, Text, View} from 'react-native';
import {useNavigation, useRoute} from '@react-navigation/native';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {DisruptionDetail, RecoverySuggestion, disruptionApi} from '../api';
import {BackPill, Loading} from '../components';
import ConfirmModal from '../components/ConfirmModal';
import {Button, DaysDiff, Disclaimer, TextList} from '../components/DisruptionParts';
import {queryKeys} from '../hooks/queries';
import {useApiMutation} from '../hooks/useApiMutation';
import {alert} from '../lib/alert';
import {formatDate} from '../lib/date';
import {disruptionError} from '../lib/disruption';
import {colors, radius, shadow} from '../lib/theme';

// AI-009: one disruption: what it affects, the recovery scenarios, the preview, apply (after a confirmation) and undo.
export default function Disruption() {
  const {t, i18n} = useTranslation();
  const navigation = useNavigation<any>();
  const {tripId, id} = useRoute<any>().params as {tripId: string; id: string};
  const client = useQueryClient();
  const query = useQuery({queryKey: queryKeys.disruption(id), queryFn: () => disruptionApi.get(id)});
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [asking, setAsking] = useState<'apply' | 'undo' | null>(null);

  // every step answers with the whole disruption; a refusal means the screen is out of date
  const useStep = <T,>(step: (input: T) => Promise<DisruptionDetail>, {changesTrip = false, done = ''} = {}) =>
    useApiMutation(step, {
      onSuccess: detail => {
        client.setQueryData(queryKeys.disruption(id), detail);
        client.invalidateQueries({queryKey: queryKeys.disruptions(tripId)});
        setPreviewId(null);
        if (changesTrip) {
          client.invalidateQueries({queryKey: queryKeys.trip(tripId)});
          alert.success(t(done));
        }
      },
      onError: e => {
        const {key, params} = disruptionError(e);
        alert.error(t(key, params ?? {}));
        client.invalidateQueries({queryKey: queryKeys.disruption(id)});
      },
    });

  const analyze = useStep<void>(() => disruptionApi.analyze(id));
  const suggest = useStep<void>(() => disruptionApi.recoveryOptions(id));
  const apply = useStep((suggestionId: string) => disruptionApi.apply(id, suggestionId), {
    changesTrip: true,
    done: 'disruption.apply.done',
  });
  const undo = useStep<void>(() => disruptionApi.undo(id), {changesTrip: true, done: 'disruption.undo.done'});
  const busy = analyze.isPending || suggest.isPending || apply.isPending || undo.isPending;

  if (query.isLoading) {
    return <Loading />;
  }
  if (!query.data) {
    return (
      <View style={styles.center} accessibilityRole="alert">
        <BackPill onPress={() => navigation.goBack()} />
        <Text style={styles.muted}>{t(disruptionError(query.error).key)}</Text>
        <Button outline label={t('copilot.retry')} onPress={() => query.refetch()} />
      </View>
    );
  }

  const {disruption, suggestions, history, canEdit} = query.data;
  const {analysis} = disruption;
  const applied = disruption.status === 'applied';
  const preview = suggestions.find(s => s.id === previewId && s.preview);
  const date = (value: string) => formatDate(value, i18n.language);

  return (
    <View style={styles.screen}>
      <BackPill onPress={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.content}>
        <Disclaimer />
        <View style={[styles.card, shadow]}>
          <Text style={styles.title}>{disruption.customCategory || t(`disruption.categories.${disruption.category}`)}</Text>
          <Text style={styles.status}>{t(`disruption.status.${disruption.status}`)}</Text>
          <Text style={styles.text}>{disruption.description}</Text>
          <Text style={styles.muted}>
            {[
              t('disruption.userReported'),
              disruption.reportedBy && t('disruption.reportedBy', {name: disruption.reportedBy}),
              disruption.date && date(disruption.date),
              disruption.expectedDelayMinutes !== null && t('disruption.delayValue', {minutes: disruption.expectedDelayMinutes}),
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          {disruption.attachments.length > 0 && (
            <View style={styles.photos}>
              {disruption.attachments.map((url, i) => (
                <Image key={url} source={{uri: url}} accessibilityLabel={t('disruption.photo', {number: i + 1})} style={styles.photo} />
              ))}
            </View>
          )}
          {canEdit && !applied && (
            <Button
              label={t(analyze.isPending ? 'disruption.analysis.running' : analysis ? 'disruption.analysis.again' : 'disruption.analysis.run')}
              busy={analyze.isPending}
              disabled={busy}
              onPress={() => analyze.mutate()}
            />
          )}
          {canEdit && applied && (
            <Button outline label={t('disruption.undo.button')} busy={undo.isPending} disabled={busy} onPress={() => setAsking('undo')} />
          )}
        </View>

        {analysis && (
          <View style={[styles.card, shadow]}>
            <Text style={styles.heading}>{t('disruption.analysis.title')}</Text>
            <Text style={styles.text}>{analysis.summary}</Text>
            <Text style={styles.subheading}>{t('disruption.analysis.affected')}</Text>
            {analysis.affected.length === 0 && <Text style={styles.muted}>{t('disruption.analysis.none')}</Text>}
            {analysis.affected.map(item => (
              <View key={item.activityId} style={styles.affected}>
                <Text style={styles.activity}>{item.name}</Text>
                <Text style={styles.impact}>
                  {t(`disruption.analysis.impact.${item.impact}`)}
                  {item.completed && ` · ${t('disruption.analysis.completed')}`}
                </Text>
                {!!item.explanation && <Text style={styles.text}>{item.explanation}</Text>}
              </View>
            ))}
            <TextList title={t('disruption.analysis.subsequent')} items={analysis.subsequent.map(item => item.name)} />
            <TextList
              title={t('disruption.analysis.dependencies')}
              items={analysis.dependencies.map(item => `${item.from} → ${item.to}${item.reason ? `: ${item.reason}` : ''}`)}
            />
            <TextList title={t('disruption.analysis.conflicts')} items={analysis.conflicts} />
            <TextList
              title={t('disruption.analysis.remaining')}
              items={[analysis.remainingTime, t('disruption.analysis.remainingDays', {count: analysis.remainingDays})].filter(Boolean)}
            />
            <TextList title={t('disruption.analysis.verify')} items={analysis.verify} />
          </View>
        )}

        {analysis && (
          <View>
            <Text style={styles.heading}>{t('disruption.options.title')}</Text>
            {canEdit && !applied && (
              <Button
                label={t(suggest.isPending ? 'disruption.options.running' : suggestions.length ? 'disruption.options.again' : 'disruption.options.run')}
                busy={suggest.isPending}
                disabled={busy}
                onPress={() => suggest.mutate()}
              />
            )}
            {suggestions.map(suggestion => (
              <Scenario
                key={suggestion.id}
                suggestion={suggestion}
                selected={suggestion.id === previewId}
                onPreview={() => setPreviewId(suggestion.id)}
              />
            ))}
          </View>
        )}

        {preview && !applied && (
          <View style={[styles.card, shadow]} testID="disruption-preview">
            <Text style={styles.heading}>{t('disruption.options.previewTitle', {name: preview.title})}</Text>
            {preview.preview!.length === 0 ? (
              <Text style={styles.text}>{t('disruption.options.noChanges')}</Text>
            ) : (
              <DaysDiff days={preview.preview!} />
            )}
            {canEdit && (
              <Button label={t('disruption.apply.button')} busy={apply.isPending} disabled={busy} onPress={() => setAsking('apply')} />
            )}
          </View>
        )}

        {history.length > 0 && <Text style={styles.heading}>{t('disruption.changes.title')}</Text>}
        {history.map(entry => (
          <View key={entry.id} style={[styles.card, shadow]}>
            <Text style={styles.text}>{t('disruption.changes.applied', {name: entry.appliedBy, time: date(entry.appliedAt)})}</Text>
            {!!entry.undoneAt && (
              <Text style={styles.muted}>{t('disruption.changes.undone', {name: entry.undoneBy, time: date(entry.undoneAt)})}</Text>
            )}
            <DaysDiff days={entry.days} />
          </View>
        ))}
      </ScrollView>

      <ConfirmModal
        visible={asking !== null}
        title={t(asking === 'undo' ? 'disruption.undo.title' : 'disruption.apply.title')}
        confirmText={t(asking === 'undo' ? 'disruption.undo.confirm' : 'disruption.apply.confirm')}
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          if (asking === 'undo') {
            undo.mutate();
          } else if (preview) {
            apply.mutate(preview.id);
          }
          setAsking(null);
        }}>
        <Text style={styles.modalText}>{t(asking === 'undo' ? 'disruption.undo.message' : 'disruption.apply.message')}</Text>
      </ConfirmModal>
    </View>
  );
}

function Scenario({suggestion, selected, onPreview}: {suggestion: RecoverySuggestion; selected: boolean; onPreview: () => void}) {
  const {t} = useTranslation();
  const minutes = suggestion.timeImpactMinutes;
  const time =
    minutes === null
      ? t('disruption.options.timeUnknown')
      : minutes === 0
        ? t('disruption.options.timeSame')
        : t(minutes > 0 ? 'disruption.options.timeMore' : 'disruption.options.timeLess', {minutes: Math.abs(minutes)});
  return (
    <View testID={`scenario-${suggestion.scenario}`} style={[styles.card, styles.scenario, shadow, selected && styles.selected]}>
      <Text style={styles.kind}>{t(`disruption.options.scenarios.${suggestion.scenario}`)}</Text>
      <Text style={styles.activity}>{suggestion.title}</Text>
      <Text style={styles.text}>{suggestion.impactSummary}</Text>
      <Text style={styles.muted}>
        {t('disruption.options.timeImpact')}: {time}
      </Text>
      <Text style={styles.muted}>
        {t('disruption.options.cost')}: {t('disruption.options.costUnknown')}
      </Text>
      <TextList
        title={t('disruption.options.changes')}
        items={
          suggestion.proposedChanges.length === 0
            ? [t('disruption.options.noChanges')]
            : suggestion.proposedChanges.map(change =>
              t(`disruption.options.change.${change.type}`, {
                name: change.name,
                day: change.day,
                toDay: change.toDay,
                to: change.replacement?.name,
              }),
            )
        }
      />
      <TextList title={t('disruption.options.pros')} items={suggestion.pros} />
      <TextList title={t('disruption.options.cons')} items={suggestion.cons} />
      <TextList title={t('disruption.options.verify')} items={suggestion.verify} />
      {suggestion.status !== 'proposed' && <Text style={styles.impact}>{t(`disruption.options.${suggestion.status}`)}</Text>}
      {suggestion.stale ? (
        <Text style={styles.impact}>{t('disruption.options.stale')}</Text>
      ) : (
        suggestion.applicable && <Button outline label={t('disruption.options.preview')} onPress={onPreview} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: colors.surface},
  content: {padding: 16, paddingTop: 96, paddingBottom: 40, gap: 12},
  center: {flex: 1, justifyContent: 'center', padding: 28, gap: 10},
  card: {backgroundColor: '#fff', borderRadius: radius.lg, padding: 14},
  scenario: {marginTop: 10, borderWidth: 2, borderColor: 'transparent'},
  selected: {borderColor: colors.primary},
  title: {color: colors.text, fontSize: 19, fontWeight: '700'},
  heading: {color: colors.text, fontSize: 17, fontWeight: '700'},
  subheading: {color: colors.text, fontWeight: '700', marginTop: 10},
  status: {color: colors.primaryDark, fontSize: 12, fontWeight: '700', marginVertical: 4},
  text: {color: colors.text, fontSize: 14, lineHeight: 20, marginTop: 4},
  muted: {color: colors.faint, fontSize: 13, lineHeight: 19, marginTop: 4},
  affected: {borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: 10, marginTop: 6},
  activity: {color: colors.text, fontWeight: '700'},
  impact: {color: '#B45309', fontSize: 12, fontWeight: '700', marginTop: 4},
  kind: {color: colors.primaryDark, fontSize: 12, fontWeight: '700'},
  photos: {flexDirection: 'row', gap: 10, marginTop: 8},
  photo: {width: 72, height: 72, borderRadius: radius.md},
  modalText: {color: colors.text, textAlign: 'center', marginBottom: 14, lineHeight: 20},
});
