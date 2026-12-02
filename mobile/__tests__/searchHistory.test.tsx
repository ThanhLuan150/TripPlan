import {TextInput, TouchableOpacity} from 'react-native';
import i18n from '../src/i18n';
import {searchHistoryApi, tripsApi} from '../src/api';
import {subscribeAlert} from '../src/lib/alert';
import PublicTrips from '../src/screens/PublicTrips';
import {resetNav} from './helpers/nav';
import {act, allText, flush, press, pressText, renderApp} from './helpers/render';

jest.mock('@react-navigation/native', () => require('./helpers/nav').navModule);
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  tripsApi: {
    listPublic: jest.fn(),
    likePublic: jest.fn(),
    unlikePublic: jest.fn(),
    savePost: jest.fn(),
    unsavePost: jest.fn(),
  },
  searchHistoryApi: {
    record: jest.fn(),
    list: jest.fn(),
    remove: jest.fn(),
    clear: jest.fn(),
  },
}));

const t = (key: string, opts?: object) => (i18n.t as any)(key, opts) as string;
const history = searchHistoryApi as unknown as Record<string, jest.Mock>;
const list = tripsApi.listPublic as jest.Mock;
type Tree = ReturnType<typeof renderApp>;

const plain = {
  page: 1,
  limit: 12,
  total: 1,
  items: [
    {
      _id: 'z9',
      nameTrip: 'Every plan',
      location: 'Huế',
      startDate: '2026-03-02T09:00:00',
      endDate: '2026-03-04T09:00:00',
      likesCount: 0,
      liked: false,
    },
  ],
};
const entry = (id: string, keyword: string) => ({
  id,
  keyword,
  searchedAt: '2026-03-01T09:00:00.000Z',
});
const buttons = (tree: Tree, label: string) =>
  tree.root
    .findAllByType(TouchableOpacity)
    .filter(n => n.props.accessibilityLabel === label);
const box = (tree: Tree) => tree.root.findByType(TextInput);
const type = (tree: Tree, text: string) =>
  act(() => box(tree).props.onChangeText(text));
const submit = (tree: Tree) => act(() => box(tree).props.onSubmitEditing());

let alerts: any[] = [];
let off: () => void;
beforeEach(() => {
  jest.clearAllMocks();
  resetNav();
  alerts = [];
  off = subscribeAlert(a => alerts.push(a));
  list.mockResolvedValue(plain);
  history.record.mockResolvedValue({message: 'ok'});
  history.list.mockResolvedValue({limit: 20, items: []});
});
afterEach(() => off());

