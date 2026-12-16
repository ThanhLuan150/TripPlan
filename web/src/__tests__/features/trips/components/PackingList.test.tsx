import {fireEvent, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {tripsApi} from '@/features/trips/api/tripsApi';
import PackingList from '@/features/trips/components/PackingList';
import {progressOf} from '@/features/trips/packingProgress';
import type {PackingItem, PackingList as Packing} from '@/features/trips/types';
import {httpError, networkError, pending, renderWithProviders, t} from '../../../utils/render';

vi.mock('@/features/trips/api/tripsApi');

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

const BEACH = {id: 'c1', name: 'Đồ đi biển'};
const BABY = {id: 'c2', name: 'Đồ cho bé'};

const list = (items: PackingItem[], extra: Partial<Packing> = {}): Packing => {
  const customCategories = extra.customCategories ?? [];
  return {
    id: 'p1',
    tripId: 't1',
    customCategories,
    aiNotes: [],
    aiGeneratedAt: null,
    items,
    progress: progressOf(items, customCategories.map(category => category.id)),
    ...extra,
  };
};

const shirt = item('i1', 'Áo thun', 'clothing', {quantity: 3, note: 'Cotton', source: 'ai'});
const passport = item('i2', 'Hộ chiếu', 'documents', {packed: true, packedAt: '2026-03-01T08:00:00.000Z'});
const sunscreen = item('i3', 'Kem chống nắng', 'toiletries', {source: 'ai'});
const float = item('i4', 'Phao bơi', 'c1');
const sample = () => list([shirt, passport, sunscreen, float], {customCategories: [BEACH, BABY]});

const api = vi.mocked(tripsApi);
const render = () => renderWithProviders(<PackingList tripId="t1" />);
const showing = (value: Packing | null) => api.packing.mockResolvedValue(value as never);
const percent = () => screen.getByTestId('packing-percent');
const group = (key: string) => within(screen.getByTestId(`packing-group-${key}`));

beforeEach(() => {
  vi.resetAllMocks();
  showing(sample());
});

describe('PackingList: loading and empty states', () => {
  it('shows a placeholder while loading, without the list or the empty state', () => {
    api.packing.mockReturnValue(pending());
    const {container} = render();

    expect(screen.getByRole('heading', {name: t('trips.packing.title')})).toBeInTheDocument();
    expect(container.querySelector('.animate-pulse')).not.toBeNull();
    expect(screen.queryByTestId('packing-empty')).toBeNull();
    expect(screen.queryByTestId('packing-progress')).toBeNull();
  });

  it('offers to try again when the list cannot be loaded', async () => {
    const user = userEvent.setup();
    api.packing.mockRejectedValueOnce(httpError(500));
    showing(null);
    render();

    expect(await screen.findByText(t('trips.packing.loadFailed'))).toBeInTheDocument();
    await user.click(screen.getByRole('button', {name: t('trips.packing.retry')}));

    expect(await screen.findByTestId('packing-empty')).toBeInTheDocument();
    expect(api.packing).toHaveBeenCalledTimes(2);
  });

  it('shows the empty state with the AI panel and no "add item" button when there is no list yet', async () => {
    showing(null);
    render();

    expect(await screen.findByTestId('packing-empty')).toHaveTextContent(t('trips.packing.empty'));
    expect(screen.getByRole('group', {name: t('trips.packing.ai.title')})).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: t('trips.packing.add')})).toBeNull();
    expect(screen.queryByTestId('packing-progress')).toBeNull();
  });

  it('creates an empty list', async () => {
    const user = userEvent.setup();
    showing(null);
    api.createPacking.mockResolvedValue(list([]));
    render();

    await user.click(await screen.findByRole('button', {name: t('trips.packing.create')}));

    expect(api.createPacking).toHaveBeenCalledWith('t1');
    expect(await screen.findByText(t('trips.packing.created'))).toBeInTheDocument();
    expect(screen.getByText(t('trips.packing.progress.none'))).toBeInTheDocument();
    expect(screen.getByText(t('trips.packing.noItems'))).toBeInTheDocument();
    expect(screen.queryByTestId('packing-empty')).toBeNull();
    expect(screen.getByRole('button', {name: t('trips.packing.add')})).toBeInTheDocument();
  });

  it.each([
    ['a server error', () => httpError(500), 'trips.packing.errors.saveFailed'],
    ['the connection', () => networkError(), 'common.networkError'],
  ])('tells why the list could not be created: %s', async (_name, error, key) => {
    const user = userEvent.setup();
    showing(null);
    api.createPacking.mockRejectedValue(error());
    render();

    await user.click(await screen.findByRole('button', {name: t('trips.packing.create')}));

    expect(await screen.findByText(t(key))).toBeInTheDocument();
    expect(screen.getByTestId('packing-empty')).toBeInTheDocument();
  });
});

