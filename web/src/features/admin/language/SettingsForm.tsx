import {FormEvent, useState} from 'react';
import {useTranslation} from 'react-i18next';
import DropdownSelect from '@/components/ui/DropdownSelect';
import Field from '@/components/ui/Field';
import {apiMessage} from '@/lib/apiClient';
import AdminCard from '../components/AdminCard';
import {adminButton, adminInput} from '../components/styles';
import {useAdminFormat} from '../hooks/useAdminFormat';
import {useAdminToast} from '../hooks/useAdminToast';
import {wholeNumber} from '../travelAssistant/settings';
import {putCoachSettings} from './api';
import {useCoachChange} from './hooks';
import LanguageChecks from './LanguageChecks';
import type {CoachNumberField, CoachOverview, LevelSetting} from './types';

const NUMBERS: CoachNumberField[] = ['hourlyLimit', 'dailyLimit', 'timeoutSeconds', 'maxTurns'];

// Switch, languages, difficulty levels, limits and model of the coach.
export default function SettingsForm({data}: {data: CoachOverview}) {
  const {t} = useTranslation();
  const format = useAdminFormat();
  const toast = useAdminToast();
  const save = useCoachChange(putCoachSettings);
  const {settings, bounds, provider, languages} = data;
  const initial = {
    enabled: settings.enabled,
    targetLanguages: settings.targetLanguages,
    levels: settings.levels,
    preferredModel: settings.preferredModel,
    hourlyLimit: String(settings.hourlyLimit),
    dailyLimit: String(settings.dailyLimit),
    timeoutSeconds: String(settings.timeoutSeconds),
    maxTurns: String(settings.maxTurns),
  };
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState<string>();

  const invalid = (field: CoachNumberField) => {
    const value = wholeNumber(draft[field]);
    return !(value >= bounds[field][0] && value <= bounds[field][1]);
  };
  const dailyTooLow = !invalid('hourlyLimit') && !invalid('dailyLimit') && wholeNumber(draft.dailyLimit) < wholeNumber(draft.hourlyLimit);
  const errorOf = (field: CoachNumberField) =>
    invalid(field)
      ? t('admin.travelAssistant.errors.range', {min: bounds[field][0], max: bounds[field][1]})
      : field === 'dailyLimit' && dailyTooLow
        ? t('admin.travelAssistant.errors.dailyBelowHourly')
        : undefined;
  const valid = !NUMBERS.some(invalid) && !dailyTooLow && draft.targetLanguages.length > 0 && draft.levels.some(level => level.enabled);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);

  const setLevel = (key: string, change: Partial<LevelSetting>) =>
    setDraft({...draft, levels: draft.levels.map(level => (level.key === key ? {...level, ...change} : level))});

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    if (!valid || !dirty) {
      return;
    }
    save.mutate(
      {
        enabled: draft.enabled,
        targetLanguages: draft.targetLanguages,
        levels: draft.levels,
        preferredModel: draft.preferredModel,
        ...Object.fromEntries(NUMBERS.map(field => [field, wholeNumber(draft[field])])),
      },
      {
        onSuccess: () => toast.done(t('admin.languageCoach.settings.saved')),
        onError: e2 => setError(apiMessage(e2) ?? t('admin.common.tryAgain')),
      },
    );
  };

  return (
    <form onSubmit={submit} noValidate aria-label={t('admin.languageCoach.settings.title')}>
      <AdminCard title={t('admin.languageCoach.settings.title')} description={t('admin.languageCoach.settings.hint')}>
        <div className="space-y-5 p-5">
          {error && (
            <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {error}
            </p>
          )}
          <label className="flex items-center gap-3 text-sm font-medium text-slate-800">
            <input
              type="checkbox"
              className="size-4 accent-brand-700"
              checked={draft.enabled}
              onChange={e => setDraft({...draft, enabled: e.target.checked})}
            />
            {t('admin.languageCoach.settings.enabled')}
          </label>
          <LanguageChecks
            label={t('admin.languageCoach.settings.targetLanguages')}
            languages={languages}
            value={draft.targetLanguages}
            onChange={targetLanguages => setDraft({...draft, targetLanguages})}
          />
          {draft.levels.map(level => (
            <div key={level.key} className="space-y-1">
              <label className="flex items-center gap-2 text-sm font-medium text-slate-800">
                <input
                  type="checkbox"
                  className="size-4 accent-brand-700"
                  checked={level.enabled}
                  onChange={e => setLevel(level.key, {enabled: e.target.checked})}
                />
                {t(`languageCoach.levels.${level.key}`)}
              </label>
              <textarea
                rows={2}
                maxLength={500}
                aria-label={t('admin.languageCoach.settings.instruction', {level: t(`languageCoach.levels.${level.key}`)})}
                value={level.instruction}
                onChange={e => setLevel(level.key, {instruction: e.target.value})}
                className={`${adminInput} h-auto py-2`}
              />
            </div>
          ))}
          <Field label={t('admin.languageCoach.settings.preferredModel')}>
            <DropdownSelect
              label={t('admin.languageCoach.settings.preferredModel')}
              value={draft.preferredModel}
              onChange={preferredModel => setDraft({...draft, preferredModel})}
              options={[
                {value: '', label: t('admin.languageCoach.settings.defaultModel')},
                ...provider.models.map(model => ({value: model, label: model})),
              ]}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-4">
            {NUMBERS.map(field => (
              <Field key={field} label={t(`admin.languageCoach.settings.${field}`)} htmlFor={`coach-${field}`} error={errorOf(field)}>
                <input
                  id={`coach-${field}`}
                  type="number"
                  inputMode="numeric"
                  min={bounds[field][0]}
                  max={bounds[field][1]}
                  aria-invalid={!!errorOf(field)}
                  value={draft[field]}
                  onChange={e => setDraft({...draft, [field]: e.target.value})}
                  className={adminInput}
                />
              </Field>
            ))}
          </div>
          <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-500">
              {settings.updatedAt
                ? t('admin.travelAssistant.settings.updated', {by: settings.updatedBy || '-', time: format.dateTime(settings.updatedAt)})
                : t('admin.travelAssistant.settings.neverChanged')}
            </p>
            <div className="flex gap-2">
              <button type="button" className={adminButton.secondary} disabled={!dirty || save.isPending} onClick={() => setDraft(initial)}>
                {t('admin.settings.reset')}
              </button>
              <button type="submit" className={adminButton.primary} disabled={!dirty || !valid || save.isPending}>
                {save.isPending ? t('admin.users.dialogs.saving') : t('admin.settings.save')}
              </button>
            </div>
          </div>
        </div>
      </AdminCard>
    </form>
  );
}