describe('Explore search history', () => {
  it('shows the recent keywords in the order the server sends (newest first)', async () => {
    history.list.mockResolvedValue({
      limit: 20,
      items: [entry('1', 'Đà Lạt'), entry('2', 'Hà Giang')],
    });
    const tree = renderApp(<PublicTrips />);
    await flush();

    const text = allText(tree);
    expect(text).toContain(t('trips.searchHistoryTitle'));
    expect(text.indexOf('Đà Lạt')).toBeLessThan(text.indexOf('Hà Giang'));
  });

  it('shows nothing without history or when it cannot be loaded', async () => {
    history.list.mockRejectedValue(new Error('500'));
    const tree = renderApp(<PublicTrips />);
    await flush(8);

    expect(allText(tree)).toContain('Every plan');
    expect(allText(tree)).not.toContain(t('trips.searchHistoryTitle'));
  });

  it('records the keyword on submit, trimmed', async () => {
    const tree = renderApp(<PublicTrips />);
    await flush();

    type(tree, '  huế  ');
    submit(tree);
    await flush();

    expect(history.record).toHaveBeenCalledWith('huế');
  });

  it.each([
    ['empty', ''],
    ['spaces only', '    '],
    ['symbols only', '@@@'],
  ])('does not record a %s keyword', async (_name, text) => {
    const tree = renderApp(<PublicTrips />);
    await flush();

    type(tree, text);
    submit(tree);
    await flush();

    expect(history.record).not.toHaveBeenCalled();
  });

  it('a failed recording does not break the search', async () => {
    history.record.mockRejectedValue(new Error('500'));
    const tree = renderApp(<PublicTrips />);
    await flush();

    type(tree, 'huế');
    submit(tree);
    await flush();

    expect(list).toHaveBeenLastCalledWith(1, 'huế');
  });

  it('uses a recent keyword again: fills the box, searches it and records it', async () => {
    history.list.mockResolvedValue({limit: 20, items: [entry('1', 'Đà Lạt')]});
    const tree = renderApp(<PublicTrips />);
    await flush();

    press(buttons(tree, t('trips.searchHistoryUse', {keyword: 'Đà Lạt'}))[0]);
    await flush();

    expect(box(tree).props.value).toBe('Đà Lạt');
    expect(list).toHaveBeenLastCalledWith(1, 'Đà Lạt');
    expect(history.record).toHaveBeenCalledWith('Đà Lạt');
  });

  it('removes one keyword and reloads the list', async () => {
    history.list
      .mockResolvedValueOnce({
        limit: 20,
        items: [entry('1', 'Đà Lạt'), entry('2', 'Sapa')],
      })
      .mockResolvedValue({limit: 20, items: [entry('2', 'Sapa')]});
    history.remove.mockResolvedValue({message: 'ok'});
    const tree = renderApp(<PublicTrips />);
    await flush();

    press(buttons(tree, t('trips.searchHistoryRemove', {keyword: 'Đà Lạt'}))[0]);
    await flush();

    expect(history.remove).toHaveBeenCalledWith('1');
    expect(allText(tree)).not.toContain('Đà Lạt');
    expect(allText(tree)).toContain('Sapa');
  });

  it('reports a failed removal and reloads', async () => {
    history.list.mockResolvedValue({limit: 20, items: [entry('1', 'Sapa')]});
    history.remove.mockRejectedValue(new Error('404'));
    const tree = renderApp(<PublicTrips />);
    await flush();

    press(buttons(tree, t('trips.searchHistoryRemove', {keyword: 'Sapa'}))[0]);
    await flush();

    expect(alerts.length).toBeGreaterThan(0);
    expect(history.list.mock.calls.length).toBeGreaterThan(1);
  });

  it('asks before clearing everything, then clears', async () => {
    history.list
      .mockResolvedValueOnce({limit: 20, items: [entry('1', 'Sapa')]})
      .mockResolvedValue({limit: 20, items: []});
    history.clear.mockResolvedValue({message: 'ok'});
    const tree = renderApp(<PublicTrips />);
    await flush();

    press(buttons(tree, t('trips.searchHistoryClearAll'))[0]);
    expect(history.clear).not.toHaveBeenCalled();
    pressText(tree, t('trips.searchHistoryClearAction'), 'last');
    await flush();

    expect(history.clear).toHaveBeenCalled();
    expect(allText(tree)).not.toContain(t('trips.searchHistoryTitle'));
  });

  it('keeps the history when the confirmation is cancelled', async () => {
    history.list.mockResolvedValue({limit: 20, items: [entry('1', 'Sapa')]});
    const tree = renderApp(<PublicTrips />);
    await flush();

    press(buttons(tree, t('trips.searchHistoryClearAll'))[0]);
    pressText(tree, t('common.cancel'), 'last');
    await flush();

    expect(history.clear).not.toHaveBeenCalled();
    expect(allText(tree)).toContain('Sapa');
  });

  it('reports a failed clear and keeps the list', async () => {
    history.list.mockResolvedValue({limit: 20, items: [entry('1', 'Sapa')]});
    history.clear.mockRejectedValue(new Error('500'));
    const tree = renderApp(<PublicTrips />);
    await flush();

    press(buttons(tree, t('trips.searchHistoryClearAll'))[0]);
    pressText(tree, t('trips.searchHistoryClearAction'), 'last');
    await flush();

    expect(alerts.length).toBeGreaterThan(0);
    expect(allText(tree)).toContain('Sapa');
  });
});
