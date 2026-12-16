import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {useQueryClient} from '@tanstack/react-query';
import {TripDay, WeatherDay, WeatherSuggestion, tripsApi} from '../../api';
import {queryKeys} from '../../hooks/queries';
import {useApiMutation} from '../../hooks/useApiMutation';
import {alert} from '../../lib/alert';
import {suggestErrorKey} from '../../lib/weather';
import {colors, radius} from '../../lib/theme';
import {DayPreview} from '../DayRegeneratePanel';

const norm = (name?: string) => (name ?? '').trim().toLowerCase();
const status = (e: unknown) => (e as {response?: {status?: number}})?.response?.status;
const isNetwork = (e: unknown) => !!(e as {isAxiosError?: boolean})?.isAxiosError && !status(e);

// The AI proposes a change of ONE day because of its weather: indoor activities when the weather is poor, outdoor
// ones when it is good. It only PROPOSES: the day is saved when the person accepts (same save as "Regenerate a day"),
// and the reason is shown next to the proposal.
export default function Suggestion({tripId, day, tripDay}: {tripId: string; day: WeatherDay; tripDay?: TripDay}) {
  const {t} = useTranslation();
  const qc = useQueryClient();
  const [result, setResult] = useState<WeatherSuggestion | null>(null);

  const propose = useApiMutation(() => tripsApi.proposeWeatherSuggestion(tripId, day.dayId), {
    onSuccess: setResult,
    onError: e => alert.error(t(suggestErrorKey(e))),
  });
  const apply = useApiMutation((proposalId: string) => tripsApi.applyDayRegeneration(tripId, proposalId), {
    onSuccess: () => {
      setResult(null);
      qc.invalidateQueries({queryKey: queryKeys.trip(tripId)});
      qc.invalidateQueries({queryKey: queryKeys.trips});
      alert.success(t('trips.weather.ai.applied'));
    },
    onError: e =>
      alert.error(
        t(isNetwork(e) ? 'common.networkError' : status(e) === 404 || status(e) === 409 ? 'trips.dayRegenApplyInvalid' : 'trips.dayRegenApplyFailed'),
      ),
  });

  if (day.status !== 'forecast') {return null;}
  const busy = propose.isPending || apply.isPending;
  const existing = new Set((tripDay?.challenges ?? []).map(c => norm(c.nameLocation)));
  const reason =
    result?.proposal.day.reason?.trim() ||
    (day.warning ? t('trips.weather.ai.fallbackReason', {reasons: day.warning.reasons.map(r => t(`trips.weather.reason.${r}`)).join(', ')}) : '');
  const label = t(day.warning ? 'trips.weather.ai.suggestIndoor' : 'trips.weather.ai.suggestOutdoor');

  return (
    <View style={styles.wrap}>
      <Text style={styles.hint}>{t('trips.weather.ai.hint')}</Text>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={label}
        disabled={busy}
        style={[styles.outline, busy && styles.disabled]}
        onPress={() => {
          setResult(null);
          propose.mutate();
        }}>
        <Ionicons name="sparkles-outline" size={14} color={colors.primaryDark} />
        <Text style={styles.outlineText}>{label}</Text>
      </TouchableOpacity>

      {propose.isPending && <Text style={styles.hint}>{t('trips.weather.ai.loading')}</Text>}

      {result && (
        <View style={styles.preview}>
          <Text style={styles.previewTitle}>{t('trips.dayRegenPreview')}</Text>
          <Text style={styles.hint}>{t('trips.dayRegenPreviewHint')}</Text>
          {!!reason && (
            <Text testID="weather-ai-reason" style={styles.reason}>
              {t('trips.weather.ai.reasonLabel')}: {reason}
            </Text>
          )}
          <DayPreview title={t('trips.dayRegenCurrent')} day={result.current} />
          <DayPreview title={t('trips.dayRegenProposed')} day={result.proposal.day} existing={existing} />
          <View style={styles.actions}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t('trips.dayRegenReject')}
              disabled={apply.isPending}
              style={[styles.button, styles.cancel]}
              onPress={() => {
                // the server forgets it; the itinerary was never changed, so a failure here does not matter
                Promise.resolve(tripsApi.rejectDayRegeneration(tripId, result.proposal.id)).catch(() => undefined);
                setResult(null);
                alert.info(t('trips.dayRegenRejected'));
              }}>
              <Text style={styles.cancelText}>{t('trips.dayRegenReject')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t('trips.dayRegenAccept')}
              disabled={apply.isPending}
              style={[styles.button, apply.isPending && styles.disabled]}
              onPress={() => apply.mutate(result.proposal.id)}>
              <Text style={styles.buttonText}>{t('trips.dayRegenAccept')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {marginTop: 8, gap: 6},
  hint: {fontSize: 12, color: colors.muted},
  outline: {flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.primary},
  outlineText: {color: colors.primaryDark, fontWeight: '600', fontSize: 13},
  preview: {marginTop: 4, padding: 10, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border},
  previewTitle: {fontSize: 15, fontWeight: '700', color: colors.text},
  reason: {marginTop: 6, padding: 8, borderRadius: radius.sm, backgroundColor: '#F5F3FF', color: '#4C1D95'},
  actions: {flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 8},
  button: {paddingVertical: 8, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: colors.primary},
  buttonText: {color: '#fff', fontWeight: '600'},
  cancel: {backgroundColor: colors.surface},
  cancelText: {color: colors.body, fontWeight: '600'},
  disabled: {opacity: 0.6},
});
