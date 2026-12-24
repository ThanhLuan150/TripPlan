import {useTranslation} from 'react-i18next';
import {IoAlertCircle, IoCheckmarkCircle, IoCloseCircle, IoHelpCircle, IoInformationCircleOutline} from 'react-icons/io5';
import Spinner from '@/components/ui/Spinner';
import {accessibilityError} from '../errors';
import {useCategoryLabel} from '../hooks';
import type {Analysis, Basis, Fact, Observation, Overall, RequirementStatus, SourceReference} from '../types';

// Always on screen: nothing here is a certification.
export function Disclaimer() {
  const {t} = useTranslation();
  return (
    <p role="note" className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
      <IoInformationCircleOutline size={18} className="mt-0.5 shrink-0" aria-hidden />
      {t('accessibility.disclaimer')}
    </p>
  );
}

export function Failure({error}: {error: unknown}) {
  const {t} = useTranslation();
  const {key, params} = accessibilityError(error);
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

const TONES = {
  good: {tone: 'bg-emerald-100 text-emerald-800', Icon: IoCheckmarkCircle},
  some: {tone: 'bg-amber-100 text-amber-800', Icon: IoAlertCircle},
  bad: {tone: 'bg-rose-100 text-rose-800', Icon: IoCloseCircle},
  none: {tone: 'bg-slate-100 text-slate-700', Icon: IoHelpCircle},
};
const STATUS_TONE: Record<RequirementStatus, keyof typeof TONES> = {met: 'good', partial: 'some', not_met: 'bad', unknown: 'none'};
const OVERALL_TONE: Record<Overall, keyof typeof TONES> = {compatible: 'good', partial: 'some', barriers: 'bad', unknown: 'none'};

function Badge({tone, label}: {tone: keyof typeof TONES; label: string}) {
  const {tone: colour, Icon} = TONES[tone];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${colour}`}>
      <Icon aria-hidden />
      {label}
    </span>
  );
}

// A status never stands alone: what it rests on is written next to it, and an AI estimate is worded as one.
export function StatusBadge({status, basis}: {status: RequirementStatus; basis: Basis}) {
  const {t} = useTranslation();
  const estimate = basis === 'ai' && status !== 'unknown';
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <Badge tone={estimate ? 'none' : STATUS_TONE[status]} label={t(`accessibility.${estimate ? 'aiStatus' : 'status'}.${status}`)} />
      {basis && <span className="text-xs font-normal text-slate-500">{t(`accessibility.basis.${basis}`)}</span>}
    </span>
  );
}

export function OverallBadge({overall}: {overall: Overall}) {
  const {t} = useTranslation();
  return <Badge tone={OVERALL_TONE[overall]} label={t(`accessibility.overall.${overall}`)} />;
}

// One recorded fact, always saying where it comes from.
export function FactLine({fact}: {fact: Fact}) {
  const {t} = useTranslation();
  return (
    <span className="block text-xs text-slate-600">
      <strong className="font-semibold">{t(`accessibility.kind.${fact.kind}`)}</strong>
      {': '}
      {t(`accessibility.value.${fact.status}`)}
      {fact.note && ` — ${fact.note}`}
      {fact.distanceM !== undefined && ` — ${t('accessibility.nearby', {distance: fact.distanceM})}`}
      {fact.tag && ` (${fact.tag})`}
    </span>
  );
}

const WALKING: Observation['type'][] = ['nearest_stop'];
const STAIRS: Observation['type'][] = ['place_steps', 'steps_nearby', 'elevator_nearby', 'elevation'];

function Observations({title, items}: {title: string; items: Observation[]}) {
  const {t} = useTranslation();
  return (
    <section aria-label={title} className="card space-y-2 p-4">
      <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
      {items.length === 0 ? (
        <p className="text-sm text-slate-500">{t('accessibility.analysis.noInformation')}</p>
      ) : (
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
          {items.map(item => (
            <li key={item.type}>
              {t(`accessibility.observations.${item.type}`, {
                value: item.value || t('accessibility.analysis.unnamed'),
                distance: item.distanceM,
                count: item.count,
              })}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// What is known about the place: features, barriers, walking, stairs, transport and what nobody recorded.
export function AnalysisView({analysis}: {analysis: Analysis}) {
  const {t} = useTranslation();
  const label = useCategoryLabel();
  const facts = new Map(analysis.facts.map(fact => [fact.id, fact]));
  const results = (title: string, items: Analysis['features'], empty: string) => (
    <section aria-label={title} className="card space-y-2 p-4">
      <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
      {items.length === 0 ? (
        <p className="text-sm text-slate-500">{empty}</p>
      ) : (
        <ul className="space-y-2">
          {items.map(item => (
            <li key={item.key} className="space-y-1">
              <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-800">
                {label(item.key, item.label)}
                <StatusBadge status={item.status} basis={item.basis} />
                {item.conflict && <span className="text-xs text-amber-700">{t('accessibility.analysis.conflict')}</span>}
              </span>
              {item.evidence.map(id => (facts.has(id) ? <FactLine key={id} fact={facts.get(id)!} /> : null))}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
  const observed = (types: Observation['type'][]) => analysis.observations.filter(item => types.includes(item.type));
  const status = analysis.openDataStatus;

  return (
    <div className="space-y-4">
      {(status === 'unavailable' || status === 'not_located' || status === 'no_match') && (
        <p role="status" className="rounded-xl bg-slate-100 px-3 py-2 text-sm text-slate-700">
          {t(`accessibility.openData.${status}`)}
        </p>
      )}
      {results(t('accessibility.analysis.features'), analysis.features, t('accessibility.analysis.noFeatures'))}
      {results(t('accessibility.analysis.barriers'), analysis.barriers, t('accessibility.analysis.noBarriers'))}
      <Observations title={t('accessibility.analysis.walking')} items={observed(WALKING)} />
      <Observations title={t('accessibility.analysis.stairs')} items={observed(STAIRS)} />
      <section aria-label={t('accessibility.analysis.missing')} className="card space-y-2 border border-dashed border-slate-300 p-4">
        <h2 className="text-sm font-semibold text-slate-900">{t('accessibility.analysis.missing')}</h2>
        {analysis.missing.length === 0 ? (
          <p className="text-sm text-slate-500">{t('accessibility.analysis.nothingMissing')}</p>
        ) : (
          <ul className="flex flex-wrap gap-1.5">
            {analysis.missing.map(item => (
              <li key={item.key} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700">
                {label(item.key)}
                {item.outdated && ` (${t('accessibility.analysis.outdated')})`}
              </li>
            ))}
          </ul>
        )}
        {analysis.unverified.length > 0 && (
          <p className="text-xs text-slate-500">
            {t('accessibility.analysis.unverified', {list: analysis.unverified.map(key => label(key)).join(', ')})}
          </p>
        )}
      </section>
    </div>
  );
}

export function Sources({sources}: {sources: SourceReference[]}) {
  const {t, i18n} = useTranslation();
  return (
    <section aria-label={t('accessibility.sources.title')} className="card space-y-2 p-4">
      <h2 className="text-sm font-semibold text-slate-900">{t('accessibility.sources.title')}</h2>
      {sources.length === 0 ? (
        <p className="text-sm text-slate-500">{t('accessibility.sources.none')}</p>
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
                {` — ${t(`accessibility.kind.${source.kind}`)}, ${new Date(source.date).toLocaleDateString(i18n.language)}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
