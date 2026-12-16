import {useTranslation} from 'react-i18next';
import {IoArrowUndoOutline} from 'react-icons/io5';
import {formatDate} from '@/lib/date';
import {money} from '../../expenseFormat';
import {personName} from '../../splitValidation';
import type {Settlement} from '../../types';

// Every payment that was marked as paid, newest first. A payment that was undone stays in the list,
// marked "undone", and no longer counts against the debt.
export default function SettlementHistory({
  items,
  me,
  isOwner,
  onUndo,
}: {
  items: Settlement[];
  me: string | null;
  isOwner: boolean;
  onUndo: (item: Settlement) => void;
}) {
  const {t} = useTranslation();
  if (items.length === 0) {
    return <p className="text-sm text-slate-500">{t('trips.split.history.empty')}</p>;
  }
  const canUndo = (item: Settlement) => item.status === 'paid' && (isOwner || item.from.id === me || item.to.id === me);
  return (
    <ul className="space-y-2">
      {items.map(item => (
        <li key={item.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-3 text-sm" data-testid={`settlement-${item.id}`}>
          <div className="min-w-0 flex-1">
            <p className={`break-words ${item.status === 'voided' ? 'text-slate-500 line-through' : 'text-slate-800'}`}>
              {t('trips.split.history.paid', {from: personName(item.from), to: personName(item.to)})}
            </p>
            <p className="text-xs text-slate-500">
              {formatDate(item.createdAt)}
              {item.note && ` · ${item.note}`}
              {item.status === 'voided' && item.voidedBy && ` · ${t('trips.split.history.undoneBy', {name: personName(item.voidedBy)})}`}
            </p>
          </div>
          <span className="font-semibold whitespace-nowrap text-slate-900">{money(item.amount)}</span>
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
              item.status === 'paid' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'
            }`}>
            {t(`trips.split.history.status.${item.status}`)}
          </span>
          {canUndo(item) && (
            <button
              type="button"
              aria-label={t('trips.split.history.undoItem', {from: personName(item.from), to: personName(item.to)})}
              title={t('trips.split.history.undo')}
              onClick={() => onUndo(item)}
              className="grid size-8 place-items-center rounded-full text-slate-500 transition hover:bg-slate-200">
              <IoArrowUndoOutline size={17} />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
