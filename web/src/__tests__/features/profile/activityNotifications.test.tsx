import {screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {profileApi} from '@/features/profile/api/profileApi';
import NotificationsPage from '@/features/profile/pages/NotificationsPage';
import {
  ACTIVITY_TYPES,
  isActivity,
  notificationPath,
  reminderMessage,
  type ReminderNotification,
} from '@/features/profile/reminders';
import {currentPath, currentSearch, renderWithProviders, t} from '../../utils/render';

// COMMUNITY-010: community activity in the notification center (likes, comments, replies, follows, mentions).
vi.mock('@/features/profile/api/profileApi');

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
const formatDate = (iso: string) => iso;

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(profileApi.notifications).mockResolvedValue([]);
  vi.mocked(profileApi.reminderUnread).mockResolvedValue(0);
  vi.mocked(profileApi.reminders).mockResolvedValue(page([]));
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
    expect(isActivity('post_like')).toBe(true);
    expect(isActivity('trip_start')).toBe(false);
    expect(isActivity(null)).toBe(false);
  });
});

describe('notificationPath', () => {
  it('opens the post (with the comment), the profile of a new follower, or the trip of a reminder', () => {
    expect(notificationPath(activity())).toBe('/trip/post1?comment=c1');
    expect(notificationPath(activity({type: 'post_like', commentId: null}))).toBe('/trip/post1');
    expect(notificationPath(activity({type: 'new_follower', tripId: null, commentId: null}))).toBe('/user/u2');
    expect(notificationPath(activity({type: 'new_follower', actor: null}))).toBeNull();
    expect(notificationPath(activity({tripId: null}))).toBeNull();
    expect(notificationPath(activity({type: 'trip_start', commentId: null, actor: null, tripId: 't1'}))).toBe('/assistant/trips/t1');
    expect(notificationPath(activity({type: 'daily_itinerary', tripId: 't1', tripDayId: 'd2'}))).toBe('/assistant/trips/t1?day=d2');
    expect(notificationPath(activity({type: 'trip_end', tripId: null}))).toBeNull();
  });
});

describe('NotificationsPage - community activity', () => {
  const render = () => renderWithProviders(<NotificationsPage />, {route: '/notification'});

  it('lists the activity with who did it, marking the unread ones', async () => {
    vi.mocked(profileApi.reminders).mockResolvedValue(
      page([
        activity(),
        activity({id: 'a2', type: 'new_follower', tripId: null, commentId: null, isRead: true, data: {}}),
        activity({id: 'a3', type: 'mention', data: {snippet: '@me xem này'}}),
      ]),
    );
    render();

    expect(await screen.findByText(t('profile.activity.post_comment.title', {name: 'Lan Anh'}))).toBeInTheDocument();
    expect(screen.getByText(t('profile.activity.new_follower.title', {name: 'Lan Anh'}))).toBeInTheDocument();
    expect(screen.getByText(t('profile.activity.mention.title', {name: 'Lan Anh'}))).toBeInTheDocument();
    expect(screen.getByText('“Chuyến đi đẹp quá”')).toBeInTheDocument();
    expect(document.querySelectorAll('article[data-unread="true"]')).toHaveLength(2);
    expect(document.querySelectorAll('article[data-unread="false"]')).toHaveLength(1);
  });

  it("shows the person's photo when there is one", async () => {
    vi.mocked(profileApi.reminders).mockResolvedValue(page([activity({actor: {...actor, image: 'https://img.test/lan.png'}})]));
    render();
    await screen.findByText(t('profile.activity.post_comment.title', {name: 'Lan Anh'}));
    expect(document.querySelector('article img')).toHaveAttribute('src', 'https://img.test/lan.png');
  });

  it('opens the post at the comment, and reads the notification', async () => {
    vi.mocked(profileApi.reminders).mockResolvedValue(page([activity()]));
    vi.mocked(profileApi.markReminderRead).mockResolvedValue({notification: activity({isRead: true}), unreadCount: 0});
    const user = userEvent.setup();
    render();

    await user.click(await screen.findByText(t('profile.activity.post_comment.title', {name: 'Lan Anh'})));

    expect(profileApi.markReminderRead).toHaveBeenCalledWith('a1');
    expect(await currentPath()).toBe('/trip/post1');
    expect(await currentSearch()).toBe('?comment=c1');
  });

  it('opens the profile of a new follower', async () => {
    vi.mocked(profileApi.reminders).mockResolvedValue(page([activity({type: 'new_follower', tripId: null, commentId: null, isRead: true})]));
    const user = userEvent.setup();
    render();

    await user.click(await screen.findByText(t('profile.activity.new_follower.title', {name: 'Lan Anh'})));

    expect(await currentPath()).toBe('/user/u2');
    expect(profileApi.markReminderRead).not.toHaveBeenCalled();
  });

  it('marks one as read / unread, and all as read', async () => {
    vi.mocked(profileApi.reminders).mockResolvedValue(page([activity()]));
    vi.mocked(profileApi.markReminderRead).mockResolvedValue({notification: activity({isRead: true}), unreadCount: 0});
    vi.mocked(profileApi.markAllRemindersRead).mockResolvedValue({unreadCount: 0});
    const user = userEvent.setup();
    render();

    await user.click(await screen.findByRole('button', {name: t('profile.reminders.markRead')}));
    expect(profileApi.markReminderRead).toHaveBeenCalledWith('a1');
    await user.click(await screen.findByRole('button', {name: t('profile.reminders.markAllRead')}));
    expect(profileApi.markAllRemindersRead).toHaveBeenCalled();
  });

  it('shows only the unread ones when asked, and says when there are none', async () => {
    vi.mocked(profileApi.reminders).mockImplementation(async (_page, _limit, unread) => page(unread ? [] : [activity({isRead: true})]));
    const user = userEvent.setup();
    render();
    await screen.findByText(t('profile.activity.post_comment.title', {name: 'Lan Anh'}));

    const toggle = screen.getByRole('button', {name: t('profile.reminders.unreadOnly')});
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await user.click(toggle);

    expect(await screen.findByText(t('profile.reminders.emptyUnread'))).toBeInTheDocument();
    expect(profileApi.reminders).toHaveBeenLastCalledWith(1, 20, true);
    expect(screen.getByRole('button', {name: t('profile.reminders.unreadOnly')})).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', {name: t('profile.reminders.unreadOnly')}));
    await waitFor(() => expect(profileApi.reminders).toHaveBeenLastCalledWith(1, 20, false));
  });

  it('shows the empty state and an error state', async () => {
    const view = render();
    expect(await screen.findByText(t('profile.reminders.empty'))).toBeInTheDocument();
    view.unmount();

    vi.mocked(profileApi.reminders).mockRejectedValue(new Error('boom'));
    render();
    expect(await screen.findByText(t('profile.reminders.loadFailed'))).toBeInTheDocument();
  });

  it('deletes one through the app dialog, never window.confirm', async () => {
    const confirm = vi.spyOn(window, 'confirm');
    vi.mocked(profileApi.reminders).mockResolvedValue(page([activity()]));
    vi.mocked(profileApi.deleteReminder).mockResolvedValue({unreadCount: 0});
    const user = userEvent.setup();
    render();

    await user.click(await screen.findByRole('button', {name: t('profile.reminders.delete')}));
    expect(profileApi.deleteReminder).toHaveBeenCalledWith('a1');
    expect(confirm).not.toHaveBeenCalled();
  });
});
