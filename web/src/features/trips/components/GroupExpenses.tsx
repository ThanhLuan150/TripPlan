import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {useMemo, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {IoAddOutline, IoChevronDown, IoChevronUp, IoCreateOutline, IoPeopleOutline, IoTrashOutline} from 'react-icons/io5';
import ConfirmModal from '@/components/ui/ConfirmModal';
import Toast from '@/components/ui/Toast';
import {connectionErrorKey} from '@/lib/apiClient';
import {formatDate, toInputDate} from '@/lib/date';
import {tripsApi} from '../api/tripsApi';
import {BAR, money} from '../expenseFormat';
import {formOfSplit, personName, toSplitInput, type SplitForm} from '../splitValidation';
import type {Settlement, SettlementInput, SplitExpense, TripPerson, TripRole} from '../types';
import SettlementHistory from './split/SettlementHistory';
import SplitBalances from './split/SplitBalances';
import SplitExpenseForm from './split/SplitExpenseForm';

type Tab = 'expenses' | 'balances' | 'history';
const TABS: Tab[] = ['expenses', 'balances', 'history'];

// Group expenses (TRIP-003): who paid, how each expense is shared, who owes whom and the payments that settle it.
// Every member of the trip (owner, edit, view) takes part; the backend checks it on each request.
export default function GroupExpenses({tripId, role}: {tripId: string; role: TripRole}) {
  const {t} = useTranslation();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>('expenses');
  // null: form closed, 'new': adding, otherwise the expense being edited
  const [editing, setEditing] = useState<SplitExpense | 'new' | null>(null);
  const [deleting, setDeleting] = useState<SplitExpense | null>(null);
  const [undoing, setUndoing] = useState<Settlement | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const people = useQuery({queryKey: ['tripMembers', tripId], queryFn: () => tripsApi.members(tripId)});
  const list = useQuery({queryKey: ['splitExpenses', tripId], queryFn: () => tripsApi.splitExpenses(tripId)});
  const overview = useQuery({queryKey: ['splitBalances', tripId], queryFn: () => tripsApi.splitBalances(tripId)});
  const history = useQuery({queryKey: ['splitSettlements', tripId], queryFn: () => tripsApi.settlements(tripId)});

  const me = people.data?.me ?? null;
  const isOwner = role === 'owner';
  const everybody: TripPerson[] = useMemo(
    () => (people.data?.owner ? [people.data.owner, ...(people.data.members ?? [])].map(({id, fullname, username, image}) => ({id, fullname, username, image})) : []),
    [people.data],
  );

  const reload = () => {
    for (const key of ['splitExpenses', 'splitBalances', 'splitSettlements']) {
      queryClient.invalidateQueries({queryKey: [key, tripId]});
    }
  };
  const fail = (fallbackKey: string) => (error: unknown) =>
    Toast.show({type: 'error', text1: t('common.failed'), text2: t(connectionErrorKey(error) ?? fallbackKey)});

  const save = useMutation({
    mutationFn: (form: SplitForm) =>
      editing && editing !== 'new'
        ? tripsApi.updateSplitExpense(tripId, editing._id, toSplitInput(form))
        : tripsApi.addSplitExpense(tripId, toSplitInput(form)),
    onSuccess: () => {
      setEditing(null);
      reload();
    },
    onError: fail('trips.split.errors.saveFailed'),
  });
  const remove = useMutation({
    mutationFn: (id: string) => tripsApi.removeSplitExpense(tripId, id),
    onSuccess: reload,
    onError: fail('trips.split.errors.deleteFailed'),
  });
  const settle = useMutation({
    mutationFn: (body: SettlementInput) => tripsApi.settleDebt(tripId, body),
    onSuccess: reload,
    onError: fail('trips.split.errors.settleFailed'),
  });
  const undo = useMutation({
    mutationFn: (id: string) => tripsApi.voidSettlement(tripId, id),
    onSuccess: reload,
    onError: fail('trips.split.errors.undoFailed'),
  });

  const emptyForm = (): SplitForm => ({
    name: '',
    amount: '',
    category: 'food',
    date: toInputDate(new Date()),
    location: '',
    note: '',
    paidBy: me ?? everybody[0]?.id ?? '',
    splitType: 'equal',
    participants: everybody.map(person => person.id),
    amounts: {},
  });
  // the author and the owner may change an expense (the backend decides)
  const canChange = (expense: SplitExpense) => isOwner || expense.createdBy.id === me;

  const items = list.data?.expenses;
  const groups = useMemo(() => {
    const byDay = new Map<string, SplitExpense[]>();
    for (const expense of items ?? []) {
      byDay.set(expense.date, [...(byDay.get(expense.date) ?? []), expense]);
    }
    return [...byDay.entries()];
  }, [items]);

  const loading = (
    <div className="h-12 animate-pulse rounded-xl bg-slate-100" />
  );
  const failed = (retry: () => void) => (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700" role="alert">
      <span>{t('trips.split.loadFailed')}</span>
      <button type="button" className="font-semibold underline" onClick={retry}>
        {t('trips.expenses.retry')}
      </button>
    </div>
  );

  return (
    <section className="card space-y-4 p-4" aria-labelledby="trip-split-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="trip-split-title" className="flex items-center gap-2 font-semibold text-slate-900">
          <IoPeopleOutline size={18} />
          {t('trips.split.title')}
        </h2>
        <button
          type="button"
          className="btn btn-primary flex items-center gap-1 px-3 py-2 text-sm"
          disabled={!people.data}
          onClick={() => {
            setTab('expenses');
            setEditing('new');
          }}>
          <IoAddOutline size={16} />
          {t('trips.split.add')}
        </button>
      </div>
      <p className="text-xs text-slate-500">{t('trips.split.hint')}</p>

      <div role="tablist" aria-label={t('trips.split.title')} className="inline-flex rounded-full bg-slate-100 p-1">
        {TABS.map(name => (
          <button
            key={name}
            type="button"
            role="tab"
            id={`split-tab-${name}`}
            aria-selected={tab === name}
            aria-controls="split-panel"
            onClick={() => setTab(name)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
              tab === name ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600'
            }`}>
            {t(`trips.split.tabs.${name}`)}
          </button>
        ))}
      </div>

      <div id="split-panel" role="tabpanel" aria-labelledby={`split-tab-${tab}`} className="space-y-3">
        {tab === 'expenses' && (
          <>
            {editing && (
              <SplitExpenseForm
                key={editing === 'new' ? 'new' : editing._id}
                initial={editing === 'new' ? emptyForm() : formOfSplit(editing)}
                people={everybody}
                busy={save.isPending}
                editing={editing !== 'new'}
                onSubmit={form => save.mutate(form)}
                onCancel={() => setEditing(null)}
              />
            )}
            {list.isLoading && loading}
            {list.isError && failed(() => list.refetch())}
            {items?.length === 0 && <p className="text-sm text-slate-500">{t('trips.split.empty')}</p>}
            {list.data && items && items.length > 0 && (
              <p className="text-sm text-slate-600" data-testid="split-list-total">
                {t('trips.split.listTotal', {amount: money(list.data.total, list.data.currency)})}
              </p>
            )}
            <div className="space-y-3">
              {groups.map(([date, dayItems]) => (
                <div key={date}>
                  <div className="mb-1 flex justify-between text-xs font-semibold text-slate-500">
                    <span>{formatDate(date)}</span>
                    <span>{money(dayItems.reduce((sum, e) => sum + e.amount, 0))}</span>
                  </div>
                  <ul className="space-y-2">
                    {dayItems.map(expense => {
                      const open = openId === expense._id;
                      return (
                        <li key={expense._id} className="rounded-xl bg-slate-50 p-3" data-testid={`split-expense-${expense._id}`}>
                          <div className="flex items-start gap-2">
                            <span className={`mt-1.5 size-2.5 shrink-0 rounded-full ${BAR[expense.category]}`} aria-hidden />
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium break-words text-slate-900">{expense.name}</p>
                              <p className="text-xs text-slate-500">
                                {t('trips.split.paidBy', {name: personName(expense.paidBy)})} · {t(`trips.split.splitType.${expense.splitType}`)} ·{' '}
                                {t('trips.split.people', {count: expense.shares.length})}
                              </p>
                            </div>
                            <span className="text-sm font-semibold whitespace-nowrap text-slate-900">{money(expense.amount)}</span>
                            <button
                              type="button"
                              aria-expanded={open}
                              aria-label={`${t(open ? 'trips.split.hideDetails' : 'trips.split.showDetails')}: ${expense.name}`}
                              title={t(open ? 'trips.split.hideDetails' : 'trips.split.showDetails')}
                              onClick={() => setOpenId(open ? null : expense._id)}
                              className="grid size-8 place-items-center rounded-full text-slate-500 transition hover:bg-slate-200">
                              {open ? <IoChevronUp size={17} /> : <IoChevronDown size={17} />}
                            </button>
                            {canChange(expense) && (
                              <>
                                <button
                                  type="button"
                                  aria-label={`${t('trips.expenses.edit')}: ${expense.name}`}
                                  title={t('trips.expenses.edit')}
                                  onClick={() => setEditing(expense)}
                                  className="grid size-8 place-items-center rounded-full text-slate-500 transition hover:bg-slate-200">
                                  <IoCreateOutline size={17} />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`${t('trips.expenses.remove')}: ${expense.name}`}
                                  title={t('trips.expenses.remove')}
                                  onClick={() => setDeleting(expense)}
                                  className="grid size-8 place-items-center rounded-full text-rose-500 transition hover:bg-rose-100">
                                  <IoTrashOutline size={17} />
                                </button>
                              </>
                            )}
                          </div>
                          {open && (
                            <div className="mt-3 space-y-2 border-t border-slate-200 pt-3 text-sm" data-testid={`split-detail-${expense._id}`}>
                              <p className="text-xs text-slate-500">
                                {t(`trips.expenses.categories.${expense.category}`)}
                                {expense.location && ` · ${expense.location}`} · {t('trips.split.addedBy', {name: personName(expense.createdBy)})}
                              </p>
                              {expense.note && <p className="text-xs break-words text-slate-500">{expense.note}</p>}
                              <ul className="space-y-1">
                                <li className="flex justify-between text-slate-700">
                                  <span>{t('trips.split.detail.paid', {name: personName(expense.paidBy)})}</span>
                                  <span className="font-medium">{money(expense.amount)}</span>
                                </li>
                                {expense.shares.map(share => (
                                  <li key={share.user.id} className="flex justify-between text-slate-700">
                                    <span>{t('trips.split.detail.share', {name: personName(share.user)})}</span>
                                    <span className="font-medium">{money(share.amount)}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </>
        )}

        {tab === 'balances' && (
          <>
            {overview.isLoading && loading}
            {overview.isError && failed(() => overview.refetch())}
            {overview.data && (
              <SplitBalances
                overview={overview.data}
                me={me}
                isOwner={isOwner}
                busy={settle.isPending}
                onSettle={body => settle.mutateAsync(body)}
              />
            )}
          </>
        )}

        {tab === 'history' && (
          <>
            {history.isLoading && loading}
            {history.isError && failed(() => history.refetch())}
            {history.data && <SettlementHistory items={history.data} me={me} isOwner={isOwner} onUndo={setUndoing} />}
          </>
        )}
      </div>

      <ConfirmModal
        visible={deleting !== null}
        danger
        title={t('trips.split.deleteTitle')}
        confirmText={t('common.delete')}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) {
            remove.mutate(deleting._id);
          }
          setDeleting(null);
        }}>
        <p className="text-center text-sm text-slate-600">{t('trips.split.deleteText', {name: deleting?.name ?? ''})}</p>
      </ConfirmModal>

      <ConfirmModal
        visible={undoing !== null}
        danger
        title={t('trips.split.history.undoTitle')}
        confirmText={t('trips.split.history.undo')}
        onCancel={() => setUndoing(null)}
        onConfirm={() => {
          if (undoing) {
            undo.mutate(undoing.id);
          }
          setUndoing(null);
        }}>
        <p className="text-center text-sm text-slate-600">
          {t('trips.split.history.undoText', {
            from: undoing ? personName(undoing.from) : '',
            to: undoing ? personName(undoing.to) : '',
            amount: undoing ? money(undoing.amount) : '',
          })}
        </p>
      </ConfirmModal>
    </section>
  );
}