describe('PackingList: the checklist', () => {
  it('groups the items by category: the standard ones that have items, then every own category', async () => {
    render();

    await screen.findByTestId('packing-group-clothing');
    const keys = screen
      .getAllByTestId(/^packing-group-(?!count)/)
      .map(element => element.dataset.testid);
    expect(keys).toEqual(['packing-group-clothing', 'packing-group-toiletries', 'packing-group-documents', 'packing-group-c1', 'packing-group-c2']);

    expect(group('clothing').getByRole('heading', {name: t('trips.packing.categories.clothing')})).toBeInTheDocument();
    expect(group('c1').getByRole('heading', {name: BEACH.name})).toBeInTheDocument();
    // an own category with nothing in it is still shown
    expect(group('c2').getByText(t('trips.packing.emptyCategory'))).toBeInTheDocument();
    expect(screen.queryByTestId('packing-group-medical')).toBeNull();
    expect(screen.queryByTestId('packing-group-other')).toBeNull();
  });

  it('shows each item with its quantity, note and AI badge, and how many of each group are packed', async () => {
    render();

    const row = within(await screen.findByTestId('packing-item-i1'));
    expect(row.getByText('Áo thun')).toBeInTheDocument();
    expect(row.getByText('×3')).toBeInTheDocument();
    expect(row.getByText('Cotton')).toBeInTheDocument();
    expect(row.getByText(t('trips.packing.aiBadge'))).toBeInTheDocument();
    // a single piece shows no quantity, a manual item no AI badge
    const manual = within(screen.getByTestId('packing-item-i4'));
    expect(manual.queryByText(/×/)).toBeNull();
    expect(manual.queryByText(t('trips.packing.aiBadge'))).toBeNull();

    expect(screen.getByTestId('packing-group-count-clothing')).toHaveTextContent('0/1');
    expect(screen.getByTestId('packing-group-count-documents')).toHaveTextContent('1/1');
    expect(screen.getByTestId('packing-group-count-c2')).toHaveTextContent('0/0');
  });

  it('shows how far the preparation is', async () => {
    render();

    expect(await screen.findByText(t('trips.packing.progress.count', {packed: 1, total: 4}))).toBeInTheDocument();
    expect(percent()).toHaveTextContent('25%');
    expect(screen.getByRole('progressbar', {name: t('trips.packing.progress.label')})).toHaveAttribute('aria-valuenow', '25');
    expect(screen.getByRole('checkbox', {name: 'Hộ chiếu'})).toBeChecked();
    expect(screen.getByRole('checkbox', {name: 'Áo thun'})).not.toBeChecked();
  });

  it('marks an item as packed at once and keeps the answer of the server', async () => {
    const user = userEvent.setup();
    // the server answers with the recount of the whole list
    const after = [{...shirt, packed: true}, passport, sunscreen, float];
    api.setPackingItemPacked.mockResolvedValue({item: after[0], progress: progressOf(after, ['c1', 'c2'])});
    render();

    await user.click(await screen.findByRole('checkbox', {name: 'Áo thun'}));

    expect(api.setPackingItemPacked).toHaveBeenCalledWith('t1', 'i1', true);
    await waitFor(() => expect(percent()).toHaveTextContent('50%'));
    expect(screen.getByRole('checkbox', {name: 'Áo thun'})).toBeChecked();
    expect(screen.getByTestId('packing-group-count-clothing')).toHaveTextContent('1/1');
    expect(screen.getByText(t('trips.packing.progress.count', {packed: 2, total: 4}))).toBeInTheDocument();
  });

  it('unmarks a packed item', async () => {
    const user = userEvent.setup();
    const after = [shirt, {...passport, packed: false}, sunscreen, float];
    api.setPackingItemPacked.mockResolvedValue({item: after[1], progress: progressOf(after, ['c1', 'c2'])});
    render();

    await user.click(await screen.findByRole('checkbox', {name: 'Hộ chiếu'}));

    expect(api.setPackingItemPacked).toHaveBeenCalledWith('t1', 'i2', false);
    await waitFor(() => expect(percent()).toHaveTextContent('0%'));
    expect(screen.getByRole('checkbox', {name: 'Hộ chiếu'})).not.toBeChecked();
  });

  it('shows the finished state when everything is packed', async () => {
    const user = userEvent.setup();
    const last = list([{...shirt, packed: true}, {...passport}]);
    showing(last);
    api.setPackingItemPacked.mockResolvedValue({item: last.items[0], progress: last.progress} as never);
    render();

    expect(await screen.findByText(t('trips.packing.progress.complete'))).toBeInTheDocument();
    expect(percent()).toHaveTextContent('100%');

    // one less ticked: not finished any more
    api.setPackingItemPacked.mockResolvedValue({item: {...shirt, packed: false}, progress: progressOf([shirt, passport], [])} as never);
    await user.click(screen.getByRole('checkbox', {name: 'Áo thun'}));
    await waitFor(() => expect(screen.queryByText(t('trips.packing.progress.complete'))).toBeNull());
    expect(percent()).toHaveTextContent('50%');
  });

  it('puts the checkbox back and tells the person when the server refuses', async () => {
    const user = userEvent.setup();
    api.setPackingItemPacked.mockRejectedValue(httpError(500));
    render();

    await user.click(await screen.findByRole('checkbox', {name: 'Áo thun'}));

    expect(await screen.findByText(t('trips.packing.errors.toggleFailed'))).toBeInTheDocument();
    expect(screen.getByRole('checkbox', {name: 'Áo thun'})).not.toBeChecked();
    expect(percent()).toHaveTextContent('25%');
  });

  it('can show only what is still to pack', async () => {
    const user = userEvent.setup();
    render();

    await user.click(await screen.findByRole('checkbox', {name: t('trips.packing.onlyOpen')}));

    expect(screen.queryByRole('checkbox', {name: 'Hộ chiếu'})).toBeNull();
    expect(screen.queryByTestId('packing-group-documents')).toBeNull();
    // empty groups are hidden too
    expect(screen.queryByTestId('packing-group-c2')).toBeNull();
    expect(screen.getByRole('checkbox', {name: 'Áo thun'})).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', {name: t('trips.packing.onlyOpen')}));
    expect(screen.getByRole('checkbox', {name: 'Hộ chiếu'})).toBeInTheDocument();
    expect(screen.getByTestId('packing-group-c2')).toBeInTheDocument();
  });

  it('says so when the filter has nothing left to show', async () => {
    const user = userEvent.setup();
    showing(list([{...passport}]));
    render();

    await user.click(await screen.findByRole('checkbox', {name: t('trips.packing.onlyOpen')}));

    expect(screen.getByText(t('trips.packing.allPacked'))).toBeInTheDocument();
  });

  it('has no filter while the list is empty', async () => {
    showing(list([]));
    render();

    expect(await screen.findByText(t('trips.packing.noItems'))).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', {name: t('trips.packing.onlyOpen')})).toBeNull();
  });
});

