import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {IoCheckmarkCircleOutline} from 'react-icons/io5';
import ConfirmModal from '@/components/ui/ConfirmModal';
import FieldError from '@/components/ui/FieldError';
import {money} from '../../expenseFormat';
import {parseAmount} from '../../expenseValidation';
import {personName} from '../../splitValidation';
import type {BalanceStatus, SettlementInput, SplitDebt, SplitOverview} from '../../types';
import {MAX_SETTLEMENT_NOTE} from '../../types';

const BADGE: Record<BalanceStatus, string> = {
  settled: 'bg-emerald-100 text-emerald-700',
  owes: 'bg-amber-100 text-amber-800',
  owed: 'bg-sky-100 text-sky-700',
};

export function BalanceBadge({status}: {status: BalanceStatus}) {
  const {t} = useTranslation();
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${BADGE[status]}`}>{t(`trips.split.status.${status}`)}</span>;
}

// Who paid how much, what each person's share is, who is still to pay and who owes whom. A debt is marked
// as paid here (the money itself moves outside the app).
export default function SplitBalances({
  overview,
  me,
  isOwner,
  busy,
  onSettle,
}: {
  overview: SplitOverview;
  // the caller's id and whether they own the trip: the two people of a debt and the owner can mark it paid
  me: string | null;
  isOwner: boolean;
  busy: boolean;
  // resolves when the payment was recorded (the dialog closes), rejects otherwise (it stays open)
  onSettle: (body: SettlementInput) => Promise<unknown>;
}) {
  const {t} = useTranslation();
  const [paying, setPaying] = useState<SplitDebt | null>(null);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();

  const canSettle = (debt: SplitDebt) => isOwner || debt.from.id === me || debt.to.id === me;
  const open = (debt: SplitDebt) => {
    setPaying(debt);
    setAmount(String(debt.amount));
    setNote('');
    setError(undefined);
  };
  const confirm = async () => {
    if (!paying) {
      return;
    }
    const value = parseAmount(amount);
    if (!amount.trim() || !Number.isInteger(value) || value < 1 || value > paying.amount) {
      setError(t('trips.split.settle.amountInvalid', {max: money(paying.amount)}));
      return;
    }
    if (note.trim().length > MAX_SETTLEMENT_NOTE) {
      setError(t('trips.split.settle.noteTooLong', {max: MAX_SETTLEMENT_NOTE}));
      return;
    }
    try {
      await onSettle({from: paying.from.id, to: paying.to.id, amount: value, note: note.trim()});
      setPaying(null);
    } catch {
      // the screen already told the person what went wrong; the dialog stays so they can retry
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600" data-testid="split-totals">
        {t('trips.split.totals', {total: money(overview.total), settled: money(overview.settledAmount)})}
      </p>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{t('trips.split.membersTitle')}</caption>
          <thead className="text-xs text-slate-500">
            <tr>
              <th scope="col" className="py-1 pr-2 font-semibold">{t('trips.split.columns.person')}</th>
              <th scope="col" className="px-2 py-1 text-right font-semibold">{t('trips.split.columns.paid')}</th>
              <th scope="col" className="px-2 py-1 text-right font-semibold">{t('trips.split.columns.owed')}</th>
              <th scope="col" className="px-2 py-1 text-right font-semibold">{t('trips.split.columns.balance')}</th>
              <th scope="col" className="py-1 pl-2 font-semibold">{t('trips.split.columns.status')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {overview.members.map(row => (
              <tr key={row.user.id} data-testid={`balance-${row.user.id}`}>
                <th scope="row" className="py-2 pr-2 font-medium text-slate-900">
                  {personName(row.user)}
                  {row.user.id === me && <span className="ml-1 text-xs font-normal text-slate-500">({t('trips.split.you')})</span>}
                </th>
                <td className="px-2 py-2 text-right whitespace-nowrap">{money(row.paid)}</td>
                <td className="px-2 py-2 text-right whitespace-nowrap">{money(row.owed)}</td>
                <td className={`px-2 py-2 text-right font-semibold whitespace-nowrap ${row.net < 0 ? 'text-amber-700' : row.net > 0 ? 'text-sky-700' : 'text-slate-700'}`}>
                  {row.net > 0 ? '+' : ''}
                  {money(row.net)}
                </td>
                <td className="py-2 pl-2">
                  <BalanceBadge status={row.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section aria-label={t('trips.split.debtsTitle')} className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-900">{t('trips.split.debtsTitle')}</h3>
        {overview.allSettled ? (
          <p className="flex items-center gap-1.5 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">
            <IoCheckmarkCircleOutline size={18} />
            {t(overview.count === 0 ? 'trips.split.noExpensesYet' : 'trips.split.allSettled')}
          </p>
        ) : (
          <ul className="space-y-2">
            {overview.debts.map(debt => (
              <li key={`${debt.from.id}-${debt.to.id}`} className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-3 text-sm">
                <span className="min-w-0 flex-1 break-words text-slate-800">
                  {t('trips.split.owes', {from: personName(debt.from), to: personName(debt.to)})}
                </span>
                <span className="font-semibold whitespace-nowrap text-slate-900">{money(debt.amount)}</span>
                {canSettle(debt) && (
                  <button
                    type="button"
                    className="btn btn-outline px-3 py-1.5 text-xs"
                    aria-label={t('trips.split.markPaidItem', {from: personName(debt.from), to: personName(debt.to)})}
                    onClick={() => open(debt)}>
                    {t('trips.split.markPaid')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmModal
        visible={paying !== null}
        title={t('trips.split.settle.title')}
        confirmText={busy ? t('trips.expenses.form.saving') : t('trips.split.settle.confirm')}
        onCancel={() => setPaying(null)}
        onConfirm={confirm}>
        {paying && (
          <div className="space-y-3 text-sm text-slate-700">
            <p className="text-center">{t('trips.split.settle.text', {from: personName(paying.from), to: personName(paying.to)})}</p>
            <div>
              <label htmlFor="settle-amount">{t('trips.split.settle.amount')}</label>
              <input
                id="settle-amount"
                inputMode="numeric"
                value={amount}
                onChange={event => setAmount(event.target.value)}
                className="field mt-1 block w-full"
              />
            </div>
            <div>
              <label htmlFor="settle-note">
                {t('trips.split.settle.note')} <span className="text-xs text-slate-400">({t('trips.expenses.form.optional')})</span>
              </label>
              <input
                id="settle-note"
                value={note}
                onChange={event => setNote(event.target.value)}
                className="field mt-1 block w-full"
              />
            </div>
            <FieldError role="alert">{error}</FieldError>
            <p className="text-xs text-slate-500">{t('trips.split.settle.hint')}</p>
          </div>
        )}
      </ConfirmModal>
    </div>
  );
}
