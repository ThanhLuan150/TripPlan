import {useMemo, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {StyleSheet, Text, TextInput, TouchableOpacity, View} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {useQueryClient} from '@tanstack/react-query';
import {
  MAX_PACKING_CATEGORY_NAME,
  MAX_PACKING_CUSTOM_CATEGORIES,
  PACKING_CATEGORIES,
  PackingGenerateInput,
  PackingItem,
  PackingList as Packing,
  tripsApi,
} from '../../api';
import {queryKeys, useTripPacking} from '../../hooks/queries';
import {useApiMutation} from '../../hooks/useApiMutation';
import {alert} from '../../lib/alert';
import {errorText} from '../../lib/apiClient';
import {
  PackingForm,
  categoryNameError,
  emptyPackingForm,
  formOfItem,
  packingAiErrorKey,
  packingErrorKey,
  toPackingInput,
  withPacked,
} from '../../lib/packing';
import {colors, radius} from '../../lib/theme';
import ConfirmModal from '../ConfirmModal';
import FieldError from '../FieldError';
import AiPanel from './AiPanel';
import ItemForm, {CategoryOption} from './ItemForm';
import {styles as shared} from './styles';

type Group = {key: string; custom: boolean; label: string; all: PackingItem[]; shown: PackingItem[]};

// The packing list and travel checklist (TRIP-004) of the signed-in person for this trip. Every person who can
// open the trip (owner, edit and view members) has a list of their own; nobody sees another person's list.
export default function PackingList({tripId}: {tripId: string}) {
  const {t} = useTranslation();
  const qc = useQueryClient();
  const key = queryKeys.tripPacking(tripId);
  // null: form closed, 'new': adding, otherwise the item being edited
  const [editing, setEditing] = useState<PackingItem | 'new' | null>(null);
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [deletingList, setDeletingList] = useState(false);
  const [deletingCategory, setDeletingCategory] = useState<{id: string; name: string} | null>(null);
  const [askedAi, setAskedAi] = useState<PackingGenerateInput | null>(null);
  const [categoryName, setCategoryName] = useState('');
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [renaming, setRenaming] = useState<{id: string; name: string} | null>(null);

  const query = useTripPacking(tripId);
  const packing = query.data ?? null;

  const store = (next: Packing | null) => qc.setQueryData(key, next);
  const reload = () => qc.invalidateQueries({queryKey: key});
  // why something failed: the reason the backend gave in the app's words, else the text of the error
  const failure = (title: string) => (e: unknown) => {
    const known = packingErrorKey(e);
    alert.error(t(title), known ? t(known) : errorText(e));
  };

  const create = useApiMutation(() => tripsApi.createPacking(tripId), {
    onSuccess: next => {
      store(next);
      alert.success(t('trips.packing.created'));
    },
    onError: failure('trips.packing.errors.saveFailed'),
  });
  const removeList = useApiMutation(() => tripsApi.deletePacking(tripId), {
    onSuccess: () => {
      store(null);
      setEditing(null);
      alert.success(t('trips.packing.listDeleted'));
    },
    onError: failure('trips.packing.errors.deleteFailed'),
  });
  const generate = useApiMutation(
    (input: PackingGenerateInput) => tripsApi.generatePacking(tripId, input),
    {
      onSuccess: ({packing: next, summary}) => {
        store(next);
        alert.success(
          t('trips.packing.ai.done', {added: summary.added, removed: summary.removed}),
        );
      },
      onError: e => alert.error(t(packingAiErrorKey(e))),
    },
  );
  const save = useApiMutation(
    (form: PackingForm) =>
      editing && editing !== 'new'
        ? tripsApi.updatePackingItem(tripId, editing.id, toPackingInput(form))
        : tripsApi.addPackingItem(tripId, toPackingInput(form)),
    {
      onSuccess: () => {
        setEditing(null);
        reload();
      },
      onError: failure('trips.packing.errors.saveFailed'),
    },
  );
  const remove = useApiMutation((item: PackingItem) => tripsApi.removePackingItem(tripId, item.id), {
    onSuccess: reload,
    onError: failure('trips.packing.errors.deleteFailed'),
  });
  // ticking an item shows at once and is undone when the server refuses
  const toggle = useApiMutation(
    ({item, packed}: {item: PackingItem; packed: boolean}) =>
      tripsApi.setPackingItemPacked(tripId, item.id, packed),
    {
      onMutate: async ({item, packed}) => {
        await qc.cancelQueries({queryKey: key});
        // an item can only be ticked from the list on the screen, so the list is in the cache
        const previous = qc.getQueryData<Packing>(key)!;
        store(withPacked(previous, item.id, packed));
        return {previous};
      },
      onError: (e, _vars, context) => {
        store(context!.previous);
        failure('trips.packing.errors.toggleFailed')(e);
      },
      onSuccess: ({progress}) =>
        qc.setQueryData<Packing | null>(key, current => (current ? {...current, progress} : current)),
    },
  );
  const addCategory = useApiMutation((name: string) => tripsApi.addPackingCategory(tripId, name), {
    onSuccess: next => {
      store(next);
      setCategoryName('');
      setCategoryTouched(false);
    },
    onError: failure('trips.packing.errors.saveFailed'),
  });
  const renameCategory = useApiMutation(
    ({id, name}: {id: string; name: string}) => tripsApi.renamePackingCategory(tripId, id, name),
    {
      onSuccess: next => {
        store(next);
        setRenaming(null);
      },
      onError: failure('trips.packing.errors.saveFailed'),
    },
  );
  const removeCategory = useApiMutation(
    (id: string) => tripsApi.removePackingCategory(tripId, id),
    {
      onSuccess: next => store(next),
      onError: failure('trips.packing.errors.deleteFailed'),
    },
  );

  // the dropdown shows labels: an own category named like another one gets a number so each label is unique
  const categoryOptions: CategoryOption[] = useMemo(() => {
    const options: CategoryOption[] = PACKING_CATEGORIES.map(value => ({
      value,
      label: t(`trips.packing.categories.${value}`),
    }));
    for (const own of packing?.customCategories ?? []) {
      let label = own.name;
      let n = 2;
      while (options.some(option => option.label === label)) {
        label = `${own.name} (${n++})`;
      }
      options.push({value: own.id, label});
    }
    return options;
  }, [packing?.customCategories, t]);

  const groups: Group[] = useMemo(() => {
    if (!packing) {
      return [];
    }
    const own = packing.customCategories.map(category => ({
      key: category.id,
      custom: true,
      label: category.name,
    }));
    const standard = PACKING_CATEGORIES.map(value => ({
      key: value as string,
      custom: false,
      label: t(`trips.packing.categories.${value}`),
    }));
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
  const full = ownCount >= MAX_PACKING_CUSTOM_CATEGORIES;

  const itemRow = (item: PackingItem) => (
    <View key={item.id} style={local.item} testID={`packing-item-${item.id}`}>
      <TouchableOpacity
        accessibilityRole="checkbox"
        accessibilityState={{checked: item.packed}}
        accessibilityLabel={item.name}
        style={local.itemToggle}
        onPress={() => toggle.mutate({item, packed: !item.packed})}>
        <Ionicons
          name={item.packed ? 'checkbox' : 'square-outline'}
          size={22}
          color={item.packed ? colors.primaryDark : colors.muted}
        />
        <View style={local.itemBody}>
          <Text style={[local.itemName, item.packed && local.struck]}>
            {item.name}
            {item.quantity > 1 ? `  ×${item.quantity}` : ''}
          </Text>
          {item.source === 'ai' && <Text style={local.aiBadge}>{t('trips.packing.aiBadge')}</Text>}
          {!!item.note && <Text style={local.itemMeta}>{item.note}</Text>}
        </View>
      </TouchableOpacity>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`${t('trips.packing.edit')}: ${item.name}`}
        style={local.icon}
        onPress={() => setEditing(item)}>
        <Ionicons name="create-outline" size={18} color={colors.muted} />
      </TouchableOpacity>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`${t('trips.packing.remove')}: ${item.name}`}
        style={local.icon}
        onPress={() => remove.mutate(item)}>
        <Ionicons name="trash-outline" size={18} color={colors.error} />
      </TouchableOpacity>
    </View>
  );

  const groupHeader = (group: Group) => {
    const row = packing?.progress.byCategory.find(entry => entry.category === group.key);
    const own = group.custom
      ? packing?.customCategories.find(category => category.id === group.key)
      : undefined;
    if (own && renaming?.id === own.id) {
      return (
        <View style={local.renameRow}>
          <TextInput
            value={renaming.name}
            onChangeText={name => setRenaming({id: own.id, name})}
            accessibilityLabel={t('trips.packing.categoryManager.renameLabel')}
            maxLength={MAX_PACKING_CATEGORY_NAME + 10}
            style={[
              shared.input,
              local.renameInput,
              !!categoryNameError(renaming.name) && shared.invalid,
            ]}
          />
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('trips.packing.categoryManager.save')}
            disabled={renameCategory.isPending || !!categoryNameError(renaming.name)}
            style={[local.icon, !!categoryNameError(renaming.name) && shared.disabled]}
            onPress={() => {
              if (!categoryNameError(renaming.name)) {
                renameCategory.mutate({id: own.id, name: renaming.name.trim()});
              }
            }}>
            <Ionicons name="checkmark" size={20} color={colors.primaryDark} />
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('trips.packing.categoryManager.cancel')}
            style={local.icon}
            onPress={() => setRenaming(null)}>
            <Ionicons name="close" size={20} color={colors.muted} />
          </TouchableOpacity>
        </View>
      );
    }
    return (
      <View style={local.groupHead}>
        <Text style={local.groupTitle} numberOfLines={1}>
          {group.label}
        </Text>
        <Text style={local.itemMeta} testID={`packing-group-count-${group.key}`}>
          {`${row?.packed ?? 0}/${row?.total ?? 0}`}
        </Text>
        {own && (
          <>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={`${t('trips.packing.categoryManager.rename')}: ${own.name}`}
              style={local.icon}
              onPress={() => setRenaming({id: own.id, name: own.name})}>
              <Ionicons name="create-outline" size={16} color={colors.muted} />
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={`${t('trips.packing.categoryManager.delete')}: ${own.name}`}
              style={local.icon}
              onPress={() => setDeletingCategory(own)}>
              <Ionicons name="trash-outline" size={16} color={colors.error} />
            </TouchableOpacity>
          </>
        )}
      </View>
    );
  };

  const progress = packing?.progress;

  return (
    <View style={shared.card}>
      <View style={shared.head}>
        <Text style={shared.title} accessibilityRole="header">
          {t('trips.packing.title')}
        </Text>
        {packing && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('trips.packing.add')}
            style={shared.button}
            onPress={() => setEditing('new')}>
            <Text style={shared.buttonText}>{t('trips.packing.add')}</Text>
          </TouchableOpacity>
        )}
      </View>
      <Text style={shared.hint}>{t('trips.packing.hint')}</Text>

      {query.isLoading && <View style={local.skeleton} testID="packing-loading" />}
      {query.isError && (
        <Text style={shared.error}>
          {t('trips.packing.loadFailed')}{' '}
          <Text
            style={shared.retry}
            accessibilityRole="button"
            accessibilityLabel={t('trips.packing.retry')}
            onPress={() => query.refetch()}>
            {t('trips.packing.retry')}
          </Text>
        </Text>
      )}

      {!query.isLoading && !query.isError && (
        <>
          {!packing && (
            <View style={shared.empty} testID="packing-empty">
              <Text style={local.emptyText}>{t('trips.packing.empty')}</Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={t('trips.packing.create')}
                disabled={create.isPending}
                style={[shared.button, shared.cancel, create.isPending && shared.disabled]}
                onPress={() => create.mutate()}>
                <Text style={shared.cancelText}>{t('trips.packing.create')}</Text>
              </TouchableOpacity>
            </View>
          )}

          {progress && (
            <View style={local.progress} testID="packing-progress">
              <View style={shared.head}>
                <Text style={local.progressText}>
                  {progress.total === 0
                    ? t('trips.packing.progress.none')
                    : t('trips.packing.progress.count', {
                        packed: progress.packed,
                        total: progress.total,
                      })}
                </Text>
                <Text style={local.percent} testID="packing-percent">{`${progress.percent}%`}</Text>
              </View>
              <View
                accessibilityRole="progressbar"
                accessibilityLabel={t('trips.packing.progress.label')}
                accessibilityValue={{min: 0, max: 100, now: progress.percent}}
                style={local.track}>
                <View
                  style={[
                    local.fill,
                    {width: `${progress.percent}%`},
                    progress.complete && local.fillDone,
                  ]}
                />
              </View>
              {progress.complete && (
                <Text style={local.doneText}>{t('trips.packing.progress.complete')}</Text>
              )}
            </View>
          )}

          <AiPanel
            aiNotes={packing?.aiNotes ?? []}
            hasSuggestions={Boolean(packing?.aiGeneratedAt)}
            busy={generate.isPending}
            onGenerate={askGenerate}
          />

          {packing && (
            <>
              {editing && (
                <ItemForm
                  key={editing === 'new' ? 'new' : editing.id}
                  initial={editing === 'new' ? emptyPackingForm() : formOfItem(editing)}
                  categories={categoryOptions}
                  isEdit={editing !== 'new'}
                  busy={save.isPending}
                  onSubmit={form => save.mutate(form)}
                  onCancel={() => setEditing(null)}
                />
              )}

              {packing.items.length > 0 && (
                <TouchableOpacity
                  accessibilityRole="checkbox"
                  accessibilityState={{checked: onlyOpen}}
                  accessibilityLabel={t('trips.packing.onlyOpen')}
                  style={local.filter}
                  onPress={() => setOnlyOpen(value => !value)}>
                  <Ionicons
                    name={onlyOpen ? 'checkbox' : 'square-outline'}
                    size={20}
                    color={onlyOpen ? colors.primaryDark : colors.muted}
                  />
                  <Text style={local.filterText}>{t('trips.packing.onlyOpen')}</Text>
                </TouchableOpacity>
              )}

              {packing.items.length === 0 && (
                <Text style={shared.hint}>{t('trips.packing.noItems')}</Text>
              )}
              {onlyOpen && packing.items.length > 0 && groups.length === 0 && (
                <Text style={local.doneText}>{t('trips.packing.allPacked')}</Text>
              )}

              {groups.map(group => (
                <View key={group.key} style={local.group} testID={`packing-group-${group.key}`}>
                  {groupHeader(group)}
                  {group.shown.length > 0 ? (
                    group.shown.map(itemRow)
                  ) : (
                    <Text style={shared.hint}>{t('trips.packing.emptyCategory')}</Text>
                  )}
                </View>
              ))}

              <View style={local.categoryBox}>
                <Text style={shared.label}>{t('trips.packing.categoryManager.title')}</Text>
                <View style={local.categoryRow}>
                  <TextInput
                    value={categoryName}
                    onChangeText={setCategoryName}
                    editable={!full}
                    accessibilityLabel={t('trips.packing.categoryManager.title')}
                    placeholder={t('trips.packing.categoryManager.placeholder')}
                    maxLength={MAX_PACKING_CATEGORY_NAME + 10}
                    style={[shared.input, local.categoryInput, !!categoryError && shared.invalid]}
                  />
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={t('trips.packing.categoryManager.add')}
                    disabled={addCategory.isPending || full}
                    style={[shared.button, (addCategory.isPending || full) && shared.disabled]}
                    onPress={submitCategory}>
                    <Text style={shared.buttonText}>{t('trips.packing.categoryManager.add')}</Text>
                  </TouchableOpacity>
                </View>
                <FieldError
                  message={
                    categoryError
                      ? t(categoryError, {max: MAX_PACKING_CATEGORY_NAME})
                      : false
                  }
                />
                {full && (
                  <Text style={shared.hint}>
                    {t('trips.packing.categoryManager.full', {max: MAX_PACKING_CUSTOM_CATEGORIES})}
                  </Text>
                )}
              </View>

              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={t('trips.packing.deleteList')}
                style={local.deleteList}
                onPress={() => setDeletingList(true)}>
                <Ionicons name="trash-outline" size={16} color={colors.error} />
                <Text style={local.deleteListText}>{t('trips.packing.deleteList')}</Text>
              </TouchableOpacity>
            </>
          )}
        </>
      )}

      <ConfirmModal
        visible={deletingList}
        title={t('trips.packing.deleteListTitle')}
        confirmText={t('common.delete')}
        onCancel={() => setDeletingList(false)}
        onConfirm={() => {
          removeList.mutate();
          setDeletingList(false);
        }}>
        <Text style={local.modalText}>{t('trips.packing.deleteListText')}</Text>
      </ConfirmModal>
      <ConfirmModal
        visible={deletingCategory !== null}
        title={t('trips.packing.categoryManager.deleteTitle')}
        confirmText={t('common.delete')}
        onCancel={() => setDeletingCategory(null)}
        onConfirm={() => {
          removeCategory.mutate(deletingCategory!.id);
          setDeletingCategory(null);
        }}>
        <Text style={local.modalText}>
          {t('trips.packing.categoryManager.deleteText', {name: deletingCategory?.name ?? ''})}
        </Text>
      </ConfirmModal>
      <ConfirmModal
        visible={askedAi !== null}
        title={t('trips.packing.ai.regenerateTitle')}
        confirmText={t('trips.packing.ai.regenerate')}
        onCancel={() => setAskedAi(null)}
        onConfirm={() => {
          generate.mutate(askedAi!);
          setAskedAi(null);
        }}>
        <Text style={local.modalText}>{t('trips.packing.ai.regenerateText')}</Text>
      </ConfirmModal>
    </View>
  );
}

