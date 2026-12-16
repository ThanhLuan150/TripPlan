import {Text, TextInput, TouchableOpacity} from 'react-native';
import i18n from '../src/i18n';
import {PackingItem, PackingList as Packing, tripsApi} from '../src/api';
import ConfirmModal from '../src/components/ConfirmModal';
import DropdownInput from '../src/components/DropdownInput';
import PackingList from '../src/components/PackingList';
import {subscribeAlert} from '../src/lib/alert';
import {progressOf} from '../src/lib/packing';
import {act, allText, flush, press, renderApp} from './helpers/render';

jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  tripsApi: {
    packing: jest.fn(),
    createPacking: jest.fn(),
    deletePacking: jest.fn(),
    generatePacking: jest.fn(),
    addPackingItem: jest.fn(),
    updatePackingItem: jest.fn(),
    setPackingItemPacked: jest.fn(),
    removePackingItem: jest.fn(),
    addPackingCategory: jest.fn(),
    renamePackingCategory: jest.fn(),
    removePackingCategory: jest.fn(),
  },
}));

const t = (key: string, opts?: object) => (i18n.t as any)(key, opts) as string;
type Tree = ReturnType<typeof renderApp>;
const api = tripsApi as unknown as Record<keyof typeof tripsApi, jest.Mock>;

const item = (id: string, name: string, category: string, extra: Partial<PackingItem> = {}): PackingItem => ({
  id,
  name,
  category,
  quantity: 1,
  note: '',
  packed: false,
  packedAt: null,
  source: 'manual',
  createdAt: '2026-03-01T00:00:00.000Z',
  ...extra,
});
const BEACH = {id: 'c1', name: 'Beach gear'};
const BABY = {id: 'c2', name: 'Baby'};
const list = (items: PackingItem[], extra: Partial<Packing> = {}): Packing => {
  const customCategories = extra.customCategories ?? [];
  return {
    id: 'p1',
    tripId: 't1',
    customCategories,
    aiNotes: [],
    aiGeneratedAt: null,
    items,
    progress: progressOf(items, customCategories.map(c => c.id)),
    ...extra,
  };
};
const shirt = item('i1', 'T-shirt', 'clothing', {quantity: 3, note: 'Cotton', source: 'ai'});
const passport = item('i2', 'Passport', 'documents', {packed: true, packedAt: '2026-03-01T08:00:00.000Z'});
const sunscreen = item('i3', 'Sunscreen', 'toiletries', {source: 'ai'});
const float = item('i4', 'Pool float', 'c1');
const sample = () => list([shirt, passport, sunscreen, float], {customCategories: [BEACH, BABY]});

const button = (tree: Tree, label: string) =>
  tree.root.findAll(n => n.props.accessibilityLabel === label && n.props.onPress && n.type === TouchableOpacity)[0];
const field = (tree: Tree, label: string) =>
  tree.root.findAll(n => n.type === TextInput && n.props.accessibilityLabel === label)[0];
const type = (tree: Tree, label: string, text: string) => act(() => field(tree, label).props.onChangeText(text));
const modals = (tree: Tree) => tree.root.findAllByType(ConfirmModal);
const dropdowns = (tree: Tree) => tree.root.findAllByType(DropdownInput);
const checked = (tree: Tree, label: string) => button(tree, label).props.accessibilityState.checked;
const retryLink = (tree: Tree) =>
  tree.root.findAll(n => n.type === Text && n.props.accessibilityLabel === t('trips.packing.retry') && n.props.onPress)[0];
const mount = async () => {
  const tree = renderApp(<PackingList tripId="t1" />);
  await flush();
  return tree;
};
const showing = (value: Packing | null) => api.packing.mockResolvedValue(value);

let alerts: any[] = [];
let off: () => void;
beforeEach(() => {
  jest.resetAllMocks();
  showing(sample());
  alerts = [];
  off = subscribeAlert(a => alerts.push(a));
});
afterEach(() => off());

