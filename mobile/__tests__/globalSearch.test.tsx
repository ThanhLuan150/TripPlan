import {TextInput, TouchableOpacity} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import i18n from '../src/i18n';
import {globalSearchApi, searchHistoryApi} from '../src/api';
import Search from '../src/screens/Search';
import {placeTarget, suggestionTarget} from '../src/lib/searchLinks';
import {nav, resetNav} from './helpers/nav';
import {act, allText, flush, press, pressText, renderApp} from './helpers/render';

jest.mock('@react-navigation/native', () => require('./helpers/nav').navModule);
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  globalSearchApi: {search: jest.fn(), suggest: jest.fn(), popular: jest.fn()},
  searchHistoryApi: {record: jest.fn(), list: jest.fn(), remove: jest.fn(), clear: jest.fn()},
}));

const t = (key: string, opts?: object) => (i18n.t as any)(key, opts) as string;
const search = globalSearchApi.search as jest.Mock;
const suggest = globalSearchApi.suggest as jest.Mock;
const popular = globalSearchApi.popular as jest.Mock;
const history = searchHistoryApi as unknown as Record<'record' | 'list' | 'remove' | 'clear', jest.Mock>;

const trip = {id: 't1', nameTrip: 'Huế 3 ngày', location: 'Huế', imageUrl: '', visibility: 'private', description: 'bún bò', role: 'owner'};
const post = {id: 'p1', nameTrip: 'Huế mộng mơ', location: 'Huế', content: 'rất đẹp', image: '', author: {id: 'u2', fullname: 'Lan Anh', image: ''}, mine: false};
const person = {id: 'u2', fullname: 'Lan Anh', username: 'lan', image: '', experience: 120, following: false};
const place = {id: 'c1', source: 'trip', name: 'Hồ Tây', city: 'Hà Nội', country: 'Việt Nam', kind: 'park', tripId: 't1', tripName: 'Huế 3 ngày', tripAccess: 'own'};
const destination = {id: 'destination:Huế', source: 'destination', name: 'Huế', city: 'Huế', country: 'Việt Nam', kind: 'destination'};

const all = (extra: object = {}) => ({
  q: 'huế',
  type: 'all',
  page: 1,
  limit: 10,
  counts: {trips: 1, posts: 1, users: 1, places: 2},
  groups: {
    trips: {items: [trip], total: 1},
    posts: {items: [post], total: 1},
    users: {items: [person], total: 1},
    places: {items: [destination, place], total: 2},
  },
  ...extra,
});

type Tree = ReturnType<typeof renderApp>;
const box = (tree: Tree) => tree.root.findByType(TextInput);
const type = (tree: Tree, text: string) => act(() => box(tree).props.onChangeText(text));
const submit = (tree: Tree) => act(() => box(tree).props.onSubmitEditing());
const pause = () => act(async () => new Promise(resolve => setTimeout(resolve, 450)));
const byLabel = (tree: Tree, label: string) =>
  tree.root.findAllByType(TouchableOpacity).find(n => n.props.accessibilityLabel === label)!;
const open = async (text = '', run = true) => {
  const tree = renderApp(<Search />);
  await flush();
  if (text) {
    type(tree, text);
    if (run) {
      await submit(tree);
      await flush();
    }
  }
  return tree;
};

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  resetNav();
  search.mockResolvedValue(all());
  suggest.mockResolvedValue([]);
  popular.mockResolvedValue([]);
  history.list.mockResolvedValue({limit: 20, items: []});
  history.record.mockResolvedValue({message: 'ok'});
});

