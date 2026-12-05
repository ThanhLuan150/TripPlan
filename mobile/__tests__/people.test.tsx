import {TextInput, TouchableOpacity} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import i18n from '../src/i18n';
import {communityApi} from '../src/api';
import People from '../src/screens/People';
import PublicTrips from '../src/screens/PublicTrips';
import {nav, resetNav} from './helpers/nav';
import {act, allText, flush, press, pressText, renderApp} from './helpers/render';

jest.mock('@react-navigation/native', () => require('./helpers/nav').navModule);
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  communityApi: {searchPeople: jest.fn(), follow: jest.fn(), unfollow: jest.fn(), profile: jest.fn()},
  tripsApi: {listPublic: jest.fn(async () => ({page: 1, limit: 12, total: 0, items: []}))},
}));

const t = (key: string, opts?: object) => (i18n.t as any)(key, opts) as string;
const search = communityApi.searchPeople as jest.Mock;

const person = (id: string, fullname: string, extra: object = {}) => ({
  id,
  fullname,
  image: undefined,
  experience: 120,
  followersCount: 4,
  following: false,
  ...extra,
});
const page = (items: object[], extra: object = {}) => ({items, page: 1, limit: 10, total: items.length, ...extra});

type Tree = ReturnType<typeof renderApp>;
const box = (tree: Tree) => tree.root.findByType(TextInput);
const type = (tree: Tree, text: string) => act(() => box(tree).props.onChangeText(text));
// the pause after which typing searches by itself
const pause = () => act(async () => new Promise(resolve => setTimeout(resolve, 450)));
const open = async (text: string) => {
  const tree = renderApp(<People />);
  await flush();
  type(tree, text);
  await pause();
  await flush();
  return tree;
};

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  resetNav();
  search.mockResolvedValue(page([person('u2', 'Lan Anh'), person('u3', 'Lan Chi', {following: true})]));
});