describe('PackingList: loading and empty states', () => {
  it('shows a placeholder while loading', () => {
    api.packing.mockReturnValue(new Promise(() => undefined));
    const tree = renderApp(<PackingList tripId="t1" />);

    expect(allText(tree)).toContain(t('trips.packing.title'));
    expect(tree.root.findAll(n => n.props.testID === 'packing-loading').length).toBeGreaterThan(0);
    expect(tree.root.findAll(n => n.props.testID === 'packing-empty')).toHaveLength(0);
  });

  it('offers to try again when the list cannot be loaded', async () => {
    api.packing.mockRejectedValueOnce(new Error('x'));
    showing(null);
    const tree = await mount();
    expect(allText(tree)).toContain(t('trips.packing.loadFailed'));

    press(retryLink(tree));
    await flush();

    expect(api.packing).toHaveBeenCalledTimes(2);
    expect(allText(tree)).toContain(t('trips.packing.empty'));
  });

  it('shows the empty state with the AI panel and no "add item" button when there is no list yet', async () => {
    showing(null);
    const tree = await mount();
    const text = allText(tree);

    expect(text).toContain(t('trips.packing.empty'));
    expect(text).toContain(t('trips.packing.ai.title'));
    expect(button(tree, t('trips.packing.add'))).toBeUndefined();
    expect(button(tree, t('trips.packing.create'))).toBeDefined();
  });

  it('creates an empty list', async () => {
    showing(null);
    api.createPacking.mockResolvedValue(list([]));
    const tree = await mount();

    press(button(tree, t('trips.packing.create')));
    await flush();

    expect(api.createPacking).toHaveBeenCalledWith('t1');
    expect(alerts.at(-1)).toMatchObject({type: 'success', title: t('trips.packing.created')});
    const text = allText(tree);
    expect(text).toContain(t('trips.packing.progress.none'));
    expect(text).toContain(t('trips.packing.noItems'));
    expect(button(tree, t('trips.packing.add'))).toBeDefined();
  });

  it('disables the button while the list is being created', async () => {
    showing(null);
    api.createPacking.mockReturnValue(new Promise(() => undefined));
    const tree = await mount();

    press(button(tree, t('trips.packing.create')));
    await flush();

    expect(button(tree, t('trips.packing.create')).props.disabled).toBe(true);
  });

  it('tells the person when the list cannot be created', async () => {
    showing(null);
    api.createPacking.mockRejectedValue({response: {status: 500, data: {message: 'Boom'}}});
    const tree = await mount();

    press(button(tree, t('trips.packing.create')));
    await flush();

    expect(alerts.at(-1)).toMatchObject({type: 'error', title: t('trips.packing.errors.saveFailed'), message: 'Boom'});
    expect(allText(tree)).toContain(t('trips.packing.empty'));
  });
});

