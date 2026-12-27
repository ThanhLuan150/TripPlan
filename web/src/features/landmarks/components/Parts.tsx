import {useTranslation} from 'react-i18next';
import {IoInformationCircleOutline} from 'react-icons/io5';
import Spinner from '@/components/ui/Spinner';
import {landmarkError} from '../errors';
import {DETAIL_SECTIONS, type ConfidenceLevel, type Landmark} from '../types';

const TONES: Record<ConfidenceLevel, string> = {
  high: 'bg-emerald-100 text-emerald-800',
  medium: 'bg-amber-100 text-amber-800',
  low: 'bg-rose-100 text-rose-800',
};

export function ConfidenceBadge({landmark}: {landmark: Pick<Landmark, 'confidence' | 'confidenceLevel'>}) {
  const {t} = useTranslation();
  return (
    <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${TONES[landmark.confidenceLevel]}`}>
      {t('landmarks.confidence', {level: t(`landmarks.levels.${landmark.confidenceLevel}`), percent: Math.round(landmark.confidence * 100)})}
    </span>
  );
}

export function Disclaimer() {
  const {t} = useTranslation();
  return (
    <p role="note" className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
      <IoInformationCircleOutline size={18} className="mt-0.5 shrink-0" aria-hidden />
      {t('landmarks.disclaimer')}
    </p>
  );
}

// Loading, or the reason nothing can be shown with a way to try again.
export function LoadState({error, retry}: {error: unknown; retry: () => void}) {
  const {t} = useTranslation();
  if (!error) {
    return (
      <div className="grid place-items-center p-8">
        <Spinner />
      </div>
    );
  }
  return (
    <div className="card space-y-3 p-4 text-center">
      <p role="alert" className="text-sm text-slate-600">
        {t(landmarkError(error).key)}
      </p>
      <button type="button" className="btn btn-outline" onClick={retry}>
        {t('landmarks.retry')}
      </button>
    </div>
  );
}

// Everything known about a landmark. Each statement is numbered to the source that backs it.
export function LandmarkDetails({landmark}: {landmark: Landmark}) {
  const {t} = useTranslation();
  const number = new Map(landmark.sourceReferences.map((source, i) => [source.id, i + 1]));
  return (
    <div className="space-y-4">
      {!landmark.hasDetails && <p className="card p-4 text-sm text-slate-600">{t('landmarks.noDetails')}</p>}
      {DETAIL_SECTIONS.filter(section => landmark.details[section].length > 0).map(section => (
        <section key={section} className="card space-y-2 p-4" aria-label={t(`landmarks.sections.${section}`)}>
          <h2 className="font-semibold text-slate-900">{t(`landmarks.sections.${section}`)}</h2>
          <ul className="space-y-2 text-sm text-slate-700">
            {landmark.details[section].map(item => (
              <li key={item.text}>
                {item.text} <sup className="text-slate-400">[{item.sourceIds.map(id => number.get(id)).join(', ')}]</sup>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {landmark.nearby.length > 0 && (
        <section className="card space-y-2 p-4" aria-label={t('landmarks.nearby')}>
          <h2 className="font-semibold text-slate-900">{t('landmarks.nearby')}</h2>
          <ul className="space-y-1 text-sm">
            {landmark.nearby.map(place => (
              <li key={place.url} className="flex justify-between gap-3">
                <a href={place.url} target="_blank" rel="noreferrer" className="text-brand-700 underline">
                  {place.name}
                </a>
                <span className="shrink-0 text-slate-500">{t('landmarks.meters', {count: place.distanceM})}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {landmark.sourceReferences.length > 0 && (
        <section className="space-y-1 px-1" aria-label={t('landmarks.sources')}>
          <h2 className="text-sm font-semibold text-slate-700">{t('landmarks.sources')}</h2>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-600">
            {landmark.sourceReferences.map(source => (
              <li key={source.id}>
                {source.url ? (
                  <a href={source.url} target="_blank" rel="noreferrer" className="text-brand-700 underline">
                    {source.name}
                  </a>
                ) : (
                  source.name
                )}
                {source.publisher && ` · ${source.publisher}`}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
