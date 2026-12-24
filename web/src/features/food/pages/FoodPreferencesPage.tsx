import {FormEvent, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {useNavigate} from 'react-router-dom';
import {IoClose} from 'react-icons/io5';
import {routes} from '@/app/routes';
import BackHeader from '@/components/layout/BackHeader';
import Spinner from '@/components/ui/Spinner';
import {Disclaimer} from '../components/Parts';
import {foodError} from '../errors';
import {useFoodPreferences, useSavePreferences} from '../hooks';
import {type FoodPreferences, PREFERENCE_TYPES, type PreferenceType} from '../types';

const MAX_EXCLUDED = 30;
const MAX_LENGTH = 40;

// AI-010: what the person avoids.
export default function FoodPreferencesPage() {
  const {t} = useTranslation();
  const navigate = useNavigate();
  const query = useFoodPreferences();

  return (
    <>
      <BackHeader title={t('food.preferences.title')} onBack={() => navigate(routes.FoodScreen)} />
      <main className="mx-auto max-w-3xl space-y-4 p-4">
        <Disclaimer />
        {query.isError ? (
          <p role="alert" className="card p-4 text-center text-sm text-slate-600">
            {t(foodError(query.error).key)}
          </p>
        ) : !query.data ? (
          <div className="grid place-items-center p-8">
            <Spinner />
          </div>
        ) : (
          <PreferencesForm initial={query.data} />
        )}
      </main>
    </>
  );
}

function PreferencesForm({initial}: {initial: FoodPreferences}) {
  const {t} = useTranslation();
  const save = useSavePreferences();
  const [types, setTypes] = useState<PreferenceType[]>(initial.preferenceType);
  const [excluded, setExcluded] = useState(initial.excludedIngredients);
  const [draft, setDraft] = useState('');

  const add = () => {
    const value = draft.trim();
    if (value && excluded.length < MAX_EXCLUDED && !excluded.some(item => item.toLowerCase() === value.toLowerCase())) {
      setExcluded([...excluded, value]);
    }
    setDraft('');
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate({preferenceType: types, excludedIngredients: excluded});
  };

  return (
    <form onSubmit={submit} className="card space-y-4 p-4" aria-label={t('food.preferences.title')}>
      <fieldset className="space-y-2">
        <legend className="mb-1.5 text-sm font-medium text-slate-700">{t('food.preferences.diet')}</legend>
        {PREFERENCE_TYPES.map(type => (
          <label key={type} className="flex items-center gap-2 text-sm text-slate-800">
            <input
              type="checkbox"
              className="size-4 accent-brand-700"
              checked={types.includes(type)}
              onChange={() => setTypes(types.includes(type) ? types.filter(item => item !== type) : [...types, type])}
            />
            {t(`food.preferences.types.${type}`)}
          </label>
        ))}
      </fieldset>

      <div>
        <p className="mb-1.5 text-sm font-medium text-slate-700">{t('food.preferences.excluded')}</p>
        <div className="flex gap-2">
          <input
            className="field min-w-0 flex-1"
            aria-label={t('food.preferences.excluded')}
            placeholder={t('food.preferences.excludedPlaceholder')}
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
          <button type="button" className="btn btn-outline" onClick={add}>
            {t('food.preferences.add')}
          </button>
        </div>
        <ul className="mt-2 flex flex-wrap gap-2">
          {excluded.map(item => (
            <li key={item} className="flex items-center gap-1 rounded-full bg-slate-100 py-1 pr-1 pl-3 text-sm">
              {item}
              <button
                type="button"
                aria-label={t('food.preferences.remove', {name: item})}
                onClick={() => setExcluded(excluded.filter(other => other !== item))}
                className="grid size-6 place-items-center rounded-full hover:bg-slate-200">
                <IoClose size={14} />
              </button>
            </li>
          ))}
        </ul>
      </div>

      {save.isError && (
        <p role="alert" className="text-sm text-rose-700">
          {t(foodError(save.error).key)}
        </p>
      )}
      {save.isSuccess && (
        <p role="status" className="text-sm text-emerald-700">
          {t('food.preferences.saved')}
        </p>
      )}
      <button type="submit" className="btn btn-primary w-full" disabled={save.isPending}>
        {t(save.isPending ? 'food.preferences.saving' : 'food.preferences.save')}
      </button>
    </form>
  );
}
