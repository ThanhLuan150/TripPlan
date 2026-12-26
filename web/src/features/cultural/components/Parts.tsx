import {useTranslation} from 'react-i18next';
import {IoInformationCircleOutline} from 'react-icons/io5';
import DropdownSelect from '@/components/ui/DropdownSelect';
import Spinner from '@/components/ui/Spinner';
import {culturalError} from '../errors';
import type {CulturalItem, CulturalSource, Options} from '../types';

// Always on screen: customs vary, and this is not legal advice.
export function Disclaimer() {
  const {t} = useTranslation();
  return (
    <p role="note" className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
      <IoInformationCircleOutline size={18} className="mt-0.5 shrink-0" aria-hidden />
      {t('cultural.disclaimer')}
    </p>
  );
}

export function Failure({error}: {error: unknown}) {
  const {t} = useTranslation();
  const {key, params} = culturalError(error);
  return (
    <p role="alert" className="card p-4 text-center text-sm text-rose-700">
      {t(key, params)}
    </p>
  );
}

export function Loading() {
  return (
    <div className="grid place-items-center p-8">
      <Spinner />
    </div>
  );
}

const TYPE_TONE = {
  law: 'bg-rose-100 text-rose-800',
  custom: 'bg-sky-100 text-sky-800',
  recommendation: 'bg-slate-100 text-slate-700',
};

// A statement never stands alone: whether it is law, custom or advice, and what it rests on, is written under it.
export function Items({items}: {items: CulturalItem[]}) {
  const {t} = useTranslation();
  return (
    <ul className="space-y-3">
      {items.map(item => (
        <li key={item.text} className="space-y-1">
          <p className="text-sm text-slate-800">{item.text}</p>
          <p className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className={`rounded-full px-2 py-0.5 font-semibold ${TYPE_TONE[item.type]}`}>{t(`cultural.types.${item.type}`)}</span>
            <span className="text-slate-500">{t(`cultural.basis.${item.basis}`)}</span>
            {item.verifyLocally && <span className="font-medium text-amber-700">{t('cultural.verifyLocally')}</span>}
          </p>
        </li>
      ))}
    </ul>
  );
}

export function Sources({sources}: {sources: CulturalSource[]}) {
  const {t} = useTranslation();
  return (
    <section aria-label={t('cultural.sources.title')} className="card space-y-2 p-4">
      <h2 className="text-sm font-semibold text-slate-900">{t('cultural.sources.title')}</h2>
      {sources.length === 0 ? (
        <p className="text-sm text-slate-500">{t('cultural.sources.none')}</p>
      ) : (
        <ul className="space-y-1 text-sm text-slate-700">
          {sources.map(source => (
            <li key={source.id}>
              {source.url ? (
                <a href={source.url} target="_blank" rel="noopener noreferrer" className="font-medium text-brand-700 hover:underline">
                  {source.name}
                </a>
              ) : (
                <span className="font-medium">{source.name}</span>
              )}
              <span className="text-xs text-slate-500">
                {` — ${[source.publisher, t(`cultural.basis.${source.kind}`)].filter(Boolean).join(', ')}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export interface Place {
  destination: string;
  countryCode: string;
  language: string;
}

// Destination, country and language of the answer: the same three on the guide and the question form.
export function PlaceFields({value, onChange, options}: {value: Place; onChange: (value: Place) => void; options?: Options}) {
  const {t} = useTranslation();
  return (
    <>
      <input
        className="field w-full"
        aria-label={t('cultural.form.destination')}
        placeholder={t('cultural.form.destination')}
        maxLength={120}
        value={value.destination}
        onChange={e => onChange({...value, destination: e.target.value})}
      />
      <div className="grid gap-2 sm:grid-cols-2">
        <DropdownSelect
          label={t('cultural.form.country')}
          value={value.countryCode}
          onChange={countryCode => onChange({...value, countryCode})}
          options={(options?.countries ?? []).map(({code, name}) => ({value: code, label: name}))}
        />
        <DropdownSelect
          label={t('cultural.form.language')}
          value={value.language}
          onChange={language => onChange({...value, language})}
          options={(options?.languages ?? []).map(({code, name}) => ({value: code, label: name}))}
        />
      </div>
    </>
  );
}