describe('Search screen: results', () => {
  it('shows every category and opens each kind of result on its own screen', async () => {
    const tree = await open('  huế ');

    expect(search).toHaveBeenCalledWith('huế', 'all', 1);
    const text = allText(tree);
    for (const group of ['trips', 'posts', 'users', 'places']) {
      expect(text).toContain(t(`search.types.${group}`));
    }
    press(byLabel(tree, 'Huế 3 ngày'));
    expect(nav.navigate).toHaveBeenLastCalledWith('TripDetail', {id: 't1'});
    press(byLabel(tree, 'Huế mộng mơ'));
    expect(nav.navigate).toHaveBeenLastCalledWith('PublicTripDetail', {id: 'p1'});
    press(byLabel(tree, 'Lan Anh'));
    expect(nav.navigate).toHaveBeenLastCalledWith('UserProfile', {id: 'u2'});
    press(byLabel(tree, 'Hồ Tây'));
    expect(nav.navigate).toHaveBeenLastCalledWith('TripDetail', {id: 't1'});
    press(byLabel(tree, 'Huế'));
    expect(nav.navigate).toHaveBeenLastCalledWith('DestinationReviews', {destination: 'Huế'});
  });

  it('records the answered keyword in the history', async () => {
    await open('huế');

    expect(history.record).toHaveBeenCalledWith('huế');
  });

  it('filters by type, with the count on the chip, and loads more pages of one type', async () => {
    const tree = await open('huế');
    search.mockResolvedValue(
      all({type: 'trips', groups: {trips: {items: [trip], total: 15}}, counts: {trips: 15}}),
    );

    await act(async () => pressText(tree, `${t('search.types.trips')} 1`));
    await flush();

    expect(search).toHaveBeenLastCalledWith('huế', 'trips', 1);
    expect(allText(tree)).not.toContain('Huế mộng mơ');
    search.mockResolvedValue(all({type: 'trips', page: 2, groups: {trips: {items: [{...trip, id: 't2', nameTrip: 'Huế 5 ngày'}], total: 15}}, counts: {trips: 15}}));
    await act(async () => pressText(tree, t('search.more')));
    await flush();

    expect(search).toHaveBeenLastCalledWith('huế', 'trips', 2);
    expect(allText(tree)).toContain('Huế 5 ngày');
  });

  it('"see all" of a group switches to that type', async () => {
    search.mockResolvedValue(all({groups: {trips: {items: [trip], total: 9}}, counts: {trips: 9}}));
    const tree = await open('huế');
    search.mockClear();

    await act(async () => pressText(tree, t('search.seeAll', {count: 9})));
    await flush();

    expect(search).toHaveBeenCalledWith('huế', 'trips', 1);
  });

  it('shows the empty state when nothing matches', async () => {
    search.mockResolvedValue(all({counts: {}, groups: {trips: {items: [], total: 0}, posts: {items: [], total: 0}}}));
    const tree = await open('zzzz');

    expect(allText(tree)).toContain(t('search.empty', {q: 'zzzz'}));
  });

  it('shows the loading state, then an error with a retry', async () => {
    search.mockReturnValueOnce(new Promise(() => undefined));
    let tree = await open('huế');
    expect(tree.root.findAllByType(require('react-native').ActivityIndicator)).toHaveLength(1);
    act(() => tree.unmount());

    search.mockRejectedValueOnce(new Error('down'));
    tree = await open('huế');
    expect(allText(tree)).toContain(t('search.failed'));
    search.mockResolvedValue(all());
    await act(async () => pressText(tree, t('common.retry')));
    await flush();
    expect(allText(tree)).toContain('Huế mộng mơ');
  });

  it('does not search for less than 2 characters', async () => {
    const tree = await open('h');

    expect(search).not.toHaveBeenCalled();
    expect(allText(tree)).toContain(t('search.hint', {min: 2}));
  });

  it('starts from the keyword passed by the home search', async () => {
    resetNav({q: 'đà lạt'});
    const tree = renderApp(<Search />);
    await flush();

    expect(search).toHaveBeenCalledWith('đà lạt', 'all', 1);
    expect(box(tree).props.value).toBe('đà lạt');
  });
});

