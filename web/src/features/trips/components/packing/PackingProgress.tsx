import {useTranslation} from 'react-i18next';
import {IoCheckmarkCircle} from 'react-icons/io5';
import type {PackingProgress as Progress} from '../../types';

// How far the preparation is: a bar with "packed / total", the percentage, and a line when everything is packed.
export default function PackingProgress({progress}: {progress: Progress}) {
  const {t} = useTranslation();
  const {total, packed, percent, complete} = progress;
  return (
    <div className="space-y-2" data-testid="packing-progress">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium text-slate-800">
          {total === 0 ? t('trips.packing.progress.none') : t('trips.packing.progress.count', {packed, total})}
        </span>
        <span className="font-semibold text-brand-700" data-testid="packing-percent">
          {percent}%
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={t('trips.packing.progress.label')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-2.5 overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full transition-all ${complete ? 'bg-emerald-500' : 'bg-brand-500'}`}
          style={{width: `${percent}%`}}
        />
      </div>
      {complete && (
        <p className="flex items-center gap-1.5 text-sm font-medium text-emerald-700" role="status">
          <IoCheckmarkCircle size={18} aria-hidden />
          {t('trips.packing.progress.complete')}
        </p>
      )}
    </div>
  );
}