describe('PackingList: the checklist', () => {
  it('groups the items: the standard categories that have items, then every own category', async () => {
    const tree = await mount();
    const keys = tree.root
      .findAll(n => typeof n.props.testID === 'string' && /^packing-group-(?!count)/.test(n.props.testID))
      .map(n => n.props.testID)
      .filter((id, index, all) => all.indexOf(id) === index);

    expect(keys).toEqual([
      'packing-group-clothing',
      'packing-group-toiletries',
      'packing-group-documents',
      'packing-group-c1',
      'packing-group-c2',
    ]);
    const text = allText(tree);
    expect(text).toContain(t('trips.packing.categories.clothing'));
    expect(text).toContain('Beach gear');
    // an own category with nothing in it is still shown
    expect(text).toContain(t('trips.packing.emptyCategory'));
    expect(text).not.toContain(t('trips.packing.categories.medical'));
  });

  it('shows each item with its quantity, note and AI badge, and how many of each group are packed', async () => {
    const text = allText(await mount());

    expect(text).toContain('T-shirt  ×3');
    expect(text).toContain('Cotton');
    expect(text).toContain(t('trips.packing.aiBadge'));
    expect(text).toContain('Pool float');
    expect(text).not.toContain('Pool float  ×');
    expect(text).toContain('0/1');
    expect(text).toContain('1/1');
    expect(text).toContain('0/0');
  });

  it('shows 0/0 for a group the server sent no count for', async () => {
    const bare = sample();
    showing({...bare, progress: {...bare.progress, byCategory: []}});

    expect(allText(await mount())).toContain('0/0');
  });

  it('shows how far the preparation is', async () => {
    const tree = await mount();
    const text = allText(tree);

    expect(text).toContain(t('trips.packing.progress.count', {packed: 1, total: 4}));
    expect(text).toContain('25%');
    expect(checked(tree, 'Passport')).toBe(true);
    expect(checked(tree, 'T-shirt')).toBe(false);
  });

  it('marks an item as packed at once and keeps the answer of the server', async () => {
    const after = [{...shirt, packed: true}, passport, sunscreen, float];
    let answer!: (value: unknown) => void;
    api.setPackingItemPacked.mockReturnValue(new Promise(resolve => (answer = resolve)));
    const tree = await mount();

    press(button(tree, 'T-shirt'));
    await flush();
    // before the server answers, the screen is already updated
    expect(checked(tree, 'T-shirt')).toBe(true);
    expect(allText(tree)).toContain('50%');

    await act(async () => answer({item: after[0], progress: progressOf(after, ['c1', 'c2'])}));
    await flush();

    expect(api.setPackingItemPacked).toHaveBeenCalledWith('t1', 'i1', true);
    expect(allText(tree)).toContain(t('trips.packing.progress.count', {packed: 2, total: 4}));
    expect(checked(tree, 'T-shirt')).toBe(true);
  });

  it('does not bring a deleted list back when a late answer arrives', async () => {
    let answer!: (value: unknown) => void;
    api.setPackingItemPacked.mockReturnValue(new Promise(resolve => (answer = resolve)));
    api.deletePacking.mockResolvedValue({message: 'ok'});
    const tree = await mount();

    press(button(tree, 'T-shirt'));
    await flush();
    press(button(tree, t('trips.packing.deleteList')));
    act(() => modals(tree).find(m => m.props.title === t('trips.packing.deleteListTitle'))!.props.onConfirm());
    await flush();
    await act(async () => answer({item: shirt, progress: progressOf([shirt], [])}));
    await flush();

    expect(allText(tree)).toContain(t('trips.packing.empty'));
    expect(tree.root.findAll(n => n.props.testID === 'packing-progress')).toHaveLength(0);
  });

  it('unmarks a packed item', async () => {
    const after = [shirt, {...passport, packed: false}, sunscreen, float];
    api.setPackingItemPacked.mockResolvedValue({item: after[1], progress: progressOf(after, ['c1', 'c2'])});
    const tree = await mount();

    press(button(tree, 'Passport'));
    await flush();

    expect(api.setPackingItemPacked).toHaveBeenCalledWith('t1', 'i2', false);
    expect(checked(tree, 'Passport')).toBe(false);
    expect(allText(tree)).toContain('0%');
  });

  it('shows the finished state when everything is packed', async () => {
    showing(list([{...shirt, packed: true}, passport]));
    const tree = await mount();

    expect(allText(tree)).toContain(t('trips.packing.progress.complete'));
    expect(allText(tree)).toContain('100%');
  });

  it('puts the checkbox back and tells the person when the server refuses', async () => {
    api.setPackingItemPacked.mockRejectedValue({response: {status: 500, data: {message: 'Nope'}}});
    const tree = await mount();

    press(button(tree, 'T-shirt'));
    await flush();

    expect(checked(tree, 'T-shirt')).toBe(false);
    expect(allText(tree)).toContain('25%');
    expect(alerts.at(-1)).toMatchObject({type: 'error', title: t('trips.packing.errors.toggleFailed'), message: 'Nope'});
  });

  it('can show only what is still to pack', async () => {
    const tree = await mount();

    press(button(tree, t('trips.packing.onlyOpen')));
    expect(button(tree, 'Passport')).toBeUndefined();
    expect(button(tree, 'T-shirt')).toBeDefined();
    // empty groups are hidden too
    expect(tree.root.findAll(n => n.props.testID === 'packing-group-c2')).toHaveLength(0);

    press(button(tree, t('trips.packing.onlyOpen')));
    expect(button(tree, 'Passport')).toBeDefined();
    expect(tree.root.findAll(n => n.props.testID === 'packing-group-c2').length).toBeGreaterThan(0);
  });

  it('says so when the filter has nothing left to show, and has no filter on an empty list', async () => {
    showing(list([{...passport}]));
    const tree = await mount();
    press(button(tree, t('trips.packing.onlyOpen')));
    expect(allText(tree)).toContain(t('trips.packing.allPacked'));

    showing(list([]));
    const empty = await mount();
    expect(button(empty, t('trips.packing.onlyOpen'))).toBeUndefined();
    expect(allText(empty)).toContain(t('trips.packing.noItems'));
  });
});

