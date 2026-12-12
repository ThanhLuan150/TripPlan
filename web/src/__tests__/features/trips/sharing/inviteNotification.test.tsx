// TRIP-001: the notification sent when the owner invites somebody to a trip.
import {screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {profileApi} from '@/features/profile/api/profileApi';
import NotificationsPage from '@/features/profile/pages/NotificationsPage';
import {notificationPath, reminderMessage, type ReminderNotification} from '@/features/profile/reminders';
import {currentPath, renderWithProviders, t} from '../../../utils/render';

vi.mock('@/features/profile/api/profileApi');

const invite = (extra: Partial<ReminderNotification> = {}): ReminderNotification => ({
  id: 'i1',
  type: 'trip_invite',
  tripId: 'trip9',
  tripDayId: null,
  actor: {id: 'o1', fullname: 'Lan Anh', image: ''},
  data: {tripName: 'Đà Lạt 3N2Đ', role: 'edit'},
  isRead: false,
  createdAt: '2026-12-17T01:00:00.000Z',
  readAt: null,
  ...extra,
});
const page = (items: ReminderNotification[]) => ({items, page: 1, limit: 20, total: items.length, unreadCount: items.length});

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(profileApi.notifications).mockResolvedValue([]);
  vi.mocked(profileApi.reminderUnread).mockResolvedValue(0);
  vi.mocked(profileApi.reminders).mockResolvedValue(page([]));
});

describe('trip invitation notification', () => {
  it('names the person, the trip and the role you were given', () => {
    expect(reminderMessage(t, invite(), (iso: string) => iso)).toEqual({
      title: t('profile.activity.trip_invite.title', {name: 'Lan Anh', trip: 'Đà Lạt 3N2Đ'}),
      body: t('trips.members.invitedAs.edit'),
    });
    expect(reminderMessage(t, invite({data: {tripName: 'X', role: 'view'}, actor: null}), (iso: string) => iso)).toEqual({
      title: t('profile.activity.trip_invite.title', {name: t('profile.activity.someone'), trip: 'X'}),
      body: t('trips.members.invitedAs.view'),
    });
  });

  it('opens the invitations to answer (the person is not a member yet)', () => {
    expect(notificationPath(invite())).toBe('/invitations');
    expect(notificationPath(invite({tripId: null}))).toBe('/invitations');
  });

  it('shows in the notification center and opens the invitations tab', async () => {
    vi.mocked(profileApi.reminders).mockResolvedValue(page([invite()]));
    vi.mocked(profileApi.markReminderRead).mockResolvedValue({notification: invite({isRead: true}), unreadCount: 0});
    const user = userEvent.setup();
    renderWithProviders(<NotificationsPage />, {route: '/notification'});

    await user.click(await screen.findByText(t('profile.activity.trip_invite.title', {name: 'Lan Anh', trip: 'Đà Lạt 3N2Đ'})));

    expect(profileApi.markReminderRead).toHaveBeenCalledWith('i1');
    expect(await currentPath()).toBe('/invitations');
  });
});

describe('answers to an invitation (told to the owner)', () => {
  const answer = (type: 'trip_invite_accepted' | 'trip_invite_declined', extra: Partial<ReminderNotification> = {}) =>
    invite({type, actor: {id: 'm1', fullname: 'Minh Khoa', image: ''}, ...extra});

  it.each(['trip_invite_accepted', 'trip_invite_declined'] as const)('%s names the person, the trip and the role', type => {
    expect(reminderMessage(t, answer(type), (iso: string) => iso)).toEqual({
      title: t(`profile.activity.${type}.title`, {name: 'Minh Khoa', trip: 'Đà Lạt 3N2Đ'}),
      body: t('trips.members.role.edit'),
    });
    expect(reminderMessage(t, answer(type, {actor: null, data: {tripName: 'X', role: 'view'}}), (iso: string) => iso)).toEqual({
      title: t(`profile.activity.${type}.title`, {name: t('profile.activity.someone'), trip: 'X'}),
      body: t('trips.members.role.view'),
    });
  });

  it.each(['trip_invite_accepted', 'trip_invite_declined'] as const)('%s opens the trip', type => {
    expect(notificationPath(answer(type))).toBe('/assistant/trips/trip9');
    expect(notificationPath(answer(type, {tripId: null}))).toBeNull();
  });
});
