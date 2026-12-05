import {Image, TouchableOpacity} from 'react-native';
import i18n from '../src/i18n';
import PostCard from '../src/components/PostCard';
import {formatDate, timeAgo} from '../src/lib/date';
import {nav, resetNav} from './helpers/nav';
import {act, allText, flush, press, renderApp} from './helpers/render';

jest.mock('@react-navigation/native', () => require('./helpers/nav').navModule);
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  tripsApi: {likePublic: jest.fn(), unlikePublic: jest.fn(), savePost: jest.fn(), unsavePost: jest.fn()},
}));

const t = (key: string, opts?: object) => (i18n.t as any)(key, opts) as string;

const post = (extra: object = {}) => ({
  _id: 'p1',
  nameTrip: 'Đà Lạt 3 ngày',
  location: 'Lâm Đồng',
  startDate: '2026-03-02T09:00:00',
  endDate: '2026-03-04T09:00:00',
  transportCostTotal: 100000,
  foodCostTotal: 200000,
  otherCostTotal: 50000,
  likesCount: 3,
  liked: false,
  postContent: 'Chuyến đi tuyệt vời',
  postedAt: new Date(Date.now() - 3 * 3_600_000).toISOString(),
  author: {id: 'u9', fullname: 'Lan Anh', image: ''},
  ...extra,
});

beforeEach(() => resetNav());

describe('PostCard', () => {
  it('shows the author, the introduction, the trip and opens both', async () => {
    const tree = renderApp(<PostCard item={post()} />);
    await flush();

    const text = allText(tree);
    expect(text).toContain('Lan Anh');
    expect(text).toContain('Chuyến đi tuyệt vời');
    expect(text).toContain('Đà Lạt 3 ngày');
    expect(text).toContain(t('trips.exploreCost', {amount: '350.000'}));

    const buttons = tree.root.findAllByType(TouchableOpacity);
    await act(async () => press(buttons.find(b => b.props.accessibilityLabel === 'Lan Anh')!));
    expect(nav.navigate).toHaveBeenCalledWith('UserProfile', {id: 'u9'});
    await act(async () => press(buttons.find(b => b.props.accessibilityLabel === 'Đà Lạt 3 ngày')!));
    expect(nav.navigate).toHaveBeenCalledWith('PublicTripDetail', {id: 'p1'});
  });

  it('shows the author photo, or a neutral name when the account is gone', async () => {
    const photo = renderApp(<PostCard item={post({author: {id: 'u9', fullname: 'Lan Anh', image: 'https://img/a.png'}})} />);
    expect(photo.root.findAllByType(Image)[0].props.source).toEqual({uri: 'https://img/a.png'});

    const gone = renderApp(<PostCard item={post({author: null})} />);
    expect(allText(gone)).toContain(t('trips.postCardAnonymous'));
    expect(gone.root.findAllByType(TouchableOpacity).some(b => b.props.accessibilityLabel === 'Lan Anh')).toBe(false);
  });

  it('cuts a long introduction and shows all of it on "See more"', async () => {
    const long = 'x'.repeat(300);
    const tree = renderApp(<PostCard item={post({postContent: long})} />);

    expect(allText(tree)).not.toContain(long);
    const more = tree.root.findAll(n => n.props.children === t('trips.postCardSeeMore'))[0];
    await act(async () => more.props.onPress());

    expect(allText(tree)).toContain(long);
  });
});

describe('timeAgo', () => {
  const now = new Date('2026-06-10T12:00:00Z').getTime();
  const ago = (ms: number) => new Date(now - ms).toISOString();

  it('writes relative times, a date after a month, and nothing for a broken value', () => {
    expect(timeAgo(ago(5 * 60_000), 'en', now)).toBe('5 minutes ago');
    expect(timeAgo(ago(3 * 3_600_000), 'en', now)).toBe('3 hours ago');
    expect(timeAgo(ago(1000), 'en', now)).toBe('now');
    expect(timeAgo('2026-01-05T08:00:00', 'en', now)).toBe(formatDate('2026-01-05T08:00:00', 'en'));
    expect(timeAgo(undefined, 'en', now)).toBe('');
    expect(timeAgo('nope', 'en', now)).toBe('');
  });
});