describe('PackingList: add, edit and delete an item', () => {
  const open = async (tree: Tree) => {
    press(button(tree, t('trips.packing.add')));
    await flush();
  };
  const save = async (tree: Tree) => {
    press(button(tree, t('trips.packing.form.save')));
    await flush();
  };

  it('adds an item: checks the form, then sends it trimmed and closes the form', async () => {
    api.addPackingItem.mockResolvedValue({item: item('i9', 'Hat', 'clothing'), progress: sample().progress});
    const tree = await mount();
    await open(tree);

    // nothing typed: a message, nothing sent
    await save(tree);
    expect(allText(tree)).toContain(t('trips.packing.errors.nameRequired'));
    expect(api.addPackingItem).not.toHaveBeenCalled();

    type(tree, t('trips.packing.form.name'), '  Wide   hat ');
    type(tree, t('trips.packing.form.quantity'), '2');
    type(tree, t('trips.packing.form.note'), 'beach');
    // the category dropdown is the first one of the form (the AI panel has another one)
    const category = dropdowns(tree).find(d => d.props.placeholder === t('trips.packing.form.category'))!;
    act(() => category.props.onPick(t('trips.packing.categories.clothing')));
    await save(tree);

    expect(api.addPackingItem).toHaveBeenCalledWith('t1', {name: 'Wide hat', category: 'clothing', quantity: 2, note: 'beach'});
    expect(field(tree, t('trips.packing.form.name'))).toBeUndefined();
    // the list is read again
    expect(api.packing.mock.calls.length).toBeGreaterThan(1);
  });

  it('offers the own categories in the form', async () => {
    api.addPackingItem.mockResolvedValue({item: item('i9', 'Goggles', 'c1'), progress: sample().progress});
    const tree = await mount();
    await open(tree);

    type(tree, t('trips.packing.form.name'), 'Goggles');
    const category = dropdowns(tree).find(d => d.props.placeholder === t('trips.packing.form.category'))!;
    expect(category.props.options).toEqual(expect.arrayContaining(['Beach gear', 'Baby', t('trips.packing.categories.other')]));
    act(() => category.props.onPick('Beach gear'));
    await save(tree);

    expect(api.addPackingItem).toHaveBeenCalledWith('t1', expect.objectContaining({name: 'Goggles', category: 'c1'}));
  });

  it('tells apart an own category named like a standard one', async () => {
    showing(list([shirt], {customCategories: [{id: 'c7', name: t('trips.packing.categories.other')}]}));
    api.addPackingItem.mockResolvedValue({item: item('i9', 'Goggles', 'c7'), progress: sample().progress});
    const tree = await mount();
    await open(tree);

    type(tree, t('trips.packing.form.name'), 'Goggles');
    const category = dropdowns(tree).find(d => d.props.placeholder === t('trips.packing.form.category'))!;
    expect(category.props.options).toContain(`${t('trips.packing.categories.other')} (2)`);
    act(() => category.props.onPick(`${t('trips.packing.categories.other')} (2)`));
    await save(tree);

    expect(api.addPackingItem).toHaveBeenCalledWith('t1', expect.objectContaining({category: 'c7'}));
  });

  it('rejects a quantity outside 1 to 99 and a note that is too long, without sending', async () => {
    const tree = await mount();
    await open(tree);

    type(tree, t('trips.packing.form.name'), 'Battery');
    type(tree, t('trips.packing.form.quantity'), '100');
    type(tree, t('trips.packing.form.note'), 'x'.repeat(201));
    await save(tree);

    const text = allText(tree);
    expect(text).toContain(t('trips.packing.errors.quantityInvalid', {max: 99}));
    expect(text).toContain(t('trips.packing.errors.noteLong', {max: 200}));
    expect(api.addPackingItem).not.toHaveBeenCalled();
  });

  it('opens and closes the category list of the form', async () => {
    const tree = await mount();
    await open(tree);
    const category = () => dropdowns(tree).find(d => d.props.placeholder === t('trips.packing.form.category'))!;

    act(() => category().props.onToggle());
    expect(category().props.open).toBe(true);
    act(() => category().props.onPick(t('trips.packing.categories.documents')));
    expect(category().props.open).toBe(false);
    expect(category().props.value).toBe(t('trips.packing.categories.documents'));
  });

  it('shows the saving state while the item is being saved', async () => {
    api.addPackingItem.mockReturnValue(new Promise(() => undefined));
    const tree = await mount();
    await open(tree);

    type(tree, t('trips.packing.form.name'), 'Hat');
    await save(tree);

    expect(button(tree, t('trips.packing.form.save')).props.disabled).toBe(true);
    expect(allText(tree)).toContain(t('trips.packing.form.saving'));
    expect(api.addPackingItem).toHaveBeenCalledTimes(1);
  });

  it('closes the form when cancelled', async () => {
    const tree = await mount();
    await open(tree);
    expect(field(tree, t('trips.packing.form.name'))).toBeDefined();

    press(button(tree, t('trips.packing.form.cancel')));

    expect(field(tree, t('trips.packing.form.name'))).toBeUndefined();
  });

  it.each([
    ['a repeated item', {response: {status: 409, data: {code: 'ITEM_EXISTS', message: 'x'}}}, 'trips.packing.errors.duplicate'],
    ['a full list', {response: {status: 400, data: {code: 'LIMIT', message: 'x'}}}, 'trips.packing.errors.limit'],
  ])('keeps the form open and tells why the item was not added: %s', async (_name, error, key) => {
    api.addPackingItem.mockRejectedValue(error);
    const tree = await mount();
    await open(tree);

    type(tree, t('trips.packing.form.name'), 'T-shirt');
    await save(tree);

    expect(alerts.at(-1)).toMatchObject({type: 'error', title: t('trips.packing.errors.saveFailed'), message: t(key)});
    expect(field(tree, t('trips.packing.form.name')).props.value).toBe('T-shirt');
  });

  it('shows the text of any other error', async () => {
    api.addPackingItem.mockRejectedValue({response: {status: 500, data: {message: 'Server said no'}}});
    const tree = await mount();
    await open(tree);

    type(tree, t('trips.packing.form.name'), 'Cap');
    await save(tree);

    expect(alerts.at(-1)).toMatchObject({type: 'error', message: 'Server said no'});
  });

  it('edits an item: the form starts with its values', async () => {
    api.updatePackingItem.mockResolvedValue({item: shirt, progress: sample().progress});
    const tree = await mount();

    press(button(tree, `${t('trips.packing.edit')}: T-shirt`));
    await flush();
    expect(field(tree, t('trips.packing.form.name')).props.value).toBe('T-shirt');
    expect(field(tree, t('trips.packing.form.quantity')).props.value).toBe('3');
    expect(field(tree, t('trips.packing.form.note')).props.value).toBe('Cotton');

    type(tree, t('trips.packing.form.name'), 'Long-sleeve shirt');
    await save(tree);

    expect(api.updatePackingItem).toHaveBeenCalledWith('t1', 'i1', {
      name: 'Long-sleeve shirt',
      category: 'clothing',
      quantity: 3,
      note: 'Cotton',
    });
    expect(api.addPackingItem).not.toHaveBeenCalled();
    expect(field(tree, t('trips.packing.form.name'))).toBeUndefined();
  });

  it('deletes an item at once, without asking', async () => {
    api.removePackingItem.mockResolvedValue({progress: sample().progress});
    const tree = await mount();

    press(button(tree, `${t('trips.packing.remove')}: T-shirt`));
    await flush();

    expect(modals(tree).every(m => !m.props.visible)).toBe(true);
    expect(api.removePackingItem).toHaveBeenCalledWith('t1', 'i1');
    expect(api.packing.mock.calls.length).toBeGreaterThan(1);
  });

  it('tells the person when an item cannot be deleted', async () => {
    api.removePackingItem.mockRejectedValue({response: {status: 500, data: {message: 'Nope'}}});
    const tree = await mount();

    press(button(tree, `${t('trips.packing.remove')}: T-shirt`));
    await flush();

    expect(alerts.at(-1)).toMatchObject({type: 'error', title: t('trips.packing.errors.deleteFailed')});
  });
});

