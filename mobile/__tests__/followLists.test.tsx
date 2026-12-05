import {communityApi, tripsApi} from '../src/api';
import FollowList from '../src/screens/FollowList';
import UserPosts from '../src/screens/UserPosts';
import i18n from '../src/i18n';
import {nav, resetNav, route} from './helpers/nav';
import {act, allText, flush, press, pressText, renderApp} from './helpers/render';
import {TouchableOpacity} from 'react-native';

jest.mock('@react-navigation/native', () => require('./helpers/nav').navModule);
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  communityApi: {follows: jest.fn(), profile: jest.fn(), follow: jest.fn(), unfollow: jest.fn()},
  tripsApi: {listUserPosts: jest.fn(), likePublic: jest.fn(), unlikePublic: jest.fn(), savePost: jest.fn(), unsavePost: jest.fn()},
}));

const t = (key: string, opts?: object) => (i18n.t as any)(key, opts) as string;
const follows = communityApi.follows as jest.Mock;
const posts = tripsApi.listUserPosts as jest.Mock;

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
const owner = (extra: object = {}) => ({
  id: 'u2',
  fullname: 'Lan Anh',
  experience: 5,
  isSelf: false,
  following: false,
  followersCount: 12,
  followingCount: 3,
  ...extra,
});
const card = (id: string, nameTrip: string) => ({
  _id: id,
  nameTrip,
  location: 'Lâm Đồng',
  startDate: '2026-03-02T09:00:00',
  endDate: '2026-03-04T09:00:00',
  likesCount: 0,
  liked: false,
  saved: false,
});

beforeEach(() => {
  jest.clearAllMocks();
  resetNav();
  (communityApi.profile as jest.Mock).mockResolvedValue(owner());
  follows.mockResolvedValue(page([person('a1', 'Bình'), person('a2', 'Cúc', {following: true})]));
});

const mountList = async (kind: 'followers' | 'following' = 'followers', id = 'u2') => {
  resetNav({id, kind});
  route.name = 'FollowList';
  const tree = renderApp(<FollowList />);
  await flush();
  return tree;
};

describe('FollowList screen', () => {
  it('lists the followers with the counts in the tabs', async () => {
    const tree = await mountList();

    expect(follows).toHaveBeenCalledWith('u2', 'followers', 1);
    const text = allText(tree);
    expect(text).toContain('Bình');
    expect(text).toContain('Cúc');
    expect(text).toContain(`${t('community.followers')} (12)`);
    expect(text).toContain(`${t('community.following')} (3)`);
    expect(text).toContain('Lan Anh');
  });

  it('shows the following list and switches tab', async () => {
    const tree = await mountList('following');
    expect(follows).toHaveBeenCalledWith('u2', 'following', 1);

    await act(async () => pressText(tree, `${t('community.followers')} (12)`));

    expect(nav.replace).toHaveBeenCalledWith('FollowList', {id: 'u2', kind: 'followers'});
  });

  it('opens a profile', async () => {
    const tree = await mountList();

    press(tree.root.findAllByType(TouchableOpacity).find(n => n.props.accessibilityLabel === 'Bình')!);

    expect(nav.navigate).toHaveBeenCalledWith('UserProfile', {id: 'a1'});
  });

  it('follows from a row', async () => {
    (communityApi.follow as jest.Mock).mockResolvedValue({message: 'ok', following: true, followersCount: 9, followingCount: 1});
    const tree = await mountList();

    await act(async () => pressText(tree, t('community.follow')));
    await flush();

    expect(communityApi.follow).toHaveBeenCalledWith('a1');
    expect(allText(tree)).toContain('9');
  });

  it('titles your own list "Yours"', async () => {
    (communityApi.profile as jest.Mock).mockResolvedValue(owner({isSelf: true}));
    const tree = await mountList('followers', 'me');

    expect(follows).toHaveBeenCalledWith('me', 'followers', 1);
    expect(allText(tree)).toContain(t('community.mine'));
  });

  it.each([
    ['followers', 'community.follows.empty_followers'],
    ['following', 'community.follows.empty_following'],
  ] as const)('says the %s list is empty', async (kind, key) => {
    follows.mockResolvedValue(page([]));
    const tree = await mountList(kind);

    expect(allText(tree)).toContain(t(key));
  });

  it('loads more', async () => {
    follows.mockImplementation(async (_id: string, _kind: string, p: number) => page([person(`p${p}`, `Person ${p}`)], {page: p, total: 15}));
    const tree = await mountList();
    expect(allText(tree)).toContain('Person 1');

    await act(async () => pressText(tree, t('community.people.more')));
    await flush();

    expect(follows).toHaveBeenLastCalledWith('u2', 'followers', 2);
    expect(allText(tree)).toContain('Person 2');
  });

  it('shows an error with a retry', async () => {
    follows.mockRejectedValueOnce({response: {status: 500, data: {}}});
    const tree = await mountList();
    expect(allText(tree)).toContain(t('community.follows.failed'));

    await act(async () => pressText(tree, t('common.retry')));
    await flush();

    expect(allText(tree)).toContain('Bình');
  });
});

describe('UserPosts screen', () => {
  const mountPosts = async (id = 'u2') => {
    resetNav({id});
    route.name = 'UserPosts';
    const tree = renderApp(<UserPosts />);
    await flush();
    return tree;
  };

  it('lists the public posts of the account, titled with its name', async () => {
    posts.mockResolvedValue(page([card('t1', 'Đà Lạt 3 ngày'), card('t2', 'Huế 2 ngày')], {limit: 12}));
    const tree = await mountPosts();

    expect(posts).toHaveBeenCalledWith('u2', 1);
    const text = allText(tree);
    expect(text).toContain('Đà Lạt 3 ngày');
    expect(text).toContain('Huế 2 ngày');
    expect(text).toContain(t('community.posts.titleOf', {name: 'Lan Anh'}));
  });

  it('titles your own posts "Your posts"', async () => {
    (communityApi.profile as jest.Mock).mockResolvedValue(owner({isSelf: true}));
    posts.mockResolvedValue(page([]));
    const tree = await mountPosts('me');

    expect(posts).toHaveBeenCalledWith('me', 1);
    expect(allText(tree)).toContain(t('community.posts.title'));
  });

  it('says there is no public post', async () => {
    posts.mockResolvedValue(page([]));
    const tree = await mountPosts();

    expect(allText(tree)).toContain(t('community.posts.empty'));
  });

  it('loads more posts', async () => {
    posts.mockImplementation(async (_id: string, p: number) => page([card(`t${p}`, `Post ${p}`)], {page: p, limit: 1, total: 3}));
    const tree = await mountPosts();
    expect(allText(tree)).toContain('Post 1');

    await act(async () => pressText(tree, t('trips.exploreMore')));
    await flush();

    expect(posts).toHaveBeenLastCalledWith('u2', 2);
    expect(allText(tree)).toContain('Post 2');
  });

  it('shows an error with a retry', async () => {
    posts.mockRejectedValueOnce({response: {status: 500, data: {}}}).mockResolvedValue(page([card('t1', 'Đà Lạt 3 ngày')], {limit: 12}));
    const tree = await mountPosts();
    expect(allText(tree)).toContain(t('community.posts.failed'));

    await act(async () => pressText(tree, t('common.retry')));
    await flush();

    expect(allText(tree)).toContain('Đà Lạt 3 ngày');
  });
});
