import {useMutation, useQueryClient} from '@tanstack/react-query';
import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {IoSparklesOutline} from 'react-icons/io5';
import Toast from '@/components/ui/Toast';
import {apiStatus, connectionErrorKey} from '@/lib/apiClient';
import {tripsApi} from '../../api/tripsApi';
import type {TripDay, WeatherDay, WeatherSuggestion} from '../../types';
import {suggestErrorKey} from '../../weatherUi';
import {DayPreview} from '../DayRegeneratePanel';

const norm = (name?: string) => (name ?? '').trim().toLowerCase();

// The AI proposes a change of ONE day because of its weather: indoor activities when the weather is poor, outdoor
// ones when it is good. It only PROPOSES: the day is saved when the person accepts (same save as "Regenerate a day"),
// and the reason is shown next to the proposal.
export default function WeatherSuggestionPanel({tripId, day, tripDay}: {tripId: string; day: WeatherDay; tripDay?: TripDay}) {
  const {t} = useTranslation();
  const queryClient = useQueryClient();
  const [result, setResult] = useState<WeatherSuggestion | null>(null);
  const notify = (type: 'error' | 'success' | 'info', text2: string) =>
    Toast.show({type, text1: t(type === 'error' ? 'common.failed' : 'common.success'), text2});

  const propose = useMutation({
    mutationFn: () => tripsApi.proposeWeatherSuggestion(tripId, day.dayId),
    onSuccess: setResult,
    onError: error => notify('error', t(suggestErrorKey(error))),
  });
  const apply = useMutation({
    mutationFn: (proposalId: string) => tripsApi.applyDayRegeneration(tripId, proposalId),
    onSuccess: () => {
      setResult(null);
      queryClient.invalidateQueries({queryKey: ['trip', tripId]});
      queryClient.invalidateQueries({queryKey: ['trips']});
      notify('success', t('trips.weather.ai.applied'));
    },
    onError: error =>
      notify(
        'error',
        t(connectionErrorKey(error) ?? (apiStatus(error) === 404 || apiStatus(error) === 409 ? 'trips.dayRegen.applyInvalid' : 'trips.dayRegen.applyFailed')),
      ),
  });

  if (day.status !== 'forecast') {
    return null;
  }
  const poor = Boolean(day.warning);
  const existing = new Set((tripDay?.challenges ?? []).map(c => norm(c.nameLocation)));
  const reason =
    result?.proposal.day.reason?.trim() ||
    (day.warning ? t('trips.weather.ai.fallbackReason', {reasons: day.warning.reasons.map(r => t(`trips.weather.reason.${r}`)).join(', ')}) : '');

  return (
    <div className="space-y-2" role="group" aria-label={t('trips.weather.ai.title')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">{t('trips.weather.ai.hint')}</p>
        <button
          type="button"
          className="btn btn-outline px-3 py-1.5 text-xs"
          disabled={propose.isPending || apply.isPending}
          onClick={() => {
            setResult(null);
            propose.mutate();
          }}>
          <IoSparklesOutline size={14} />
          {t(poor ? 'trips.weather.ai.suggestIndoor' : 'trips.weather.ai.suggestOutdoor')}
        </button>
      </div>

      {propose.isPending && <p className="text-sm text-slate-500">{t('trips.weather.ai.loading')}</p>}

      {result && (
        <div className="space-y-3 rounded-xl border border-slate-200 p-3" role="group" aria-label={t('trips.dayRegen.previewTitle')}>
          <div>
            <h4 className="font-semibold text-slate-900">{t('trips.dayRegen.previewTitle')}</h4>
            <p className="text-xs text-slate-500">{t('trips.dayRegen.previewHint')}</p>
          </div>
          {reason && (
            <p className="rounded-lg bg-violet-50 p-2 text-sm text-violet-900" data-testid="weather-ai-reason">
              <span className="font-semibold">{t('trips.weather.ai.reasonLabel')}: </span>
              {reason}
            </p>
          )}
          <div className="grid gap-3 md:grid-cols-2">
            <DayPreview title={t('trips.dayRegen.current')} day={result.current} />
            <DayPreview title={t('trips.dayRegen.proposed')} day={result.proposal.day} existing={existing} />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="btn btn-outline px-4 py-2 text-sm"
              disabled={apply.isPending}
              onClick={() => {
                // the server forgets it; the itinerary was never changed, so a failure here does not matter
                Promise.resolve(tripsApi.rejectDayRegeneration(tripId, result.proposal.id)).catch(() => undefined);
                setResult(null);
                notify('info', t('trips.dayRegen.rejected'));
              }}>
              {t('trips.dayRegen.reject')}
            </button>
            <button type="button" className="btn btn-primary px-4 py-2 text-sm" disabled={apply.isPending} onClick={() => apply.mutate(result.proposal.id)}>
              {apply.isPending ? t('trips.dayRegen.saving') : t('trips.dayRegen.accept')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