describe('PackingList: own categories', () => {
  it('adds a category and clears the field', async () => {
    api.addPackingCategory.mockResolvedValue(list([shirt], {customCategories: [{id: 'c9', name: 'Hiking'}]}));
    const tree = await mount();

    type(tree, t('trips.packing.categoryManager.title'), '  Hiking ');
    press(button(tree, t('trips.packing.categoryManager.add')));
    await flush();

    expect(api.addPackingCategory).toHaveBeenCalledWith('t1', 'Hiking');
    expect(tree.root.findAll(n => n.props.testID === 'packing-group-c9').length).toBeGreaterThan(0);
    expect(field(tree, t('trips.packing.categoryManager.title')).props.value).toBe('');
  });

  it('asks for a name (1 to 40 characters) before sending', async () => {
    const tree = await mount();

    press(button(tree, t('trips.packing.categoryManager.add')));
    expect(allText(tree)).toContain(t('trips.packing.errors.categoryNameInvalid', {max: 40}));

    type(tree, t('trips.packing.categoryManager.title'), 'x'.repeat(41));
    press(button(tree, t('trips.packing.categoryManager.add')));
    expect(api.addPackingCategory).not.toHaveBeenCalled();
  });

  it('tells the person when a category with this name exists', async () => {
    api.addPackingCategory.mockRejectedValue({response: {status: 409, data: {code: 'CATEGORY_EXISTS', message: 'x'}}});
    const tree = await mount();

    type(tree, t('trips.packing.categoryManager.title'), 'Beach gear');
    press(button(tree, t('trips.packing.categoryManager.add')));
    await flush();

    expect(alerts.at(-1)).toMatchObject({type: 'error', message: t('trips.packing.errors.categoryExists')});
  });

  it('stops at 10 own categories', async () => {
    const many = Array.from({length: 10}, (_, index) => ({id: `c${index}`, name: `Group ${index}`}));
    showing(list([shirt], {customCategories: many}));
    const tree = await mount();

    expect(field(tree, t('trips.packing.categoryManager.title')).props.editable).toBe(false);
    expect(button(tree, t('trips.packing.categoryManager.add')).props.disabled).toBe(true);
    expect(allText(tree)).toContain(t('trips.packing.categoryManager.full', {max: 10}));
  });

  it('renames a category', async () => {
    api.renamePackingCategory.mockResolvedValue(list([float], {customCategories: [{id: 'c1', name: 'Sea gear'}, BABY]}));
    const tree = await mount();

    press(button(tree, `${t('trips.packing.categoryManager.rename')}: Beach gear`));
    expect(field(tree, t('trips.packing.categoryManager.renameLabel')).props.value).toBe('Beach gear');
    type(tree, t('trips.packing.categoryManager.renameLabel'), 'Sea gear');
    press(button(tree, t('trips.packing.categoryManager.save')));
    await flush();

    expect(api.renamePackingCategory).toHaveBeenCalledWith('t1', 'c1', 'Sea gear');
    expect(allText(tree)).toContain('Sea gear');
    expect(field(tree, t('trips.packing.categoryManager.renameLabel'))).toBeUndefined();
  });

  it('does not rename to an empty name, and can stop renaming', async () => {
    const tree = await mount();

    press(button(tree, `${t('trips.packing.categoryManager.rename')}: Beach gear`));
    type(tree, t('trips.packing.categoryManager.renameLabel'), '  ');
    expect(button(tree, t('trips.packing.categoryManager.save')).props.disabled).toBe(true);
    press(button(tree, t('trips.packing.categoryManager.save')));
    expect(api.renamePackingCategory).not.toHaveBeenCalled();

    press(button(tree, t('trips.packing.categoryManager.cancel')));
    expect(field(tree, t('trips.packing.categoryManager.renameLabel'))).toBeUndefined();
    expect(allText(tree)).toContain('Beach gear');
  });

  it('keeps the rename open and tells why when it fails', async () => {
    api.renamePackingCategory.mockRejectedValue({response: {status: 409, data: {code: 'CATEGORY_EXISTS', message: 'x'}}});
    const tree = await mount();

    press(button(tree, `${t('trips.packing.categoryManager.rename')}: Beach gear`));
    type(tree, t('trips.packing.categoryManager.renameLabel'), 'Baby');
    press(button(tree, t('trips.packing.categoryManager.save')));
    await flush();

    expect(alerts.at(-1)).toMatchObject({message: t('trips.packing.errors.categoryExists')});
    expect(field(tree, t('trips.packing.categoryManager.renameLabel'))).toBeDefined();
  });

  it('deletes a category after confirming: the items move to "other"', async () => {
    api.removePackingCategory.mockResolvedValue(list([shirt, {...float, category: 'other'}], {customCategories: [BABY]}));
    const tree = await mount();

    press(button(tree, `${t('trips.packing.categoryManager.delete')}: Beach gear`));
    const dialog = modals(tree).find(m => m.props.title === t('trips.packing.categoryManager.deleteTitle'))!;
    expect(dialog.props.visible).toBe(true);

    // cancel: nothing happens
    act(() => dialog.props.onCancel());
    expect(modals(tree).find(m => m.props.title === t('trips.packing.categoryManager.deleteTitle'))!.props.visible).toBe(false);
    expect(api.removePackingCategory).not.toHaveBeenCalled();

    press(button(tree, `${t('trips.packing.categoryManager.delete')}: Beach gear`));
    act(() => modals(tree).find(m => m.props.title === t('trips.packing.categoryManager.deleteTitle'))!.props.onConfirm());
    await flush();

    expect(api.removePackingCategory).toHaveBeenCalledWith('t1', 'c1');
    expect(tree.root.findAll(n => n.props.testID === 'packing-group-c1')).toHaveLength(0);
    expect(tree.root.findAll(n => n.props.testID === 'packing-group-other').length).toBeGreaterThan(0);
  });

  it('tells the person when a category cannot be deleted', async () => {
    api.removePackingCategory.mockRejectedValue({response: {status: 500, data: {message: 'Nope'}}});
    const tree = await mount();

    press(button(tree, `${t('trips.packing.categoryManager.delete')}: Beach gear`));
    act(() => modals(tree).find(m => m.props.title === t('trips.packing.categoryManager.deleteTitle'))!.props.onConfirm());
    await flush();

    expect(alerts.at(-1)).toMatchObject({type: 'error', title: t('trips.packing.errors.deleteFailed')});
  });
});

