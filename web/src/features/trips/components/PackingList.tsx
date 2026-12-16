import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {useMemo, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {
  IoAddOutline,
  IoBagCheckOutline,
  IoCheckmarkOutline,
  IoCloseOutline,
  IoCreateOutline,
  IoSparklesOutline,
  IoTrashOutline,
} from 'react-icons/io5';
import ConfirmModal from '@/components/ui/ConfirmModal';
import type {DropdownOption} from '@/components/ui/DropdownSelect';
import FieldError from '@/components/ui/FieldError';
import Toast from '@/components/ui/Toast';
import {apiBody, apiStatus, connectionErrorKey, isAiError} from '@/lib/apiClient';
import {tripsApi} from '../api/tripsApi';
import {categoryNameError, emptyPackingForm, formOfItem, toPackingInput, type PackingForm} from '../packingValidation';
import {withPacked} from '../packingProgress';
import {
  MAX_PACKING_CATEGORY_NAME,
  MAX_PACKING_CUSTOM_CATEGORIES,
  PACKING_CATEGORIES,
  type PackingGenerateInput,
  type PackingItem,
  type PackingList as Packing,
} from '../types';
import PackingAiPanel from './packing/PackingAiPanel';
import PackingItemForm from './packing/PackingItemForm';
import PackingProgress from './packing/PackingProgress';

const ERROR_KEYS: Record<string, string> = {
  ITEM_EXISTS: 'trips.packing.errors.duplicate',
  LIMIT: 'trips.packing.errors.limit',
  CATEGORY_EXISTS: 'trips.packing.errors.categoryExists',
};

// Why something failed: the reason the backend gave (a repeated item, a full list...), else a connection problem, else `fallback`.
const errorKey = (error: unknown, fallback: string) => {
  const code = apiBody<{code?: string}>(error)?.code;
  return (code && ERROR_KEYS[code]) || connectionErrorKey(error) || fallback;
};

// Why no AI suggestions came back (the list is untouched in every case). AI errors come first: an AI outage is a 503
// too, which connectionErrorKey would call a database problem.
const generateErrorKey = (error: unknown) => {
  if (apiBody<{code?: string}>(error)?.code === 'AI_INVALID_RESPONSE' || apiStatus(error) === 502) {
    return 'trips.packing.ai.invalid';
  }
  if (isAiError(error)) {
    return 'trips.packing.ai.unavailable';
  }
  return errorKey(error, 'trips.packing.ai.failed');
};

type Group = {key: string; custom: boolean; label: string; all: PackingItem[]; shown: PackingItem[]};

// The packing list and travel checklist (TRIP-004) of the signed-in person for this trip. Every person who can open the
// trip (owner, edit and view members) has a list of their own; nobody sees another person's list.
export default function PackingList({tripId}: {tripId: string}) {
  const {t} = useTranslation();
  const queryClient = useQueryClient();
  const queryKey = useMemo(() => ['tripPacking', tripId], [tripId]);
  // null: form closed, 'new': adding, otherwise the item being edited
  const [editing, setEditing] = useState<PackingItem | 'new' | null>(null);
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [deletingList, setDeletingList] = useState(false);
  const [deletingCategory, setDeletingCategory] = useState<{id: string; name: string} | null>(null);
  const [askedAi, setAskedAi] = useState<PackingGenerateInput | null>(null);
  const [categoryName, setCategoryName] = useState('');
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [renaming, setRenaming] = useState<{id: string; name: string} | null>(null);

  const query = useQuery({queryKey, queryFn: () => tripsApi.packing(tripId)});
  const packing = query.data ?? null;

  const notify = (type: 'error' | 'success', text2: string) =>
    Toast.show({type, text1: t(type === 'error' ? 'common.failed' : 'common.success'), text2});
  const store = (next: Packing | null) => queryClient.setQueryData(queryKey, next);
  const reload = () => queryClient.invalidateQueries({queryKey});
  const failWith = (fallback: string) => (error: unknown) => notify('error', t(errorKey(error, fallback)));

  const create = useMutation({
    mutationFn: () => tripsApi.createPacking(tripId),
    onSuccess: next => {
      store(next);
      notify('success', t('trips.packing.created'));
    },
    onError: failWith('trips.packing.errors.saveFailed'),
  });
  const removeList = useMutation({
    mutationFn: () => tripsApi.deletePacking(tripId),
    onSuccess: () => {
      store(null);
      setEditing(null);
      notify('success', t('trips.packing.listDeleted'));
    },
    onError: failWith('trips.packing.errors.deleteFailed'),
  });
  const generate = useMutation({
    mutationFn: (input: PackingGenerateInput) => tripsApi.generatePacking(tripId, input),
    onSuccess: ({packing: next, summary}) => {
      store(next);
      notify('success', t('trips.packing.ai.done', {added: summary.added, removed: summary.removed}));
    },
    onError: error => notify('error', t(generateErrorKey(error))),
  });
  const save = useMutation({
    mutationFn: (form: PackingForm) =>
      editing && editing !== 'new'
        ? tripsApi.updatePackingItem(tripId, editing.id, toPackingInput(form))
        : tripsApi.addPackingItem(tripId, toPackingInput(form)),
    onSuccess: () => {
      setEditing(null);
      reload();
    },
    onError: failWith('trips.packing.errors.saveFailed'),
  });
  const remove = useMutation({
    mutationFn: (item: PackingItem) => tripsApi.removePackingItem(tripId, item.id),
    onSuccess: reload,
    onError: failWith('trips.packing.errors.deleteFailed'),
  });
  // ticking an item shows at once and is undone when the server refuses
  const toggle = useMutation({
    mutationFn: ({item, packed}: {item: PackingItem; packed: boolean}) => tripsApi.setPackingItemPacked(tripId, item.id, packed),
    onMutate: async ({item, packed}) => {
      await queryClient.cancelQueries({queryKey});
      const previous = queryClient.getQueryData<Packing | null>(queryKey) ?? null;
      if (previous) {
        store(withPacked(previous, item.id, packed));
      }
      return {previous};
    },
    onError: (error, _vars, context) => {
      store(context?.previous ?? null);
      notify('error', t(errorKey(error, 'trips.packing.errors.toggleFailed')));
    },
    onSuccess: ({progress}) => queryClient.setQueryData<Packing | null>(queryKey, current => (current ? {...current, progress} : current)),
  });
  const addCategory = useMutation({
    mutationFn: (name: string) => tripsApi.addPackingCategory(tripId, name),
    onSuccess: next => {
      store(next);
      setCategoryName('');
      setCategoryTouched(false);
    },
    onError: failWith('trips.packing.errors.saveFailed'),
  });
  const renameCategory = useMutation({
    mutationFn: ({id, name}: {id: string; name: string}) => tripsApi.renamePackingCategory(tripId, id, name),
    onSuccess: next => {
      store(next);
      setRenaming(null);
    },
    onError: failWith('trips.packing.errors.saveFailed'),
  });
  const removeCategory = useMutation({
    mutationFn: (id: string) => tripsApi.removePackingCategory(tripId, id),
    onSuccess: next => store(next),
    onError: failWith('trips.packing.errors.deleteFailed'),
  });

  const labelOf = (key: string) => {
    const own = packing?.customCategories.find(category => category.id === key);
    return own ? own.name : t(`trips.packing.categories.${key}`);
  };
  const categoryOptions: DropdownOption[] = [
    ...PACKING_CATEGORIES.map(key => ({value: key, label: labelOf(key)})),
    ...(packing?.customCategories ?? []).map(category => ({value: category.id, label: category.name})),
  ];

  const groups: Group[] = useMemo(() => {
    if (!packing) {
      return [];
    }
    const own = packing.customCategories.map(category => ({key: category.id, custom: true, label: category.name}));
    const standard = PACKING_CATEGORIES.map(key => ({key: key as string, custom: false, label: t(`trips.packing.categories.${key}`)}));
    return [...standard, ...own]
      .map(group => {
        const all = packing.items.filter(item => item.category === group.key);
        return {...group, all, shown: onlyOpen ? all.filter(item => !item.packed) : all};
      })
      .filter(group => (onlyOpen ? group.shown.length > 0 : group.custom || group.all.length > 0));
  }, [packing, onlyOpen, t]);

  const askGenerate = (input: PackingGenerateInput) => {
    // suggestions that are not packed yet are replaced: say so before it happens
    if (packing?.items.some(item => item.source === 'ai' && !item.packed)) {
      setAskedAi(input);
    } else {
      generate.mutate(input);
    }
  };

  const submitCategory = () => {
    setCategoryTouched(true);
    if (!categoryNameError(categoryName) && !addCategory.isPending) {
      addCategory.mutate(categoryName.trim());
    }
  };
  const categoryError = categoryTouched ? categoryNameError(categoryName) : null;
  const ownCount = packing?.customCategories.length ?? 0;

  const itemRow = (item: PackingItem) => (
    <li key={item.id} className="flex items-start gap-3 rounded-xl bg-slate-50 px-3 py-2.5" data-testid={`packing-item-${item.id}`}>
      <input
        type="checkbox"
        checked={item.packed}
        aria-label={item.name}
        onChange={event => toggle.mutate({item, packed: event.target.checked})}
        className="mt-0.5 size-5 shrink-0 cursor-pointer accent-brand-600"
      />
      <div className="min-w-0 flex-1">
        <p className={`flex flex-wrap items-center gap-x-2 text-sm break-words ${item.packed ? 'text-slate-400 line-through' : 'font-medium text-slate-900'}`}>
          <span>{item.name}</span>
          {item.quantity > 1 && (
            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600 no-underline" aria-label={t('trips.packing.quantityLabel', {count: item.quantity})}>
              ×{item.quantity}
            </span>
          )}
          {item.source === 'ai' && (
            <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-semibold text-violet-700 no-underline">{t('trips.packing.aiBadge')}</span>
          )}
        </p>
        {item.note && <p className="mt-0.5 text-xs break-words text-slate-500">{item.note}</p>}
      </div>
      <button
        type="button"
        aria-label={`${t('trips.packing.edit')}: ${item.name}`}
        title={t('trips.packing.edit')}
        onClick={() => setEditing(item)}
        className="grid size-8 shrink-0 place-items-center rounded-full text-slate-500 transition hover:bg-slate-200">
        <IoCreateOutline size={17} />
      </button>
      <button
        type="button"
        aria-label={`${t('trips.packing.remove')}: ${item.name}`}
        title={t('trips.packing.remove')}
        disabled={remove.isPending}
        onClick={() => remove.mutate(item)}
        className="grid size-8 shrink-0 place-items-center rounded-full text-rose-500 transition hover:bg-rose-100">
        <IoTrashOutline size={17} />
      </button>
    </li>
  );

  const groupHeader = (group: Group) => {
    const row = packing?.progress.byCategory.find(entry => entry.category === group.key);
    const own = group.custom ? packing?.customCategories.find(category => category.id === group.key) : undefined;
    if (own && renaming?.id === own.id) {
      return (
        <form
          noValidate
          className="flex items-center gap-2"
          onSubmit={event => {
            event.preventDefault();
            if (!categoryNameError(renaming.name)) {
              renameCategory.mutate({id: own.id, name: renaming.name.trim()});
            }
          }}>
          <input
            value={renaming.name}
            maxLength={MAX_PACKING_CATEGORY_NAME + 10}
            aria-label={t('trips.packing.categoryManager.renameLabel')}
            aria-invalid={categoryNameError(renaming.name) ? true : undefined}
            onChange={event => setRenaming({id: own.id, name: event.target.value})}
            className="field h-9 min-w-0 flex-1 py-0 text-sm"
          />
          <button type="submit" aria-label={t('trips.packing.categoryManager.save')} disabled={renameCategory.isPending || !!categoryNameError(renaming.name)} className="grid size-8 place-items-center rounded-full text-emerald-600 hover:bg-emerald-50 disabled:opacity-40">
            <IoCheckmarkOutline size={18} />
          </button>
          <button type="button" aria-label={t('trips.packing.categoryManager.cancel')} onClick={() => setRenaming(null)} className="grid size-8 place-items-center rounded-full text-slate-500 hover:bg-slate-100">
            <IoCloseOutline size={18} />
          </button>
        </form>
      );
    }
    return (
      <div className="flex items-center gap-2">
        <h3 className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800">{group.label}</h3>
        <span className="text-xs font-medium text-slate-500" data-testid={`packing-group-count-${group.key}`}>
          {row?.packed ?? 0}/{row?.total ?? 0}
        </span>
        {own && (
          <>
            <button
              type="button"
              aria-label={`${t('trips.packing.categoryManager.rename')}: ${own.name}`}
              title={t('trips.packing.categoryManager.rename')}
              onClick={() => setRenaming({id: own.id, name: own.name})}
              className="grid size-8 place-items-center rounded-full text-slate-500 hover:bg-slate-100">
              <IoCreateOutline size={16} />
            </button>
            <button
              type="button"
              aria-label={`${t('trips.packing.categoryManager.delete')}: ${own.name}`}
              title={t('trips.packing.categoryManager.delete')}
              onClick={() => setDeletingCategory(own)}
              className="grid size-8 place-items-center rounded-full text-rose-500 hover:bg-rose-50">
              <IoTrashOutline size={16} />
            </button>
          </>
        )}
      </div>
    );
  };

  const loading = <div className="h-12 animate-pulse rounded-xl bg-slate-100" />;

  return (
    <section className="card space-y-4 p-4" aria-labelledby="trip-packing-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="trip-packing-title" className="flex items-center gap-2 font-semibold text-slate-900">
          <IoBagCheckOutline size={18} />
          {t('trips.packing.title')}
        </h2>
        {packing && (
          <button
            type="button"
            className="btn btn-primary flex items-center gap-1 px-3 py-2 text-sm"
            onClick={() => setEditing('new')}>
            <IoAddOutline size={16} />
            {t('trips.packing.add')}
          </button>
        )}
      </div>
      <p className="text-xs text-slate-500">{t('trips.packing.hint')}</p>

      {query.isLoading && loading}
      {query.isError && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700" role="alert">
          <span>{t('trips.packing.loadFailed')}</span>
          <button type="button" className="font-semibold underline" onClick={() => query.refetch()}>
            {t('trips.packing.retry')}
          </button>
        </div>
      )}

      {!query.isLoading && !query.isError && (
        <>
          {!packing && (
            <div className="space-y-3 rounded-xl border border-dashed border-slate-300 p-4 text-center" data-testid="packing-empty">
              <p className="text-sm text-slate-600">{t('trips.packing.empty')}</p>
              <button type="button" className="btn btn-outline px-4 py-2 text-sm" disabled={create.isPending} onClick={() => create.mutate()}>
                {t('trips.packing.create')}
              </button>
            </div>
          )}

          {packing && <PackingProgress progress={packing.progress} />}

          <PackingAiPanel
            aiNotes={packing?.aiNotes ?? []}
            hasSuggestions={Boolean(packing?.aiGeneratedAt)}
            busy={generate.isPending}
            onGenerate={askGenerate}
          />

          {packing && (
            <>
              {editing && (
                <PackingItemForm
                  key={editing === 'new' ? 'new' : editing.id}
                  initial={editing === 'new' ? emptyPackingForm() : formOfItem(editing)}
                  categories={categoryOptions}
                  busy={save.isPending}
                  editing={editing !== 'new'}
                  onSubmit={form => save.mutate(form)}
                  onCancel={() => setEditing(null)}
                />
              )}

              {packing.items.length > 0 && (
                <label className="flex w-fit cursor-pointer items-center gap-2 text-sm text-slate-600">
                  <input type="checkbox" checked={onlyOpen} onChange={event => setOnlyOpen(event.target.checked)} className="size-4 accent-brand-600" />
                  {t('trips.packing.onlyOpen')}
                </label>
              )}

              {packing.items.length === 0 && <p className="text-sm text-slate-500">{t('trips.packing.noItems')}</p>}
              {onlyOpen && packing.items.length > 0 && groups.length === 0 && (
                <p className="text-sm font-medium text-emerald-700">{t('trips.packing.allPacked')}</p>
              )}

              <div className="space-y-4">
                {groups.map(group => (
                  <div key={group.key} className="space-y-2" data-testid={`packing-group-${group.key}`}>
                    {groupHeader(group)}
                    {group.shown.length > 0 ? (
                      <ul className="space-y-2">{group.shown.map(itemRow)}</ul>
                    ) : (
                      <p className="text-xs text-slate-500">{t('trips.packing.emptyCategory')}</p>
                    )}
                  </div>
                ))}
              </div>

              <form
                noValidate
                className="space-y-1 border-t border-slate-100 pt-3"
                onSubmit={event => {
                  event.preventDefault();
                  submitCategory();
                }}>
                <label htmlFor="packing-category-name" className="text-sm font-medium text-slate-700">
                  {t('trips.packing.categoryManager.title')}
                </label>
                <div className="flex gap-2">
                  <input
                    id="packing-category-name"
                    value={categoryName}
                    maxLength={MAX_PACKING_CATEGORY_NAME + 10}
                    disabled={ownCount >= MAX_PACKING_CUSTOM_CATEGORIES}
                    placeholder={t('trips.packing.categoryManager.placeholder')}
                    aria-invalid={categoryError ? true : undefined}
                    onChange={event => setCategoryName(event.target.value)}
                    className="field h-10 min-w-0 flex-1 py-0"
                  />
                  <button type="submit" className="btn btn-outline h-10 shrink-0 px-4 text-sm" disabled={addCategory.isPending || ownCount >= MAX_PACKING_CUSTOM_CATEGORIES}>
                    {t('trips.packing.categoryManager.add')}
                  </button>
                </div>
                <FieldError role="alert">{categoryError ? String(t(categoryError, {max: MAX_PACKING_CATEGORY_NAME})) : undefined}</FieldError>
                {ownCount >= MAX_PACKING_CUSTOM_CATEGORIES && (
                  <p className="text-xs text-slate-500">{t('trips.packing.categoryManager.full', {max: MAX_PACKING_CUSTOM_CATEGORIES})}</p>
                )}
              </form>

              <div className="flex justify-end">
                <button type="button" className="flex items-center gap-1 text-sm font-medium text-rose-600 hover:underline" onClick={() => setDeletingList(true)}>
                  <IoTrashOutline size={16} />
                  {t('trips.packing.deleteList')}
                </button>
              </div>
            </>
          )}
        </>
      )}

      <ConfirmModal
        visible={deletingList}
        danger
        title={t('trips.packing.deleteListTitle')}
        confirmText={t('common.delete')}
        onCancel={() => setDeletingList(false)}
        onConfirm={() => {
          removeList.mutate();
          setDeletingList(false);
        }}>
        <p className="text-center text-sm text-slate-600">{t('trips.packing.deleteListText')}</p>
      </ConfirmModal>

      <ConfirmModal
        visible={deletingCategory !== null}
        danger
        title={t('trips.packing.categoryManager.deleteTitle')}
        confirmText={t('common.delete')}
        onCancel={() => setDeletingCategory(null)}
        onConfirm={() => {
          if (deletingCategory) {
            removeCategory.mutate(deletingCategory.id);
          }
          setDeletingCategory(null);
        }}>
        <p className="text-center text-sm text-slate-600">{t('trips.packing.categoryManager.deleteText', {name: deletingCategory?.name ?? ''})}</p>
      </ConfirmModal>

      <ConfirmModal
        visible={askedAi !== null}
        title={
          <span className="flex items-center justify-center gap-2">
            <IoSparklesOutline aria-hidden />
            {t('trips.packing.ai.regenerateTitle')}
          </span>
        }
        confirmText={t('trips.packing.ai.regenerate')}
        onCancel={() => setAskedAi(null)}
        onConfirm={() => {
          if (askedAi) {
            generate.mutate(askedAi);
          }
          setAskedAi(null);
        }}>
        <p className="text-center text-sm text-slate-600">{t('trips.packing.ai.regenerateText')}</p>
      </ConfirmModal>
    </section>
  );
}
