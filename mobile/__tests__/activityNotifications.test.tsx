import {Image} from 'react-native';
import i18n from '../src/i18n';
import {profileApi, reminderApi} from '../src/api';
import {
  ACTIVITY_TYPES,
  isActivity,
  notificationTarget,
  ReminderNotification,
  reminderMessage,
} from '../src/lib/reminders';
import Notifications from '../src/screens/Notifications';
import {nav, resetNav} from './helpers/nav';
import {act, allText, flush, pressText, renderApp} from './helpers/render';

// COMMUNITY-010: community activity in the notification center (likes, comments, replies, follows, mentions).
jest.mock('@react-navigation/native', () => require('./helpers/nav').navModule);
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  profileApi: {notifications: jest.fn()},
  reminderApi: {
    list: jest.fn(),
    unread: jest.fn(),
    markRead: jest.fn(),
    markUnread: jest.fn(),
    markAllRead: jest.fn(),
    remove: jest.fn(),
    clear: jest.fn(),
  },
}));

const t = (key: string, options?: object) => (i18n.t as any)(key, options) as string;
const formatDate = (iso: string) => iso;
const actor = {id: 'u2', fullname: 'Lan Anh', image: ''};
const activity = (extra: Partial<ReminderNotification> = {}): ReminderNotification => ({
  id: 'a1',
  type: 'post_comment',
  tripId: 'post1',
  tripDayId: null,
  commentId: 'c1',
  actor,
  data: {postTitle: 'Đà Lạt 3N2Đ', snippet: 'Chuyến đi đẹp quá'},
  isRead: false,
  createdAt: '2026-12-17T01:00:00.000Z',
  readAt: null,
  ...extra,
});
const page = (items: ReminderNotification[], extra = {}) => ({
  items,
  page: 1,
  limit: 20,
  total: items.length,
  unreadCount: items.filter(i => !i.isRead).length,
  ...extra,
});

beforeEach(() => {
  jest.clearAllMocks();
  resetNav();
  (profileApi.notifications as jest.Mock).mockResolvedValue([]);
  (reminderApi.list as jest.Mock).mockResolvedValue(page([]));
  (reminderApi.markRead as jest.Mock).mockResolvedValue({unreadCount: 0});
  (reminderApi.markAllRead as jest.Mock).mockResolvedValue({unreadCount: 0});
});

describe('activity messages', () => {
  it.each(ACTIVITY_TYPES)('%s names the person who did it', type => {
    const message = reminderMessage(t, activity({type}), formatDate);
    expect(message.title).toBe(t(`profile.activity.${type}.title`, {name: 'Lan Anh'}));
    expect(message.title).toContain('Lan Anh');
  });

  it('shows the start of the comment, else the post, and says "someone" when the account is gone', () => {
    expect(reminderMessage(t, activity(), formatDate).body).toBe('“Chuyến đi đẹp quá”');
    expect(reminderMessage(t, activity({type: 'post_like', data: {postTitle: 'Đà Lạt 3N2Đ'}}), formatDate).body).toBe('Đà Lạt 3N2Đ');
    expect(reminderMessage(t, activity({type: 'new_follower', data: {}, actor: null}), formatDate)).toEqual({
      title: t('profile.activity.new_follower.title', {name: t('profile.activity.someone')}),
      body: '',
    });
    expect(isActivity('mention')).toBe(true);
    expect(isActivity('trip_end')).toBe(false);
    expect(isActivity(undefined)).toBe(false);
  });
});

describe('notificationTarget', () => {
  it('opens the post, the profile of a new follower, or the trip of a reminder', () => {
    expect(notificationTarget(activity())).toEqual({screen: 'PublicTripDetail', params: {id: 'post1', commentId: 'c1'}});
    expect(notificationTarget(activity({type: 'post_like', commentId: null}))).toEqual({screen: 'PublicTripDetail', params: {id: 'post1'}});
    expect(notificationTarget(activity({type: 'new_follower', tripId: null}))).toEqual({screen: 'UserProfile', params: {id: 'u2'}});
    expect(notificationTarget(activity({type: 'new_follower', actor: null}))).toBeNull();
    expect(notificationTarget(activity({tripId: null}))).toBeNull();
    expect(notificationTarget(activity({type: 'trip_start', actor: null, tripId: 't1'}))).toEqual({screen: 'TripDetail', params: {id: 't1'}});
    expect(notificationTarget(activity({type: 'daily_itinerary', tripId: 't1', tripDayId: 'd2'}))).toEqual({
      screen: 'TripDetail',
      params: {id: 't1', dayId: 'd2'},
    });
  });
});