const local = StyleSheet.create({
  skeleton: {height: 48, marginTop: 10, borderRadius: radius.sm, backgroundColor: '#F1F5F9'},
  emptyText: {fontSize: 13, color: colors.body, textAlign: 'center', marginBottom: 10},
  progress: {marginTop: 12},
  progressText: {flex: 1, fontSize: 14, fontWeight: '600', color: colors.text},
  percent: {fontSize: 14, fontWeight: '700', color: colors.primaryDark},
  track: {
    height: 10,
    marginTop: 6,
    borderRadius: radius.pill,
    overflow: 'hidden',
    backgroundColor: '#F1F5F9',
  },
  fill: {height: '100%', borderRadius: radius.pill, backgroundColor: colors.primary},
  fillDone: {backgroundColor: '#10B981'},
  doneText: {marginTop: 6, fontSize: 13, fontWeight: '600', color: '#047857'},
  filter: {flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12},
  filterText: {fontSize: 13, color: colors.body},
  group: {marginTop: 14},
  groupHead: {flexDirection: 'row', alignItems: 'center', gap: 4},
  groupTitle: {flex: 1, fontSize: 14, fontWeight: '700', color: colors.text},
  renameRow: {flexDirection: 'row', alignItems: 'center', gap: 4},
  renameInput: {flex: 1, paddingVertical: 6},
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginTop: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
  },
  itemToggle: {flex: 1, flexDirection: 'row', alignItems: 'flex-start', gap: 10},
  itemBody: {flex: 1},
  itemName: {fontSize: 14, fontWeight: '600', color: colors.text},
  itemMeta: {fontSize: 12, color: colors.muted},
  struck: {textDecorationLine: 'line-through', color: colors.muted},
  aiBadge: {fontSize: 11, fontWeight: '700', color: '#6D28D9'},
  icon: {padding: 4},
  categoryBox: {
    marginTop: 14,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  categoryRow: {flexDirection: 'row', alignItems: 'center', gap: 8},
  categoryInput: {flex: 1},
  deleteList: {
    flexDirection: 'row',
    alignSelf: 'flex-end',
    alignItems: 'center',
    gap: 4,
    marginTop: 12,
    padding: 4,
  },
  deleteListText: {fontSize: 13, fontWeight: '600', color: colors.error},
  modalText: {fontSize: 14, color: colors.body, textAlign: 'center'},
});