describe('People screen', () => {
  it('asks for at least 2 characters before searching', async () => {
    const tree = await open('l');

    expect(allText(tree)).toContain(t('community.people.hint'));
    expect(search).not.toHaveBeenCalled();
  });

  it('searches after the pause (trimmed) and lists the people with their follow state', async () => {
    const tree = await open('  lan ');

    expect(search).toHaveBeenCalledWith('lan', 1);
    const text = allText(tree);
    expect(text).toContain('Lan Anh');
    expect(text).toContain('Lan Chi');
    expect(text).toContain(t('community.follow'));
    expect(text).toContain(t('community.unfollow'));
    expect(text).toContain(t('community.people.count', {count: 2}));
  });

  it('opens the profile of a person', async () => {
    const tree = await open('lan');

    const row = tree.root.findAllByType(TouchableOpacity).find(n => n.props.accessibilityLabel === 'Lan Anh')!;
    press(row);

    expect(nav.navigate).toHaveBeenCalledWith('UserProfile', {id: 'u2'});
  });

  it('follows from the list and shows the new state and followers count', async () => {
    (communityApi.follow as jest.Mock).mockResolvedValue({message: 'ok', following: true, followersCount: 9, followingCount: 1});
    const tree = await open('lan');

    await act(async () => pressText(tree, t('community.follow')));
    await flush();

    expect(communityApi.follow).toHaveBeenCalledWith('u2');
    expect(allText(tree)).not.toContain(t('community.follow') + t('community.unfollow'));
    expect(allText(tree)).toContain('9');
  });

  it('unfollows from the list', async () => {
    (communityApi.unfollow as jest.Mock).mockResolvedValue({message: 'ok', following: false, followersCount: 3, followingCount: 0});
    const tree = await open('lan');

    await act(async () => pressText(tree, t('community.unfollow')));
    await flush();

    expect(communityApi.unfollow).toHaveBeenCalledWith('u3');
  });

  it('says nobody was found', async () => {
    search.mockResolvedValue(page([]));
    const tree = await open('zzz');

    expect(allText(tree)).toContain(t('community.people.empty', {q: 'zzz'}));
  });

  it('loads more pages', async () => {
    search.mockImplementation(async (_q: string, p: number) => page([person(`p${p}`, `Person ${p}`)], {page: p, total: 15}));
    const tree = await open('per');
    expect(allText(tree)).toContain('Person 1');

    await act(async () => pressText(tree, t('community.people.more')));
    await flush();

    expect(search).toHaveBeenLastCalledWith('per', 2);
    expect(allText(tree)).toContain('Person 2');
  });

  it('shows an error with a retry', async () => {
    search.mockRejectedValueOnce({response: {status: 500, data: {}}});
    const tree = await open('lan');
    expect(allText(tree)).toContain(t('community.people.failed'));

    await act(async () => pressText(tree, t('common.retry')));
    await flush();

    expect(allText(tree)).toContain('Lan Anh');
  });

  it('clears the search', async () => {
    const tree = await open('lan');
    const clear = tree.root.findAllByType(TouchableOpacity).find(n => n.props.accessibilityLabel === t('community.people.clear'))!;

    press(clear);
    await flush();

    expect(box(tree).props.value).toBe('');
    expect(allText(tree)).toContain(t('community.people.hint'));
  });

  const button = (tree: Tree, label: string) =>
    tree.root.findAllByType(TouchableOpacity).find(n => n.props.accessibilityLabel === label)!;
  const saved = async () => JSON.parse((await AsyncStorage.getItem('recentPeopleSearches')) ?? '[]');

  it('goes back with the arrow', async () => {
    const tree = renderApp(<People />);
    await flush();

    press(button(tree, t('common.back')));

    expect(nav.goBack).toHaveBeenCalled();
  });

  it('has the People chip and a Posts chip that carries the keyword to Explore', async () => {
    const tree = await open('lan');
    expect(allText(tree)).toContain(t('community.people.filterPeople'));

    await act(async () => pressText(tree, t('community.people.filterPosts')));

    expect(nav.navigate).toHaveBeenCalledWith('Explore', {q: 'lan'});
  });

  it('remembers a submitted search, lists it as recent and searches it again when picked', async () => {
    const tree = renderApp(<People />);
    await flush();
    type(tree, '  lan   anh ');
    await act(async () => box(tree).props.onSubmitEditing());
    await flush();
    expect(await saved()).toEqual(['lan anh']);

    press(button(tree, t('community.people.clear')));
    await flush();
    expect(allText(tree)).toContain(t('community.people.recent'));

    await act(async () => press(button(tree, 'lan anh')));
    await flush();

    expect(search).toHaveBeenLastCalledWith('lan anh', 1);
    expect(allText(tree)).toContain('Lan Anh');
  });

  it('remembers the keyword when a person is opened, newest first and without repeats', async () => {
    await AsyncStorage.setItem('recentPeopleSearches', JSON.stringify(['old', 'LAN']));
    const tree = await open('lan');

    press(button(tree, 'Lan Anh'));
    await flush();

    expect(await saved()).toEqual(['lan', 'old']);
  });

  it('removes one recent search, then all of them', async () => {
    await AsyncStorage.setItem('recentPeopleSearches', JSON.stringify(['one', 'two']));
    const tree = renderApp(<People />);
    await flush();

    await act(async () => press(button(tree, t('community.people.recentRemove', {keyword: 'one'}))));
    await flush();
    expect(allText(tree)).not.toContain('one');
    expect(await saved()).toEqual(['two']);

    await act(async () => pressText(tree, t('community.people.recentClear')));
    await flush();
    expect(allText(tree)).toContain(t('community.people.hint'));
    expect(await saved()).toEqual([]);
  });

  it('ignores a damaged recent searches value', async () => {
    await AsyncStorage.setItem('recentPeopleSearches', '{not json');
    const tree = renderApp(<People />);
    await flush();

    expect(allText(tree)).toContain(t('community.people.hint'));
  });
});

describe('Explore tab link', () => {
  it('opens the people search', async () => {
    const tree = renderApp(<PublicTrips />);
    await flush();

    const link = tree.root.findAllByType(TouchableOpacity).find(n => n.props.accessibilityLabel === t('community.people.link'))!;
    press(link);

    expect(nav.navigate).toHaveBeenCalledWith('People');
  });
});
