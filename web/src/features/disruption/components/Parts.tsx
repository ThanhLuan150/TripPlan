import {useTranslation} from 'react-i18next';
import {IoInformationCircleOutline} from 'react-icons/io5';
import {formatDate} from '@/lib/date';
import type {DisruptionStatus, PreviewDay} from '../types';

export function Disclaimer() {
  const {t} = useTranslation();
  return (
    <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
      <IoInformationCircleOutline size={18} className="mt-0.5 shrink-0" aria-hidden />
      {t('disruption.unverified')}
    </p>
  );
}

export function StatusBadge({status}: {status: DisruptionStatus}) {
  const {t} = useTranslation();
  return (
    <span className="shrink-0 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700">
      {t(`disruption.status.${status}`)}
    </span>
  );
}

export function TextList({title, items}: {title: string; items: string[]}) {
  if (items.length === 0) {
    return null;
  }
  return (
    <div>
      <h4 className="text-sm font-semibold text-slate-800">{title}</h4>
      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-slate-600">
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

// the days that change, side by side: how they are and how they would be
export function DaysDiff({days}: {days: PreviewDay[]}) {
  const {t} = useTranslation();
  const list = (items: PreviewDay['after'], label: string) => (
    <div className="rounded-xl p-3 ring-1 ring-slate-200">
      <p className="text-xs font-semibold text-slate-500">{label}</p>
      {items.length === 0 ? (
        <p className="mt-1 text-sm text-slate-400">{t('disruption.options.emptyDay')}</p>
      ) : (
        <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm text-slate-800">
          {items.map(item => (
            <li key={item.id}>
              {item.name}
              {item.change && (
                <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                  {t(item.change === 'moved_in' ? 'disruption.options.movedIn' : 'disruption.options.replaced')}
                </span>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
  return (
    <div className="space-y-3">
      {days.map(day => (
        <div key={day.dayId}>
          <p className="mb-1 text-sm font-semibold text-slate-800">
            {t('disruption.dayOption', {number: day.number, date: day.date ? formatDate(day.date) : '-'})}
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {list(day.before.map(item => ({...item, change: null})), t('disruption.options.before'))}
            {list(day.after, t('disruption.options.after'))}
          </div>
        </div>
      ))}
    </div>
  );
}