describe('PackingList: delete the list', () => {
  const dialog = (tree: Tree) => modals(tree).find(m => m.props.title === t('trips.packing.deleteListTitle'))!;

  it('asks first, then deletes the whole list and goes back to the empty state', async () => {
    api.deletePacking.mockResolvedValue({message: 'ok'});
    const tree = await mount();

    press(button(tree, t('trips.packing.deleteList')));
    expect(dialog(tree).props.visible).toBe(true);
    act(() => dialog(tree).props.onCancel());
    expect(api.deletePacking).not.toHaveBeenCalled();

    press(button(tree, t('trips.packing.deleteList')));
    act(() => dialog(tree).props.onConfirm());
    await flush();

    expect(api.deletePacking).toHaveBeenCalledWith('t1');
    expect(alerts.at(-1)).toMatchObject({type: 'success', title: t('trips.packing.listDeleted')});
    expect(allText(tree)).toContain(t('trips.packing.empty'));
    expect(tree.root.findAll(n => n.props.testID === 'packing-progress')).toHaveLength(0);
  });

  it('keeps the list and tells the person when it cannot be deleted', async () => {
    api.deletePacking.mockRejectedValue({response: {status: 500, data: {message: 'Nope'}}});
    const tree = await mount();

    press(button(tree, t('trips.packing.deleteList')));
    act(() => dialog(tree).props.onConfirm());
    await flush();

    expect(alerts.at(-1)).toMatchObject({type: 'error', title: t('trips.packing.errors.deleteFailed')});
    expect(tree.root.findAll(n => n.props.testID === 'packing-progress').length).toBeGreaterThan(0);
  });
});

