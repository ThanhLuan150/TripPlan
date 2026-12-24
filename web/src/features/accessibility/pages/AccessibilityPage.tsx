import {FormEvent, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {Link, useNavigate, useSearchParams} from 'react-router-dom';
import {routes} from '@/app/routes';
import BackHeader from '@/components/layout/BackHeader';
import DropdownSelect from '@/components/ui/DropdownSelect';
import {provices} from '@/features/trips/data/provinces';
import {Disclaimer, Failure, Loading} from '../components/Parts';
import {useAssess, useCategories, useCategoryLabel, usePlaces, usePreferences} from '../hooks';

export const MAX_COMPARE = 4;

// AI-011: check a place, and browse places by what is recorded about them.
export default function AccessibilityPage() {
  const {t} = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const label = useCategoryLabel();
  const preferences = usePreferences();
  const assess = useAssess();
  const [name, setName] = useState(params.get('name') ?? '');
  const [province, setProvince] = useState(params.get('province') ?? '');

  const provinces = [...new Set([province, ...provices])].filter(Boolean);
  const chosen = preferences.data ? [...preferences.data.requirements.map(key => label(key)), ...preferences.data.customRequirements] : [];

  const check = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) {
      assess.mutate(
        {name: name.trim(), province: province || undefined},
        {onSuccess: result => navigate(routes.AccessibilityAssessmentScreen(result.id))},
      );
    }
  };

  return (
    <>
      <BackHeader title={t('accessibility.title')} onBack={() => navigate(routes.Home)} />
      <main className="mx-auto max-w-3xl space-y-4 p-4">
        <Disclaimer />

        <section aria-label={t('accessibility.needs.title')} className="card space-y-2 p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900">{t('accessibility.needs.title')}</h2>
            <Link to={routes.AccessibilityPreferences} className="text-sm font-medium text-brand-700 hover:underline">
              {t('accessibility.needs.edit')}
            </Link>
          </div>
          {chosen.length ? (
            <ul className="flex flex-wrap gap-1.5">
              {chosen.map(item => (
                <li key={item} className="rounded-full bg-brand-100 px-2.5 py-1 text-xs font-medium text-brand-700">
                  {item}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">{t('accessibility.needs.none')}</p>
          )}
        </section>

        <form onSubmit={check} className="card space-y-3 p-4" aria-label={t('accessibility.check.title')}>
          <h2 className="text-sm font-semibold text-slate-900">{t('accessibility.check.title')}</h2>
          <input
            className="field w-full"
            aria-label={t('accessibility.check.name')}
            placeholder={t('accessibility.check.name')}
            maxLength={200}
            value={name}
            onChange={e => setName(e.target.value)}
          />
          <DropdownSelect
            label={t('accessibility.check.province')}
            value={province}
            onChange={setProvince}
            options={[{value: '', label: t('accessibility.check.anyProvince')}, ...provinces.map(item => ({value: item, label: item}))]}
          />
          {assess.isError && <Failure error={assess.error} />}
          <button type="submit" className="btn btn-primary w-full" disabled={!name.trim() || assess.isPending}>
            {t(assess.isPending ? 'accessibility.check.checking' : 'accessibility.check.submit')}
          </button>
        </form>

        <Places province={province} />
      </main>
    </>
  );
}

function Places({province}: {province: string}) {
  const {t} = useTranslation();
  const navigate = useNavigate();
  const label = useCategoryLabel();
  const categories = useCategories();
  const [q, setQ] = useState('');
  const [features, setFeatures] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const places = usePlaces(q.trim(), province, features);

  const toggle = (list: string[], value: string) => (list.includes(value) ? list.filter(item => item !== value) : [...list, value]);

  return (
    <section aria-label={t('accessibility.places.title')} className="space-y-3">
      <h2 className="text-sm font-semibold text-slate-900">{t('accessibility.places.title')}</h2>
      <input
        type="search"
        className="field w-full"
        aria-label={t('accessibility.places.search')}
        placeholder={t('accessibility.places.search')}
        maxLength={100}
        value={q}
        onChange={e => setQ(e.target.value)}
      />
      <fieldset className="flex flex-wrap gap-2">
        <legend className="mb-1.5 text-xs text-slate-500">{t('accessibility.places.filters')}</legend>
        {categories.data?.map(category => (
          <label
            key={category.key}
            className={`flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs ${
              features.includes(category.key) ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-slate-200 text-slate-700'
            }`}>
            <input
              type="checkbox"
              className="sr-only"
              checked={features.includes(category.key)}
              onChange={() => setFeatures(toggle(features, category.key))}
            />
            {label(category.key)}
          </label>
        ))}
      </fieldset>

      {places.isError ? (
        <Failure error={places.error} />
      ) : !places.data ? (
        <Loading />
      ) : places.data.length === 0 ? (
        <p className="card p-4 text-center text-sm text-slate-500">{t('accessibility.places.empty')}</p>
      ) : (
        <ul className="space-y-2">
          {places.data.map(place => (
            <li key={place.id} className="card flex items-start gap-3 p-3">
              <input
                type="checkbox"
                className="mt-1 size-4 accent-brand-700"
                aria-label={t('accessibility.places.select', {name: place.name})}
                checked={selected.includes(place.id)}
                disabled={!selected.includes(place.id) && selected.length >= MAX_COMPARE}
                onChange={() => setSelected(toggle(selected, place.id))}
              />
              <div className="min-w-0 flex-1 space-y-1">
                <Link to={routes.AccessibilityPlaceScreen(place.id)} className="font-medium text-slate-900 hover:underline">
                  {place.name}
                </Link>
                <p className="text-xs text-slate-500">
                  {place.province}
                  {` · ${t(place.verified ? 'accessibility.places.verified' : 'accessibility.places.unverified')}`}
                </p>
                <ul className="flex flex-wrap gap-1">
                  {place.features.map(key => (
                    <li key={key} className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-900">
                      {place.unverified.includes(key) ? t('accessibility.places.unverifiedMark', {name: label(key)}) : label(key)}
                    </li>
                  ))}
                  {place.barriers.map(key => (
                    <li key={key} className="rounded-full bg-rose-50 px-2 py-0.5 text-xs text-rose-900">
                      {t('accessibility.places.barrier', {
                        name: place.unverified.includes(key) ? t('accessibility.places.unverifiedMark', {name: label(key)}) : label(key),
                      })}
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ul>
      )}

      <button
        type="button"
        className="btn btn-outline w-full"
        disabled={selected.length < 2}
        onClick={() => navigate(`${routes.AccessibilityCompare}?ids=${selected.join(',')}`)}>
        {t('accessibility.places.compare', {count: selected.length})}
      </button>
    </section>
  );
}
