import {FormEvent, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {useNavigate} from 'react-router-dom';
import {IoClose} from 'react-icons/io5';
import {routes} from '@/app/routes';
import BackHeader from '@/components/layout/BackHeader';
import {Failure, Loading} from '../components/Parts';
import {accessibilityError} from '../errors';
import {useCategories, useCategoryLabel, usePreferences, useSavePreferences} from '../hooks';
import type {Category, Preferences} from '../types';

const MAX_CUSTOM = 5;
const MAX_LENGTH = 120;

// AI-011: what the person needs. Private, and no diagnosis is asked.
export default function AccessibilityPreferencesPage() {
  const {t} = useTranslation();
  const navigate = useNavigate();
  const preferences = usePreferences();
  const categories = useCategories();
  const error = preferences.error ?? categories.error;

  return (
    <>
      <BackHeader title={t('accessibility.preferences.title')} onBack={() => navigate(routes.AccessibilityScreen)} />
      <main className="mx-auto max-w-3xl space-y-4 p-4">
        <p role="note" className="rounded-xl bg-sky-50 px-3 py-2 text-sm text-sky-900">
          {t('accessibility.preferences.privacy')}
        </p>
        {error ? (
          <Failure error={error} />
        ) : !preferences.data || !categories.data ? (
          <Loading />
        ) : (
          <PreferencesForm initial={preferences.data} categories={categories.data} />
        )}
      </main>
    </>
  );
}

function PreferencesForm({initial, categories}: {initial: Preferences; categories: Category[]}) {
  const {t} = useTranslation();
  const label = useCategoryLabel();
  const save = useSavePreferences();
  // one an admin has switched off since is dropped instead of being refused on save
  const [requirements, setRequirements] = useState(initial.requirements.filter(key => categories.some(c => c.key === key)));
  const [custom, setCustom] = useState(initial.customRequirements);
  const [draft, setDraft] = useState('');

  const add = () => {
    const value = draft.trim();
    if (value && custom.length < MAX_CUSTOM && !custom.some(item => item.toLowerCase() === value.toLowerCase())) {
      setCustom([...custom, value]);
    }
    setDraft('');
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate({requirements, customRequirements: custom});
  };

  return (
    <form onSubmit={submit} className="card space-y-4 p-4" aria-label={t('accessibility.preferences.title')}>
      <fieldset className="space-y-2">
        <legend className="mb-1.5 text-sm font-medium text-slate-700">{t('accessibility.preferences.requirements')}</legend>
        {categories.map(category => (
          <label key={category.key} className="flex items-center gap-2 text-sm text-slate-800">
            <input
              type="checkbox"
              className="size-4 accent-brand-700"
              checked={requirements.includes(category.key)}
              onChange={() =>
                setRequirements(
                  requirements.includes(category.key) ? requirements.filter(key => key !== category.key) : [...requirements, category.key],
                )
              }
            />
            {label(category.key)}
          </label>
        ))}
      </fieldset>

      <div>
        <p className="mb-1.5 text-sm font-medium text-slate-700">{t('accessibility.preferences.custom')}</p>
        <div className="flex gap-2">
          <input
            className="field min-w-0 flex-1"
            aria-label={t('accessibility.preferences.custom')}
            placeholder={t('accessibility.preferences.customPlaceholder')}
            maxLength={MAX_LENGTH}
            value={draft}
            onChange={e => setDraft(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault();
                add();
              }
            }}
          />
          <button type="button" className="btn btn-outline" onClick={add} disabled={custom.length >= MAX_CUSTOM}>
            {t('accessibility.preferences.add')}
          </button>
        </div>
        <ul className="mt-2 flex flex-wrap gap-2">
          {custom.map(item => (
            <li key={item} className="flex items-center gap-1 rounded-full bg-slate-100 py-1 pr-1 pl-3 text-sm">
              {item}
              <button
                type="button"
                aria-label={t('accessibility.preferences.remove', {name: item})}
                onClick={() => setCustom(custom.filter(other => other !== item))}
                className="grid size-6 place-items-center rounded-full hover:bg-slate-200">
                <IoClose size={14} />
              </button>
            </li>
          ))}
        </ul>
      </div>

      {save.isError && (
        <p role="alert" className="text-sm text-rose-700">
          {t(accessibilityError(save.error).key)}
        </p>
      )}
      {save.isSuccess && (
        <p role="status" className="text-sm text-emerald-700">
          {t('accessibility.preferences.saved')}
        </p>
      )}
      <button type="submit" className="btn btn-primary w-full" disabled={save.isPending}>
        {t(save.isPending ? 'accessibility.preferences.saving' : 'accessibility.preferences.save')}
      </button>
    </form>
  );
}