describe('PackingList: AI suggestions', () => {
  const generated = (extra: Partial<Packing> = {}) =>
    list([item('a1', 'Raincoat', 'clothing', {source: 'ai'}), item('a2', 'Cold pills', 'medical', {source: 'ai'})], extra);
  const result = (packing: Packing, summary = {added: 2, removed: 0, kept: 0}) => ({packing, summary});
  const generate = (tree: Tree, regenerate = false) =>
    press(button(tree, t(regenerate ? 'trips.packing.ai.regenerate' : 'trips.packing.ai.generate')));
  const askDialog = (tree: Tree) => modals(tree).find(m => m.props.title === t('trips.packing.ai.regenerateTitle'))!;
  const tripType = (tree: Tree) => dropdowns(tree).find(d => d.props.placeholder === t('trips.packing.ai.tripType'))!;

  it('suggests a list when there is none yet, and says how many items it added', async () => {
    showing(null);
    api.generatePacking.mockResolvedValue(
      result(generated({aiNotes: ['Rainy season: bring a raincoat'], aiGeneratedAt: '2026-03-01T00:00:00.000Z'})),
    );
    const tree = await mount();

    generate(tree);
    await flush();

    expect(api.generatePacking).toHaveBeenCalledWith('t1', {});
    expect(alerts.at(-1)).toMatchObject({type: 'success', title: t('trips.packing.ai.done', {added: 2, removed: 0})});
    const text = allText(tree);
    expect(text).toContain('Raincoat');
    expect(text).not.toContain(t('trips.packing.empty'));
    // what the AI said, and the button now regenerates
    expect(text).toContain('Rainy season: bring a raincoat');
    expect(button(tree, t('trips.packing.ai.regenerate'))).toBeDefined();
  });

  it('sends the trip type and what the person wrote', async () => {
    showing(null);
    api.generatePacking.mockResolvedValue(result(generated()));
    const tree = await mount();

    act(() => tripType(tree).props.onPick(t('trips.packing.ai.types.family')));
    type(tree, t('trips.packing.ai.notes'), '  with a baby ');
    generate(tree);
    await flush();

    expect(api.generatePacking).toHaveBeenCalledWith('t1', {tripType: 'family', notes: 'with a baby'});
  });

  it('opens and closes the trip type list', async () => {
    showing(null);
    const tree = await mount();

    expect(tripType(tree).props.open).toBe(false);
    act(() => tripType(tree).props.onToggle());
    expect(tripType(tree).props.open).toBe(true);
    act(() => tripType(tree).props.onToggle());
    expect(tripType(tree).props.open).toBe(false);
  });

  it('can go back to "any type"', async () => {
    showing(null);
    api.generatePacking.mockResolvedValue(result(generated()));
    const tree = await mount();

    act(() => tripType(tree).props.onPick(t('trips.packing.ai.types.luxury')));
    act(() => tripType(tree).props.onPick(t('trips.packing.ai.anyType')));
    generate(tree);
    await flush();

    expect(api.generatePacking).toHaveBeenCalledWith('t1', {});
  });

  it('does not ask the AI when what the person wrote is too long', async () => {
    showing(null);
    const tree = await mount();

    type(tree, t('trips.packing.ai.notes'), 'x'.repeat(301));
    generate(tree);

    expect(allText(tree)).toContain(t('trips.packing.errors.hintLong', {max: 300}));
    expect(api.generatePacking).not.toHaveBeenCalled();
  });

  it('asks before replacing suggestions that are not packed yet', async () => {
    api.generatePacking.mockResolvedValue(result(generated(), {added: 2, removed: 1, kept: 1}));
    const tree = await mount();

    generate(tree);
    expect(askDialog(tree).props.visible).toBe(true);
    act(() => askDialog(tree).props.onCancel());
    expect(api.generatePacking).not.toHaveBeenCalled();

    generate(tree);
    act(() => askDialog(tree).props.onConfirm());
    await flush();

    expect(api.generatePacking).toHaveBeenCalledWith('t1', {});
    expect(alerts.at(-1)).toMatchObject({type: 'success', title: t('trips.packing.ai.done', {added: 2, removed: 1})});
  });

  it('does not ask when no suggestion would be replaced (manual and packed items stay anyway)', async () => {
    showing(list([passport, {...shirt, packed: true}, float], {aiGeneratedAt: '2026-03-01T00:00:00.000Z', customCategories: [BEACH]}));
    api.generatePacking.mockResolvedValue(result(generated()));
    const tree = await mount();

    generate(tree, true);
    await flush();

    expect(askDialog(tree).props.visible).toBe(false);
    expect(api.generatePacking).toHaveBeenCalledTimes(1);
  });

  it('disables the button while the AI is working', async () => {
    showing(null);
    api.generatePacking.mockReturnValue(new Promise(() => undefined));
    const tree = await mount();

    generate(tree);
    await flush();

    expect(button(tree, t('trips.packing.ai.loading')).props.disabled).toBe(true);
  });

  it.each([
    ['an answer that cannot be used (502)', {response: {status: 502, data: {code: 'AI_INVALID_RESPONSE'}}}, 'trips.packing.ai.invalid'],
    ['a 502 without a code', {response: {status: 502, data: {}}}, 'trips.packing.ai.invalid'],
    ['the AI being down', {response: {status: 503, data: {code: 'AI_UNAVAILABLE'}}}, 'trips.packing.ai.unavailable'],
    ['another error', {response: {status: 500, data: {}}}, 'trips.packing.ai.failed'],
  ])('tells the person when the AI fails: %s', async (_name, error, key) => {
    showing(null);
    api.generatePacking.mockRejectedValue(error);
    const tree = await mount();

    generate(tree);
    await flush();

    expect(alerts.at(-1)).toMatchObject({type: 'error', title: t(key)});
    expect(allText(tree)).toContain(t('trips.packing.empty'));
  });
});