describe('Notifications - community activity', () => {
  const mount = async (items: ReminderNotification[], extra = {}) => {
    (reminderApi.list as jest.Mock).mockResolvedValue(page(items, extra));
    const tree = renderApp(<Notifications />);
    await flush();
    return tree;
  };

  it('lists the activity with who did it and what it is about, with the unread count', async () => {
    const tree = await mount([
      activity(),
      activity({id: 'a2', type: 'new_follower', tripId: null, commentId: null, isRead: true, data: {}}),
      activity({id: 'a3', type: 'mention', data: {snippet: '@me xem này'}}),
    ]);
    const text = allText(tree);
    expect(text).toContain(t('profile.activity.post_comment.title', {name: 'Lan Anh'}));
    expect(text).toContain(t('profile.activity.new_follower.title', {name: 'Lan Anh'}));
    expect(text).toContain(t('profile.activity.mention.title', {name: 'Lan Anh'}));
    expect(text).toContain('“Chuyến đi đẹp quá”');
    expect(text).toContain(t('home.unread', {count: 2}));
  });

  it("shows the person's photo when there is one", async () => {
    const tree = await mount([activity({actor: {...actor, image: 'https://img.test/lan.png'}})]);
    expect(tree.root.findAllByType(Image).some(i => (i.props.source as any)?.uri === 'https://img.test/lan.png')).toBe(true);
  });

  it('opens the post and reads the notification', async () => {
    const tree = await mount([activity()]);
    pressText(tree, t('profile.activity.post_comment.title', {name: 'Lan Anh'}));
    await flush();
    expect(reminderApi.markRead).toHaveBeenCalledWith('a1');
    expect(nav.navigate).toHaveBeenCalledWith('PublicTripDetail', {id: 'post1', commentId: 'c1'});
  });

  it('opens the profile of a new follower and does not read an already read one again', async () => {
    const tree = await mount([activity({type: 'new_follower', tripId: null, commentId: null, isRead: true})]);
    pressText(tree, t('profile.activity.new_follower.title', {name: 'Lan Anh'}));
    await flush();
    expect(nav.navigate).toHaveBeenCalledWith('UserProfile', {id: 'u2'});
    expect(reminderApi.markRead).not.toHaveBeenCalled();
  });

  it('marks all as read', async () => {
    const tree = await mount([activity()]);
    pressText(tree, t('profile.reminders.markAllRead'));
    await flush();
    expect(reminderApi.markAllRead).toHaveBeenCalled();
  });

  it('shows only the unread ones when asked, and says when there are none', async () => {
    (reminderApi.list as jest.Mock).mockImplementation(async (_p: number, _l: number, unread: boolean) =>
      page(unread ? [] : [activity({isRead: true})]),
    );
    const tree = renderApp(<Notifications />);
    await flush();
    expect(allText(tree)).toContain(t('profile.activity.post_comment.title', {name: 'Lan Anh'}));

    pressText(tree, t('profile.reminders.unreadOnly'));
    await flush();

    expect(reminderApi.list).toHaveBeenLastCalledWith(1, 20, true);
    expect(allText(tree)).toContain(t('profile.reminders.emptyUnread'));

    pressText(tree, t('profile.reminders.unreadOnly'));
    await flush();
    expect(reminderApi.list).toHaveBeenLastCalledWith(1, 20, false);
  });

  it('shows the empty state and an error state', async () => {
    expect(allText(await mount([]))).toContain(t('profile.reminders.empty'));
    (reminderApi.list as jest.Mock).mockRejectedValue(new Error('boom'));
    const tree = renderApp(<Notifications />);
    await act(async () => {
      await flush();
    });
    expect(allText(tree)).toContain(t('profile.reminders.loadFailed'));
  });
});
