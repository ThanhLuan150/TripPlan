import {useTranslation} from 'react-i18next';
import {IoWarningOutline} from 'react-icons/io5';
import RateNote from '@/features/currency/components/RateNote';
import {formatAmount} from '@/features/currency/format';
import {BAR, money} from '../expenseFormat';
import type {ExpenseSummary} from '../types';

// One horizontal bar: `value` as a share of `max`
function Bar({value, max, color, label}: {value: number; max: number; color: string; label: string}) {
  const width = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div role="img" aria-label={label} className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
      <div className={`h-full rounded-full ${color}`} style={{width: `${width}%`}} />
    </div>
  );
}

// Spending against the AI budget: totals, what is left and a warning; the charts too unless `compact`. Read only.
export default function ExpenseSummaryCard({summary, compact = false}: {summary: ExpenseSummary; compact?: boolean}) {
  const {t} = useTranslation();
  const {budget, status} = summary;
  const percent = summary.percentUsed ?? 0;
  // TRIP-006: when the report was asked in another currency every figure below is that one; the status and the percent
  // are the same (they do not depend on the currency). The rate and its time are shown under the numbers.
  const shown = summary.display;
  const currency = shown?.currency ?? summary.currency;
  const total = shown?.total ?? summary.total;
  const budgetTotal = shown ? (shown.budget?.total ?? null) : (budget?.total ?? null);
  const remaining = shown ? shown.remaining : summary.remaining;
  const byCategory = shown?.byCategory ?? summary.byCategory;
  const comparison = shown?.comparison ?? summary.comparison;
  const barColor = status === 'over' ? 'bg-rose-500' : status === 'near' ? 'bg-amber-500' : 'bg-brand-500';
  const maxCategory = Math.max(0, ...byCategory.map(c => c.spent));
  const maxCompared = Math.max(1, ...comparison.map(c => Math.max(c.budget ?? 0, c.spent)));

  return (
    <div className="space-y-4" data-testid="expense-summary">
      <dl className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-slate-50 p-3">
          <dt className="text-xs text-slate-500">{t('trips.expenses.summary.spent')}</dt>
          <dd className="text-lg font-semibold text-slate-900" data-testid="expense-total">
            {money(total, currency)}
          </dd>
        </div>
        <div className="rounded-xl bg-slate-50 p-3">
          <dt className="flex items-center gap-1 text-xs text-slate-500">
            {t('trips.expenses.summary.budget')}
            <span className="rounded-full bg-amber-100 px-1.5 text-[10px] font-semibold text-amber-700">{t('trips.budget.badge')}</span>
          </dt>
          <dd className="text-lg font-semibold text-slate-900" data-testid="expense-budget">
            {budget && budgetTotal !== null ? money(budgetTotal, currency) : '—'}
          </dd>
        </div>
        <div className="rounded-xl bg-slate-50 p-3">
          <dt className="text-xs text-slate-500">{t(remaining !== null && remaining < 0 ? 'trips.expenses.summary.over' : 'trips.expenses.summary.remaining')}</dt>
          <dd className={`text-lg font-semibold ${status === 'over' ? 'text-rose-600' : 'text-slate-900'}`} data-testid="expense-remaining">
            {remaining === null ? '—' : money(Math.abs(remaining), currency)}
          </dd>
        </div>
      </dl>
      {shown && <RateNote rate={shown.rate} />}

      {budget ? (
        <div className="space-y-1.5">
          <Bar value={total} max={budgetTotal || 1} color={barColor} label={t('trips.expenses.summary.usedPercent', {percent})} />
          <p className="text-xs text-slate-500">{t('trips.expenses.summary.usedPercent', {percent})}</p>
        </div>
      ) : (
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">{t('trips.expenses.summary.noBudget')}</p>
      )}

      {status === 'over' && remaining !== null && (
        <p role="alert" className="flex items-start gap-2 rounded-lg bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">
          <IoWarningOutline size={18} className="mt-0.5 shrink-0" />
          {t('trips.expenses.summary.overWarning', {
            amount: money(-remaining, currency),
          })}
        </p>
      )}
      {status === 'near' && (
        <p role="alert" className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm font-medium text-amber-700">
          <IoWarningOutline size={18} className="mt-0.5 shrink-0" />
          {t('trips.expenses.summary.nearWarning', {percent})}
        </p>
      )}
      <p className="text-xs text-slate-500">{t('trips.expenses.summary.neverOverwrites')}</p>

      {!compact && total > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          <section aria-label={t('trips.expenses.charts.byCategory')} className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">{t('trips.expenses.charts.byCategory')}</h3>
            {byCategory
              .filter(c => c.spent > 0)
              .map(c => (
                <div key={c.key} className="space-y-1" data-testid={`share-${c.key}`}>
                  <div className="flex justify-between text-xs text-slate-600">
                    <span>{t(`trips.expenses.categories.${c.key}`)}</span>
                    <span>
                      {money(c.spent, currency)} · {Math.round((c.spent / total) * 100)}%
                    </span>
                  </div>
                  <Bar value={c.spent} max={maxCategory} color={BAR[c.key]} label={`${t(`trips.expenses.categories.${c.key}`)}: ${money(c.spent, currency)}`} />
                </div>
              ))}
          </section>
          {budget && (
            <section aria-label={t('trips.expenses.charts.compare')} className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-900">{t('trips.expenses.charts.compare')}</h3>
              {comparison.map(c => (
                <div key={c.key} className="space-y-1" data-testid={`compare-${c.key}`}>
                  <div className="flex justify-between text-xs text-slate-600">
                    <span>{t(`trips.budget.categories.${c.key}`)}</span>
                    <span className={c.over ? 'font-semibold text-rose-600' : ''}>
                      {formatAmount(c.spent, currency)} / {formatAmount(c.budget ?? 0, currency)}
                    </span>
                  </div>
                  <Bar value={c.budget ?? 0} max={maxCompared} color="bg-slate-300" label={`${t('trips.expenses.charts.planned')}: ${money(c.budget ?? 0, currency)}`} />
                  <Bar value={c.spent} max={maxCompared} color={c.over ? 'bg-rose-500' : 'bg-brand-500'} label={`${t('trips.expenses.charts.actual')}: ${money(c.spent, currency)}`} />
                </div>
              ))}
              <p className="flex gap-3 text-[11px] text-slate-500">
                <span>▬ {t('trips.expenses.charts.planned')}</span>
                <span>▬ {t('trips.expenses.charts.actual')}</span>
              </p>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