describe('PackingList: add, edit and delete an item', () => {
  it('adds an item: checks the form, then sends it trimmed and closes the form', async () => {
    const user = userEvent.setup();
    api.addPackingItem.mockResolvedValue({item: item('i9', 'Mũ rộng vành', 'clothing'), progress: sample().progress});
    render();

    await user.click(await screen.findByRole('button', {name: t('trips.packing.add')}));
    const form = within(screen.getByRole('form', {name: t('trips.packing.form.addTitle')}));

    // nothing typed: a message, nothing sent
    await user.click(form.getByRole('button', {name: t('trips.packing.form.save')}));
    expect(form.getByText(t('trips.packing.errors.nameRequired'))).toBeInTheDocument();
    expect(api.addPackingItem).not.toHaveBeenCalled();

    await user.type(form.getByLabelText(t('trips.packing.form.name')), '  Mũ   rộng  vành ');
    await user.clear(form.getByLabelText(t('trips.packing.form.quantity')));
    await user.type(form.getByLabelText(t('trips.packing.form.quantity')), '2');
    await user.type(form.getByLabelText(t('trips.packing.form.note')), 'đi biển');
    await user.click(form.getByRole('button', {name: t('trips.packing.form.category')}));
    await user.click(within(screen.getByRole('listbox', {name: t('trips.packing.form.category')})).getByRole('button', {name: t('trips.packing.categories.clothing')}));
    await user.click(form.getByRole('button', {name: t('trips.packing.form.save')}));

    expect(api.addPackingItem).toHaveBeenCalledWith('t1', {name: 'Mũ rộng vành', category: 'clothing', quantity: 2, note: 'đi biển'});
    await waitFor(() => expect(screen.queryByRole('form', {name: t('trips.packing.form.addTitle')})).toBeNull());
    // the list is read again
    await waitFor(() => expect(api.packing).toHaveBeenCalledTimes(2));
  });

  it('offers the own categories in the form', async () => {
    const user = userEvent.setup();
    api.addPackingItem.mockResolvedValue({item: item('i9', 'Kính bơi', 'c1'), progress: sample().progress});
    render();

    await user.click(await screen.findByRole('button', {name: t('trips.packing.add')}));
    await user.type(screen.getByLabelText(t('trips.packing.form.name')), 'Kính bơi');
    await user.click(screen.getByRole('button', {name: t('trips.packing.form.category')}));
    await user.click(within(screen.getByRole('listbox')).getByRole('button', {name: BEACH.name}));
    await user.click(screen.getByRole('button', {name: t('trips.packing.form.save')}));

    expect(api.addPackingItem).toHaveBeenCalledWith('t1', expect.objectContaining({name: 'Kính bơi', category: 'c1'}));
  });

  it('rejects a quantity outside 1 to 99 and a note that is too long, without sending', async () => {
    const user = userEvent.setup();
    render();

    await user.click(await screen.findByRole('button', {name: t('trips.packing.add')}));
    await user.type(screen.getByLabelText(t('trips.packing.form.name')), 'Pin');
    await user.clear(screen.getByLabelText(t('trips.packing.form.quantity')));
    await user.type(screen.getByLabelText(t('trips.packing.form.quantity')), '100');
    fireEvent.change(screen.getByLabelText(t('trips.packing.form.note')), {target: {value: 'x'.repeat(201)}});
    await user.click(screen.getByRole('button', {name: t('trips.packing.form.save')}));

    expect(screen.getByText(t('trips.packing.errors.quantityInvalid', {max: 99}))).toBeInTheDocument();
    expect(screen.getByText(t('trips.packing.errors.noteLong', {max: 200}))).toBeInTheDocument();
    expect(api.addPackingItem).not.toHaveBeenCalled();
  });

  it('closes the form when cancelled', async () => {
    const user = userEvent.setup();
    render();

    await user.click(await screen.findByRole('button', {name: t('trips.packing.add')}));
    await user.click(screen.getByRole('button', {name: t('trips.packing.form.cancel')}));

    expect(screen.queryByRole('form', {name: t('trips.packing.form.addTitle')})).toBeNull();
  });

  it.each([
    ['a repeated item', () => httpError(409, {code: 'ITEM_EXISTS'}), 'trips.packing.errors.duplicate'],
    ['a full list', () => httpError(400, {code: 'LIMIT'}), 'trips.packing.errors.limit'],
    ['another error', () => httpError(500), 'trips.packing.errors.saveFailed'],
    ['the connection', () => networkError(), 'common.networkError'],
  ])('keeps the form open and tells why the item was not added: %s', async (_name, error, key) => {
    const user = userEvent.setup();
    api.addPackingItem.mockRejectedValue(error());
    render();

    await user.click(await screen.findByRole('button', {name: t('trips.packing.add')}));
    await user.type(screen.getByLabelText(t('trips.packing.form.name')), 'Áo thun');
    await user.click(screen.getByRole('button', {name: t('trips.packing.form.save')}));

    expect(await screen.findByText(t(key))).toBeInTheDocument();
    expect(screen.getByRole('form', {name: t('trips.packing.form.addTitle')})).toBeInTheDocument();
    expect(screen.getByLabelText(t('trips.packing.form.name'))).toHaveValue('Áo thun');
  });

  it('edits an item: the form starts with its values', async () => {
    const user = userEvent.setup();
    api.updatePackingItem.mockResolvedValue({item: shirt, progress: sample().progress});
    render();

    await user.click(await screen.findByRole('button', {name: `${t('trips.packing.edit')}: Áo thun`}));
    const form = within(screen.getByRole('form', {name: t('trips.packing.form.editTitle')}));
    expect(form.getByLabelText(t('trips.packing.form.name'))).toHaveValue('Áo thun');
    expect(form.getByLabelText(t('trips.packing.form.quantity'))).toHaveValue(3);
    expect(form.getByLabelText(t('trips.packing.form.note'))).toHaveValue('Cotton');

    await user.clear(form.getByLabelText(t('trips.packing.form.name')));
    await user.type(form.getByLabelText(t('trips.packing.form.name')), 'Áo dài tay');
    await user.click(form.getByRole('button', {name: t('trips.packing.form.save')}));

    expect(api.updatePackingItem).toHaveBeenCalledWith('t1', 'i1', {name: 'Áo dài tay', category: 'clothing', quantity: 3, note: 'Cotton'});
    expect(api.addPackingItem).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole('form', {name: t('trips.packing.form.editTitle')})).toBeNull());
  });

  it('deletes an item at once, without asking', async () => {
    const user = userEvent.setup();
    api.removePackingItem.mockResolvedValue({progress: sample().progress} as never);
    render();

    await user.click(await screen.findByRole('button', {name: `${t('trips.packing.remove')}: Áo thun`}));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.removePackingItem).toHaveBeenCalledWith('t1', 'i1');
    await waitFor(() => expect(api.packing).toHaveBeenCalledTimes(2));
  });

  it('tells the person when an item cannot be deleted', async () => {
    const user = userEvent.setup();
    api.removePackingItem.mockRejectedValue(httpError(500));
    render();

    await user.click(await screen.findByRole('button', {name: `${t('trips.packing.remove')}: Áo thun`}));

    expect(await screen.findByText(t('trips.packing.errors.deleteFailed'))).toBeInTheDocument();
  });
});

