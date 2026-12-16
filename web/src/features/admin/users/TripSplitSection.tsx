import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {IoArrowUndoOutline, IoTrashOutline} from 'react-icons/io5';
import {BalanceBadge} from '@/features/trips/components/split/SplitBalances';
import {personName} from '@/features/trips/splitValidation';
import type {Settlement, SplitExpense} from '@/features/trips/types';
import AdminConfirmDialog from '../components/AdminConfirmDialog';
import AdminRowAction from '../components/AdminRowAction';
import {useAdminFormat} from '../hooks/useAdminFormat';
import {useAdminToast} from '../hooks/useAdminToast';
import {useAdminTripSplit, useRemoveGroupExpense, useVoidSettlement} from '../hooks/useAdminData';

// Admin view of the group money of a trip (TRIP-003), to look into a dispute: who paid and owes what, every
// group expense and every payment. An admin can remove a wrong expense or undo a disputed payment; nothing is
// ever edited silently (an undone payment stays in the history) and both actions are logged.
export default function TripSplitSection({tripId}: {tripId: string}) {
  const {t} = useTranslation();
  const format = useAdminFormat();
  const toast = useAdminToast();
  const split = useAdminTripSplit(tripId);
  const removeExpense = useRemoveGroupExpense();
  const voidPayment = useVoidSettlement();
  const [toRemove, setToRemove] = useState<SplitExpense | null>(null);
  const [toUndo, setToUndo] = useState<Settlement | null>(null);
  const data = split.data;

  return (
    <section aria-label={t('admin.trips.split.title')} className="space-y-2">
      <h3 className="text-sm font-semibold text-slate-900">{t('admin.trips.split.title')}</h3>
      {split.isLoading && <p className="text-sm text-slate-500">{t('admin.trips.split.loading')}</p>}
      {split.isError && (
        <p role="alert" className="text-sm text-rose-700">
          {t('admin.trips.split.loadFailed')}
        </p>
      )}
      {data && data.count === 0 && data.settlements.length === 0 && (
        <p className="text-sm text-slate-500">{t('admin.trips.split.none')}</p>
      )}
      {data && (data.count > 0 || data.settlements.length > 0) && (
        <>
          <p className="text-sm text-slate-600">
            {t('admin.trips.split.totals', {
              count: data.count,
              total: format.currency(data.total),
              settled: format.currency(data.settledAmount),
            })}
          </p>
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {data.members.map(row => (
              <li key={row.user.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0 flex-1 truncate font-medium text-slate-900">{personName(row.user)}</span>
                <span className="text-slate-600 tabular-nums">
                  {t('admin.trips.split.paidOwed', {paid: format.currency(row.paid), owed: format.currency(row.owed)})}
                </span>
                <BalanceBadge status={row.status} />
              </li>
            ))}
          </ul>

          <h4 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{t('admin.trips.split.expenses')}</h4>
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {data.expenses.map(expense => (
              <li key={expense._id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-slate-900">{expense.name}</span>
                  <span className="block truncate text-xs text-slate-500">
                    {t('trips.split.paidBy', {name: personName(expense.paidBy)})} · {t(`trips.split.splitType.${expense.splitType}`)} ·{' '}
                    {t('trips.split.addedBy', {name: personName(expense.createdBy)})}
                  </span>
                </span>
                <span className="text-slate-700 tabular-nums">{format.currency(expense.amount)}</span>
                <AdminRowAction
                  danger
                  icon={IoTrashOutline}
                  label={t('admin.trips.split.removeExpenseItem', {name: expense.name})}
                  onClick={() => setToRemove(expense)}
                />
              </li>
            ))}
            {!data.expenses.length && <li className="px-4 py-2.5 text-sm text-slate-500">{t('admin.trips.split.noExpenses')}</li>}
          </ul>

          <h4 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{t('admin.trips.split.payments')}</h4>
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {data.settlements.map(item => (
              <li key={item.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0 flex-1">
                  <span className={`block truncate font-medium ${item.status === 'voided' ? 'text-slate-500 line-through' : 'text-slate-900'}`}>
                    {t('trips.split.history.paid', {from: personName(item.from), to: personName(item.to)})}
                  </span>
                  <span className="block text-xs text-slate-500">{format.dateTime(item.createdAt)}</span>
                </span>
                <span className="text-slate-700 tabular-nums">{format.currency(item.amount)}</span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                  {t(`trips.split.history.status.${item.status}`)}
                </span>
                {item.status === 'paid' && (
                  <AdminRowAction
                    danger
                    icon={IoArrowUndoOutline}
                    label={t('admin.trips.split.undoItem', {from: personName(item.from), to: personName(item.to)})}
                    onClick={() => setToUndo(item)}
                  />
                )}
              </li>
            ))}
            {!data.settlements.length && <li className="px-4 py-2.5 text-sm text-slate-500">{t('admin.trips.split.noPayments')}</li>}
          </ul>
        </>
      )}

      <AdminConfirmDialog
        open={!!toRemove}
        title={t('admin.trips.split.removeExpenseTitle')}
        description={t('admin.trips.split.removeExpenseText', {name: toRemove?.name})}
        confirmLabel={t('admin.trips.split.removeExpense')}
        onCancel={() => setToRemove(null)}
        onConfirm={() => {
          const expense = toRemove!;
          setToRemove(null);
          removeExpense.mutate(
            {id: tripId, expenseId: expense._id},
            {onSuccess: () => toast.done(t('admin.trips.split.expenseRemoved', {name: expense.name})), onError: error => toast.failed(error)},
          );
        }}
      />
      <AdminConfirmDialog
        open={!!toUndo}
        title={t('admin.trips.split.undoTitle')}
        description={t('admin.trips.split.undoText', {
          from: toUndo ? personName(toUndo.from) : '',
          to: toUndo ? personName(toUndo.to) : '',
        })}
        confirmLabel={t('admin.trips.split.undo')}
        onCancel={() => setToUndo(null)}
        onConfirm={() => {
          const item = toUndo!;
          setToUndo(null);
          voidPayment.mutate(
            {id: tripId, settlementId: item.id},
            {onSuccess: () => toast.done(t('admin.trips.split.undone')), onError: error => toast.failed(error)},
          );
        }}
      />
    </section>
  );
}