describe('Search screen: suggestions, recent and popular', () => {
  it('suggests after the pause (not for one character) and opens a suggestion', async () => {
    suggest.mockResolvedValue([
      {type: 'trips', id: 't1', label: 'Huế 3 ngày', subtitle: 'Huế'},
      {type: 'places', id: 'c9', label: 'Hồ Tây', subtitle: 'Hà Nội'},
    ]);
    const tree = await open('h', false);
    await pause();
    expect(suggest).not.toHaveBeenCalled();

    type(tree, 'hu');
    await pause();
    await flush();

    expect(suggest).toHaveBeenCalledTimes(1);
    expect(suggest).toHaveBeenCalledWith('hu');
    expect(allText(tree)).toContain(t('search.box.searchFor', {q: 'hu'}));
    press(byLabel(tree, 'Huế 3 ngày'));
    expect(nav.navigate).toHaveBeenLastCalledWith('TripDetail', {id: 't1'});
    // a place of a trip has no page of its own: it is searched by its name
    await act(async () => press(byLabel(tree, 'Hồ Tây')));
    await flush();
    expect(search).toHaveBeenCalledWith('Hồ Tây', 'all', 1);
  });

  it('"search for" runs the full search of what was typed', async () => {
    const tree = await open('hu', false);
    await pause();
    await flush();

    await act(async () => pressText(tree, t('search.box.searchFor', {q: 'hu'})));
    await flush();

    expect(search).toHaveBeenCalledWith('hu', 'all', 1);
  });

  it('lists the recent searches and the popular keywords while empty', async () => {
    history.list.mockResolvedValue({limit: 20, items: [{id: 's1', keyword: 'Sa Pa', searchedAt: '2026-01-01'}]});
    popular.mockResolvedValue([{keyword: 'Phú Quốc'}]);
    const tree = await open();

    expect(allText(tree)).toContain('Sa Pa');
    expect(allText(tree)).toContain(t('search.popular'));
    await act(async () => press(byLabel(tree, 'Phú Quốc')));
    await flush();

    expect(search).toHaveBeenCalledWith('Phú Quốc', 'all', 1);
    expect(box(tree).props.value).toBe('Phú Quốc');
  });

  it('removes one recent keyword and clears them all after confirming', async () => {
    history.list.mockResolvedValue({limit: 20, items: [{id: 's1', keyword: 'Sa Pa', searchedAt: '2026-01-01'}]});
    history.remove.mockResolvedValue({message: 'ok'});
    history.clear.mockResolvedValue({message: 'ok'});
    const tree = await open();

    await act(async () => press(byLabel(tree, t('trips.searchHistoryRemove', {keyword: 'Sa Pa'}))));
    expect(history.remove).toHaveBeenCalledWith('s1');
    await act(async () => press(byLabel(tree, t('trips.searchHistoryClearAll'))));
    expect(history.clear).not.toHaveBeenCalled();
    pressText(tree, t('trips.searchHistoryClearAction'), 'last');
    await flush();

    expect(history.clear).toHaveBeenCalled();
  });

  it('clears the box with the button', async () => {
    const tree = await open('huế');

    await act(async () => press(byLabel(tree, t('search.box.clear'))));

    expect(box(tree).props.value).toBe('');
    expect(allText(tree)).toContain(t('search.hint', {min: 2}));
  });
});

describe('search targets', () => {
  it('opens a trip place by how the trip can be read', () => {
    expect(placeTarget({source: 'destination', name: 'Huế'} as any)).toEqual(['DestinationReviews', {destination: 'Huế'}]);
    expect(placeTarget({source: 'trip', tripId: 't1', tripAccess: 'member'} as any)).toEqual(['TripDetail', {id: 't1'}]);
    expect(placeTarget({source: 'trip', tripId: 't2', tripAccess: 'public'} as any)).toEqual(['PublicTripDetail', {id: 't2'}]);
    expect(placeTarget({source: 'trip', name: 'x'} as any)).toEqual(['DestinationReviews', {destination: 'x'}]);
  });

  it('opens a suggestion by its type', () => {
    expect(suggestionTarget({type: 'posts', id: 'p1', label: 'x', subtitle: ''})).toEqual(['PublicTripDetail', {id: 'p1'}]);
    expect(suggestionTarget({type: 'users', id: 'u1', label: 'x', subtitle: ''})).toEqual(['UserProfile', {id: 'u1'}]);
    expect(suggestionTarget({type: 'places', id: 'destination:Huế', label: 'Huế', subtitle: ''})).toEqual(['DestinationReviews', {destination: 'Huế'}]);
    expect(suggestionTarget({type: 'places', id: 'c1', label: 'Hồ', subtitle: ''})).toBeNull();
  });
});