describe('PackingList: own categories', () => {
  it('adds a category and clears the field', async () => {
    const user = userEvent.setup();
    const next = list([shirt], {customCategories: [{id: 'c9', name: 'Đồ leo núi'}]});
    api.addPackingCategory.mockResolvedValue(next);
    render();

    const field = await screen.findByLabelText(t('trips.packing.categoryManager.title'));
    await user.type(field, '  Đồ leo núi ');
    await user.click(screen.getByRole('button', {name: t('trips.packing.categoryManager.add')}));

    expect(api.addPackingCategory).toHaveBeenCalledWith('t1', 'Đồ leo núi');
    expect(await screen.findByTestId('packing-group-c9')).toBeInTheDocument();
    expect(field).toHaveValue('');
  });

  it('asks for a name (1 to 40 characters) before sending', async () => {
    const user = userEvent.setup();
    render();

    const field = await screen.findByLabelText(t('trips.packing.categoryManager.title'));
    await user.click(screen.getByRole('button', {name: t('trips.packing.categoryManager.add')}));
    expect(screen.getByText(t('trips.packing.errors.categoryNameInvalid', {max: 40}))).toBeInTheDocument();

    fireEvent.change(field, {target: {value: 'x'.repeat(41)}});
    await user.click(screen.getByRole('button', {name: t('trips.packing.categoryManager.add')}));
    expect(screen.getByText(t('trips.packing.errors.categoryNameInvalid', {max: 40}))).toBeInTheDocument();
    expect(api.addPackingCategory).not.toHaveBeenCalled();
  });

  it('tells the person when a category with this name exists', async () => {
    const user = userEvent.setup();
    api.addPackingCategory.mockRejectedValue(httpError(409, {code: 'CATEGORY_EXISTS'}));
    render();

    await user.type(await screen.findByLabelText(t('trips.packing.categoryManager.title')), 'Đồ đi biển');
    await user.click(screen.getByRole('button', {name: t('trips.packing.categoryManager.add')}));

    expect(await screen.findByText(t('trips.packing.errors.categoryExists'))).toBeInTheDocument();
  });

  it('stops at 10 own categories', async () => {
    const many = Array.from({length: 10}, (_, index) => ({id: `c${index}`, name: `Nhóm ${index}`}));
    showing(list([shirt], {customCategories: many}));
    render();

    expect(await screen.findByLabelText(t('trips.packing.categoryManager.title'))).toBeDisabled();
    expect(screen.getByRole('button', {name: t('trips.packing.categoryManager.add')})).toBeDisabled();
    expect(screen.getByText(t('trips.packing.categoryManager.full', {max: 10}))).toBeInTheDocument();
  });

  it('renames a category', async () => {
    const user = userEvent.setup();
    api.renamePackingCategory.mockResolvedValue(list([float], {customCategories: [{id: 'c1', name: 'Đồ biển'}, BABY]}));
    render();

    await user.click(await screen.findByRole('button', {name: `${t('trips.packing.categoryManager.rename')}: ${BEACH.name}`}));
    const field = screen.getByLabelText(t('trips.packing.categoryManager.renameLabel'));
    expect(field).toHaveValue(BEACH.name);
    await user.clear(field);
    await user.type(field, 'Đồ biển');
    await user.click(screen.getByRole('button', {name: t('trips.packing.categoryManager.save')}));

    expect(api.renamePackingCategory).toHaveBeenCalledWith('t1', 'c1', 'Đồ biển');
    expect(await screen.findByRole('heading', {name: 'Đồ biển'})).toBeInTheDocument();
    expect(screen.queryByLabelText(t('trips.packing.categoryManager.renameLabel'))).toBeNull();
  });

  it('does not rename to an empty name, and can stop renaming', async () => {
    const user = userEvent.setup();
    render();

    await user.click(await screen.findByRole('button', {name: `${t('trips.packing.categoryManager.rename')}: ${BEACH.name}`}));
    await user.clear(screen.getByLabelText(t('trips.packing.categoryManager.renameLabel')));
    expect(screen.getByRole('button', {name: t('trips.packing.categoryManager.save')})).toBeDisabled();
    fireEvent.submit(screen.getByLabelText(t('trips.packing.categoryManager.renameLabel')).closest('form')!);
    expect(api.renamePackingCategory).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', {name: t('trips.packing.categoryManager.cancel')}));
    expect(screen.getByRole('heading', {name: BEACH.name})).toBeInTheDocument();
  });

  it('keeps the rename open and tells why when it fails', async () => {
    const user = userEvent.setup();
    api.renamePackingCategory.mockRejectedValue(httpError(409, {code: 'CATEGORY_EXISTS'}));
    render();

    await user.click(await screen.findByRole('button', {name: `${t('trips.packing.categoryManager.rename')}: ${BEACH.name}`}));
    await user.type(screen.getByLabelText(t('trips.packing.categoryManager.renameLabel')), '!');
    await user.click(screen.getByRole('button', {name: t('trips.packing.categoryManager.save')}));

    expect(await screen.findByText(t('trips.packing.errors.categoryExists'))).toBeInTheDocument();
    expect(screen.getByLabelText(t('trips.packing.categoryManager.renameLabel'))).toBeInTheDocument();
  });

  it('deletes a category after confirming: the items move to "other"', async () => {
    const user = userEvent.setup();
    api.removePackingCategory.mockResolvedValue(list([shirt, {...float, category: 'other'}], {customCategories: [BABY]}));
    render();

    await user.click(await screen.findByRole('button', {name: `${t('trips.packing.categoryManager.delete')}: ${BEACH.name}`}));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText(t('trips.packing.categoryManager.deleteText', {name: BEACH.name}))).toBeInTheDocument();

    // cancel: nothing happens
    await user.click(dialog.getByRole('button', {name: t('common.cancel')}));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.removePackingCategory).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', {name: `${t('trips.packing.categoryManager.delete')}: ${BEACH.name}`}));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('common.delete')}));

    expect(api.removePackingCategory).toHaveBeenCalledWith('t1', 'c1');
    await waitFor(() => expect(screen.queryByTestId('packing-group-c1')).toBeNull());
    expect(group('other').getByText('Phao bơi')).toBeInTheDocument();
  });

  it('tells the person when a category cannot be deleted', async () => {
    const user = userEvent.setup();
    api.removePackingCategory.mockRejectedValue(httpError(500));
    render();

    await user.click(await screen.findByRole('button', {name: `${t('trips.packing.categoryManager.delete')}: ${BEACH.name}`}));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('common.delete')}));

    expect(await screen.findByText(t('trips.packing.errors.deleteFailed'))).toBeInTheDocument();
  });
});

describe('PackingList: delete the list', () => {
  it('asks first, then deletes the whole list and goes back to the empty state', async () => {
    const user = userEvent.setup();
    api.deletePacking.mockResolvedValue({message: 'ok'});
    render();

    await user.click(await screen.findByRole('button', {name: t('trips.packing.deleteList')}));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText(t('trips.packing.deleteListText'))).toBeInTheDocument();

    await user.click(dialog.getByRole('button', {name: t('common.cancel')}));
    expect(api.deletePacking).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', {name: t('trips.packing.deleteList')}));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('common.delete')}));

    expect(api.deletePacking).toHaveBeenCalledWith('t1');
    expect(await screen.findByTestId('packing-empty')).toBeInTheDocument();
    expect(screen.getByText(t('trips.packing.listDeleted'))).toBeInTheDocument();
    expect(screen.queryByTestId('packing-progress')).toBeNull();
  });

  it('keeps the list and tells the person when it cannot be deleted', async () => {
    const user = userEvent.setup();
    api.deletePacking.mockRejectedValue(httpError(500));
    render();

    await user.click(await screen.findByRole('button', {name: t('trips.packing.deleteList')}));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('common.delete')}));

    expect(await screen.findByText(t('trips.packing.errors.deleteFailed'))).toBeInTheDocument();
    expect(screen.getByTestId('packing-progress')).toBeInTheDocument();
  });
});

describe('PackingList: AI suggestions', () => {
  const generated = (extra: Partial<Packing> = {}) =>
    list([item('a1', 'Áo mưa', 'clothing', {source: 'ai'}), item('a2', 'Thuốc cảm', 'medical', {source: 'ai'})], extra);
  const result = (packing: Packing, summary = {added: 2, removed: 0, kept: 0}) => ({packing, summary});
  const generate = (user: ReturnType<typeof userEvent.setup>, regenerate = false) =>
    user.click(screen.getByRole('button', {name: t(regenerate ? 'trips.packing.ai.regenerate' : 'trips.packing.ai.generate')}));

  it('suggests a list when there is none yet, and says how many items it added', async () => {
    const user = userEvent.setup();
    showing(null);
    api.generatePacking.mockResolvedValue(result(generated({aiNotes: ['Mùa mưa: mang áo mưa'], aiGeneratedAt: '2026-03-01T00:00:00.000Z'})));
    render();

    await screen.findByTestId('packing-empty');
    await generate(user);

    expect(api.generatePacking).toHaveBeenCalledWith('t1', {});
    expect(await screen.findByText(t('trips.packing.ai.done', {added: 2, removed: 0}))).toBeInTheDocument();
    expect(screen.getByRole('checkbox', {name: 'Áo mưa'})).toBeInTheDocument();
    expect(screen.queryByTestId('packing-empty')).toBeNull();
    // what the AI said, and the button now regenerates
    expect(within(screen.getByTestId('packing-ai-notes')).getByText('Mùa mưa: mang áo mưa')).toBeInTheDocument();
    expect(screen.getByRole('button', {name: t('trips.packing.ai.regenerate')})).toBeInTheDocument();
  });

  it('sends the trip type and what the person wrote', async () => {
    const user = userEvent.setup();
    showing(null);
    api.generatePacking.mockResolvedValue(result(generated()));
    render();

    await screen.findByTestId('packing-empty');
    await user.click(screen.getByRole('button', {name: t('trips.packing.ai.tripType')}));
    await user.click(within(screen.getByRole('listbox', {name: t('trips.packing.ai.tripType')})).getByRole('button', {name: t('trips.packing.ai.types.family')}));
    await user.type(screen.getByLabelText(t('trips.packing.ai.notes')), '  đi cùng em bé ');
    await generate(user);

    expect(api.generatePacking).toHaveBeenCalledWith('t1', {tripType: 'family', notes: 'đi cùng em bé'});
  });

  it('does not ask the AI when what the person wrote is too long', async () => {
    const user = userEvent.setup();
    showing(null);
    render();

    await screen.findByTestId('packing-empty');
    fireEvent.change(screen.getByLabelText(t('trips.packing.ai.notes')), {target: {value: 'x'.repeat(301)}});
    await generate(user);

    expect(screen.getByText(t('trips.packing.errors.hintLong', {max: 300}))).toBeInTheDocument();
    expect(api.generatePacking).not.toHaveBeenCalled();
  });

  it('asks before replacing suggestions that are not packed yet', async () => {
    const user = userEvent.setup();
    api.generatePacking.mockResolvedValue(result(generated(), {added: 2, removed: 1, kept: 1}));
    render();

    await screen.findByTestId('packing-group-clothing');
    await generate(user);
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText(t('trips.packing.ai.regenerateText'))).toBeInTheDocument();

    await user.click(dialog.getByRole('button', {name: t('common.cancel')}));
    expect(api.generatePacking).not.toHaveBeenCalled();

    await generate(user);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('trips.packing.ai.regenerate')}));

    expect(api.generatePacking).toHaveBeenCalledWith('t1', {});
    expect(await screen.findByText(t('trips.packing.ai.done', {added: 2, removed: 1}))).toBeInTheDocument();
  });

  it('does not ask when no suggestion would be replaced (manual and packed items stay anyway)', async () => {
    const user = userEvent.setup();
    showing(list([passport, {...shirt, packed: true}, float], {aiGeneratedAt: '2026-03-01T00:00:00.000Z', customCategories: [BEACH]}));
    api.generatePacking.mockResolvedValue(result(generated()));
    render();

    await screen.findByTestId('packing-group-documents');
    await generate(user, true);

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.generatePacking).toHaveBeenCalledTimes(1);
  });

  it('disables the button while the AI is working', async () => {
    const user = userEvent.setup();
    showing(null);
    api.generatePacking.mockReturnValue(pending());
    render();

    await screen.findByTestId('packing-empty');
    await generate(user);

    expect(await screen.findByRole('button', {name: t('trips.packing.ai.loading')})).toBeDisabled();
  });

  it.each([
    ['an answer that cannot be used (502)', () => httpError(502, {code: 'AI_INVALID_RESPONSE'}), 'trips.packing.ai.invalid'],
    ['a 502 without a code', () => httpError(502), 'trips.packing.ai.invalid'],
    ['the AI being down', () => httpError(503, {code: 'AI_UNAVAILABLE'}), 'trips.packing.ai.unavailable'],
    ['the connection', () => networkError(), 'common.networkError'],
    ['another error', () => httpError(500), 'trips.packing.ai.failed'],
  ])('tells the person when the AI fails: %s', async (_name, error, key) => {
    const user = userEvent.setup();
    showing(null);
    api.generatePacking.mockRejectedValue(error());
    render();

    await screen.findByTestId('packing-empty');
    await generate(user);

    expect(await screen.findByText(t(key))).toBeInTheDocument();
    expect(screen.getByTestId('packing-empty')).toBeInTheDocument();
  });
});
