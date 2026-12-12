import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {profileApi} from '@/features/profile/api/profileApi';
import NotificationsPage from '@/features/profile/pages/NotificationsPage';
import ReminderSettingsPage from '@/features/profile/pages/ReminderSettingsPage';
import {
  COMMON_TIMEZONES,
  deviceTimezone,
  reminderMessage,
  TIME_OPTIONS,
  timezoneOptions,
  type ReminderNotification,
  type ReminderSettings,
} from '@/features/profile/reminders';
import {currentPath, currentSearch, httpError, networkError, renderWithProviders, t} from '../../utils/render';

vi.mock('@/features/profile/api/profileApi');

const note = (extra: Partial<ReminderNotification> = {}): ReminderNotification => ({
  id: 'n1',
  type: 'trip_start',
  tripId: 'trip1',
  tripDayId: null,
  data: {tripName: 'Đà Lạt 3N2Đ', location: 'Đà Lạt', startDate: '2026-12-20', endDate: '2026-12-22', daysBefore: 3},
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
const formatDate = (iso: string) => `<${iso}>`;

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(profileApi.notifications).mockResolvedValue([]);
  vi.mocked(profileApi.reminderUnread).mockResolvedValue(0);
  vi.mocked(profileApi.reminders).mockResolvedValue(page([]));
});

describe('reminderMessage', () => {
  it('says how long until a trip starts, today, tomorrow or in n days', () => {
    const at = (daysBefore: number) => reminderMessage(t, note({data: {...note().data, daysBefore}}), formatDate);

    expect(at(3).title).toBe(t('profile.reminders.tripStart.title'));
    expect(at(3).body).toContain('Đà Lạt 3N2Đ');
    expect(at(3).body).toContain('3');
    expect(at(3).body).toContain('<2026-12-20>');
    expect(at(1).body).toBe(t('profile.reminders.tripStart.tomorrow', {tripName: 'Đà Lạt 3N2Đ', location: 'Đà Lạt'}));
    expect(at(0).body).toBe(t('profile.reminders.tripStart.today', {tripName: 'Đà Lạt 3N2Đ', location: 'Đà Lạt'}));
  });

  it('says how long until a trip ends', () => {
    const end = note({type: 'trip_end', data: {...note().data, daysBefore: 1}});
    expect(reminderMessage(t, end, formatDate)).toEqual({
      title: t('profile.reminders.tripEnd.title'),
      body: t('profile.reminders.tripEnd.tomorrow', {tripName: 'Đà Lạt 3N2Đ', location: 'Đà Lạt'}),
    });
    expect(reminderMessage(t, {...end, data: {...end.data, daysBefore: 4}}, formatDate).body).toContain('<2026-12-22>');
  });

  it("lists tomorrow's activities, or says there is none", () => {
    const daily = note({type: 'daily_itinerary', data: {tripName: 'Đà Lạt', dayNumber: 2, title: 'Chợ đêm', activities: ['Hồ Xuân Hương', 'Chợ Đà Lạt']}});
    const full = reminderMessage(t, daily, formatDate);
    expect(full.title).toBe(t('profile.reminders.daily.title', {tripName: 'Đà Lạt'}));
    expect(full.body).toContain('Chợ đêm');
    expect(full.body).toContain('Hồ Xuân Hương, Chợ Đà Lạt');

    const empty = reminderMessage(t, {...daily, data: {...daily.data, activities: []}}, formatDate);
    expect(empty.body).toContain(t('profile.reminders.daily.noActivities'));
  });

  it('survives missing data and an unknown type', () => {
    expect(reminderMessage(t, note({data: undefined as never, type: 'trip_end'}), formatDate).body).toBeTruthy();
    expect(reminderMessage(t, note({type: null, data: {title: 'Hello'}}), formatDate)).toEqual({title: 'Hello', body: ''});
    expect(reminderMessage(t, note({type: null, data: {tripName: 'Trip'}}), formatDate).title).toBe('Trip');
    expect(reminderMessage(t, note({type: null, data: {}}), formatDate).title).toBe('');
  });
});

describe('time zone and time lists', () => {
  it('offers every half hour, the common zones, and always the current and the device zone', () => {
    expect(TIME_OPTIONS).toHaveLength(48);
    expect(TIME_OPTIONS[0]).toBe('00:00');
    expect(TIME_OPTIONS[17]).toBe('08:30');
    expect(TIME_OPTIONS.at(-1)).toBe('23:30');

    const zones = timezoneOptions('Europe/Rome');
    expect(zones[0]).toBe('Europe/Rome');
    expect(zones).toContain(deviceTimezone());
    expect(COMMON_TIMEZONES.every(z => zones.includes(z))).toBe(true);
    expect(new Set(zones).size).toBe(zones.length);
  });

  it('falls back to UTC when the device zone is unknown', () => {
    const spy = vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => {
      throw new Error('no Intl');
    });
    expect(deviceTimezone()).toBe('UTC');
    spy.mockRestore();
  });
});

describe('NotificationsPage - reminders', () => {
  const render = () => renderWithProviders(<NotificationsPage />, {route: '/notification'});

  it('lists the reminders newest first, with the unread ones marked', async () => {
    vi.mocked(profileApi.reminders).mockResolvedValue(
      page([note(), note({id: 'n2', type: 'daily_itinerary', isRead: true, data: {tripName: 'Hà Giang', dayNumber: 1, title: 'Đồng Văn', activities: ['Cột cờ Lũng Cú']}})]),
    );
    render();

    expect(await screen.findByText(t('profile.reminders.tripStart.title'))).toBeInTheDocument();
    expect(screen.getByText(t('profile.reminders.daily.title', {tripName: 'Hà Giang'}))).toBeInTheDocument();
    expect(screen.getByText(/Cột cờ Lũng Cú/)).toBeInTheDocument();
    const articles = screen.getAllByRole('article');
    expect(articles[0]).toHaveAttribute('data-unread', 'true');
    expect(articles[1]).toHaveAttribute('data-unread', 'false');
    expect(within(articles[0]).getByLabelText(t('profile.reminders.unreadLabel'))).toBeInTheDocument();
    expect(within(articles[1]).queryByLabelText(t('profile.reminders.unreadLabel'))).toBeNull();
  });

  it('shows the unread count and links to the reminder settings', async () => {
    vi.mocked(profileApi.reminders).mockResolvedValue(page([note(), note({id: 'n2'})]));
    const user = userEvent.setup();
    render();

    expect(await screen.findByText(t('home.unread', {count: 2}))).toBeInTheDocument();
    await user.click(screen.getByRole('link', {name: t('profile.reminders.settingsLink')}));
    expect(await currentPath()).toBe('/profile/reminder-settings');
  });

  it('says when there are no reminders, and when they cannot be loaded', async () => {
    const {unmount} = render();
    expect(await screen.findByText(t('profile.reminders.empty'))).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: t('profile.reminders.deleteAll')})).toBeNull();
    unmount();

    vi.mocked(profileApi.reminders).mockRejectedValue(httpError(500));
    render();
    expect(await screen.findByText(t('profile.reminders.loadFailed'))).toBeInTheDocument();
  });

  it('opens the trip when a reminder is tapped, and reads it', async () => {
    vi.mocked(profileApi.reminders).mockResolvedValue(page([note()]));
    vi.mocked(profileApi.markReminderRead).mockResolvedValue({notification: note({isRead: true}), unreadCount: 0});
    const user = userEvent.setup();
    render();

    await user.click(await screen.findByText(t('profile.reminders.tripStart.title')));

    expect(profileApi.markReminderRead).toHaveBeenCalledWith('n1');
    expect(await currentPath()).toBe('/assistant/trips/trip1');
  });

  it('opens the day of a daily reminder', async () => {
    vi.mocked(profileApi.reminders).mockResolvedValue(page([note({type: 'daily_itinerary', tripDayId: 'day2', data: {tripName: 'X', dayNumber: 2, title: 'T', activities: []}})]));
    vi.mocked(profileApi.markReminderRead).mockResolvedValue({notification: note({isRead: true}), unreadCount: 0});
    const user = userEvent.setup();
    render();

    await user.click(await screen.findByText(t('profile.reminders.daily.title', {tripName: 'X'})));

    expect(await currentPath()).toBe('/assistant/trips/trip1');
    expect(await currentSearch()).toBe('?day=day2');
  });

  it('does not mark a read reminder again when it is tapped', async () => {
    vi.mocked(profileApi.reminders).mockResolvedValue(page([note({isRead: true})]));
    const user = userEvent.setup();
    render();

    await user.click(await screen.findByText(t('profile.reminders.tripStart.title')));

    expect(profileApi.markReminderRead).not.toHaveBeenCalled();
    expect(await currentPath()).toBe('/assistant/trips/trip1');
  });

  it('marks one as read and as unread, then reloads the list and the badge', async () => {
    vi.mocked(profileApi.reminders).mockResolvedValueOnce(page([note()])).mockResolvedValue(page([note({isRead: true})]));
    vi.mocked(profileApi.markReminderRead).mockResolvedValue({notification: note({isRead: true}), unreadCount: 0});
    vi.mocked(profileApi.markReminderUnread).mockResolvedValue({notification: note(), unreadCount: 1});
    const user = userEvent.setup();
    render();

    await user.click(await screen.findByRole('button', {name: t('profile.reminders.markRead')}));
    expect(profileApi.markReminderRead).toHaveBeenCalledWith('n1');
    await user.click(await screen.findByRole('button', {name: t('profile.reminders.markUnread')}));
    expect(profileApi.markReminderUnread).toHaveBeenCalledWith('n1');
    await waitFor(() => expect(profileApi.reminderUnread).toHaveBeenCalled());
  });

  it('marks all as read', async () => {
    vi.mocked(profileApi.reminders).mockResolvedValue(page([note(), note({id: 'n2'})]));
    vi.mocked(profileApi.markAllRemindersRead).mockResolvedValue({unreadCount: 0});
    const user = userEvent.setup();
    render();

    await user.click(await screen.findByRole('button', {name: t('profile.reminders.markAllRead')}));

    expect(profileApi.markAllRemindersRead).toHaveBeenCalledOnce();
  });

  it('deletes one reminder and says so', async () => {
    vi.mocked(profileApi.reminders).mockResolvedValue(page([note()]));
    vi.mocked(profileApi.deleteReminder).mockResolvedValue({unreadCount: 0});
    const user = userEvent.setup();
    render();

    await user.click(await screen.findByRole('button', {name: t('profile.reminders.delete')}));

    expect(profileApi.deleteReminder).toHaveBeenCalledWith('n1');
    expect(await screen.findByText(t('profile.reminders.deleted'))).toBeInTheDocument();
  });

  it('deletes them all only after the confirmation (no browser dialog)', async () => {
    vi.mocked(profileApi.reminders).mockResolvedValue(page([note()]));
    vi.mocked(profileApi.clearReminders).mockResolvedValue({unreadCount: 0});
    const confirm = vi.spyOn(window, 'confirm');
    const user = userEvent.setup();
    render();

    await user.click(await screen.findByRole('button', {name: t('profile.reminders.deleteAll')}));
    const dialog = await screen.findByRole('dialog');
    expect(profileApi.clearReminders).not.toHaveBeenCalled();

    // cancel keeps them
    await user.click(within(dialog).getByRole('button', {name: t('common.cancel')}));
    expect(profileApi.clearReminders).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();

    await user.click(screen.getByRole('button', {name: t('profile.reminders.deleteAll')}));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', {name: t('profile.reminders.deleteAll')}));
    expect(profileApi.clearReminders).toHaveBeenCalledOnce();
    expect(await screen.findByText(t('profile.reminders.allDeleted'))).toBeInTheDocument();
    expect(confirm).not.toHaveBeenCalled();
  });

  it('tells when an action fails', async () => {
    vi.mocked(profileApi.reminders).mockResolvedValue(page([note()]));
    vi.mocked(profileApi.deleteReminder).mockRejectedValue(networkError());
    const user = userEvent.setup();
    render();

    await user.click(await screen.findByRole('button', {name: t('profile.reminders.delete')}));

    expect(await screen.findByText(t('profile.reminders.actionFailed'))).toBeInTheDocument();
  });

  it('shows more when the history is longer than the page', async () => {
    vi.mocked(profileApi.reminders).mockResolvedValue(page([note()], {total: 45}));
    const user = userEvent.setup();
    render();

    await user.click(await screen.findByRole('button', {name: t('profile.reminders.loadMore')}));

    await waitFor(() => expect(profileApi.reminders).toHaveBeenCalledWith(1, 40, false));
  });

  it('still shows the announcements of the admin', async () => {
    vi.mocked(profileApi.notifications).mockResolvedValue([{id: 'a1', name: 'Bảo trì', description: 'Tối nay'}]);
    render();
    expect(await screen.findByText('Bảo trì')).toBeInTheDocument();
  });
});

describe('ReminderSettingsPage', () => {
  const settings = (extra: Partial<ReminderSettings> = {}): ReminderSettings => ({
    timezone: 'Asia/Ho_Chi_Minh',
    tripTime: '08:00',
    tripStart: {enabled: true, daysBefore: 3},
    tripEnd: {enabled: true, daysBefore: 1},
    daily: {enabled: true, time: '20:00'},
    ...extra,
  });
  const state = (extra: Partial<ReminderSettings> = {}, configured = true) => ({settings: settings(extra), configured, maxDaysBefore: 14});
  const saved = (extra: Partial<ReminderSettings> = {}) => ({message: 'ok', ...state(extra)});
  const render = () => renderWithProviders(<ReminderSettingsPage />, {route: '/profile/reminder-settings'});
  const sw = (key: string) => screen.getByRole('switch', {name: t(`profile.reminderSettings.${key}.title`)});
  const pick = async (user: ReturnType<typeof userEvent.setup>, label: string, optionText: string) => {
    await user.click(screen.getByRole('button', {name: label}));
    await user.click(within(screen.getByRole('listbox', {name: label})).getByRole('button', {name: optionText}));
  };

  it('shows every reminder on by default, with its days before and times', async () => {
    vi.mocked(profileApi.reminderSettings).mockResolvedValue(state());
    render();

    await screen.findByRole('switch', {name: t('profile.reminderSettings.tripStart.title')});
    for (const key of ['tripStart', 'tripEnd', 'daily']) {
      expect(sw(key)).toHaveAttribute('aria-checked', 'true');
    }
    expect(screen.getByRole('button', {name: `${t('profile.reminderSettings.tripStart.title')}: ${t('profile.reminderSettings.daysBefore')}`})).toHaveTextContent(
      t('profile.reminderSettings.daysOption', {count: 3}),
    );
    expect(screen.getByRole('button', {name: t('profile.reminderSettings.dailyTime')})).toHaveTextContent('20:00');
    expect(screen.getByRole('button', {name: t('profile.reminderSettings.tripTime')})).toHaveTextContent('08:00');
    expect(screen.getByRole('button', {name: t('profile.reminderSettings.timezone')})).toHaveTextContent('Asia/Ho Chi Minh');
    expect(screen.getByText(t('profile.reminderSettings.pushNote'))).toBeInTheDocument();
  });

  it.each(['tripStart', 'tripEnd', 'daily'])('turns %s off and back on, saving only that switch', async key => {
    vi.mocked(profileApi.reminderSettings).mockResolvedValue(state());
    vi.mocked(profileApi.saveReminderSettings)
      .mockResolvedValueOnce(saved({[key]: {...settings()[key as 'tripStart'], enabled: false}}))
      .mockResolvedValueOnce(saved());
    const user = userEvent.setup();
    render();
    await screen.findByRole('switch', {name: t(`profile.reminderSettings.${key}.title`)});

    await user.click(sw(key));
    expect(profileApi.saveReminderSettings).toHaveBeenLastCalledWith({[key]: {enabled: false}});
    await waitFor(() => expect(sw(key)).toHaveAttribute('aria-checked', 'false'));
    expect(await screen.findByText(t('profile.reminderSettings.saved'))).toBeInTheDocument();

    await user.click(sw(key));
    expect(profileApi.saveReminderSettings).toHaveBeenLastCalledWith({[key]: {enabled: true}});
    await waitFor(() => expect(sw(key)).toHaveAttribute('aria-checked', 'true'));
  });

  it('hides the options of a reminder that is off', async () => {
    vi.mocked(profileApi.reminderSettings).mockResolvedValue(state({tripStart: {enabled: false, daysBefore: 3}, daily: {enabled: false, time: '20:00'}}));
    render();
    await screen.findByRole('switch', {name: t('profile.reminderSettings.tripStart.title')});

    expect(screen.queryByRole('button', {name: `${t('profile.reminderSettings.tripStart.title')}: ${t('profile.reminderSettings.daysBefore')}`})).toBeNull();
    expect(screen.queryByRole('button', {name: t('profile.reminderSettings.dailyTime')})).toBeNull();
    expect(screen.getByRole('button', {name: `${t('profile.reminderSettings.tripEnd.title')}: ${t('profile.reminderSettings.daysBefore')}`})).toBeInTheDocument();
  });

  it('changes how many days before, the times and the time zone with the app dropdown (no native select)', async () => {
    vi.mocked(profileApi.reminderSettings).mockResolvedValue(state());
    vi.mocked(profileApi.saveReminderSettings).mockResolvedValue(saved());
    const user = userEvent.setup();
    const {container} = render();
    await screen.findByRole('switch', {name: t('profile.reminderSettings.tripStart.title')});
    expect(container.querySelector('select')).toBeNull();

    await pick(user, `${t('profile.reminderSettings.tripStart.title')}: ${t('profile.reminderSettings.daysBefore')}`, t('profile.reminderSettings.daysOption', {count: 7}));
    expect(profileApi.saveReminderSettings).toHaveBeenLastCalledWith({tripStart: {daysBefore: 7}});

    await pick(user, `${t('profile.reminderSettings.tripEnd.title')}: ${t('profile.reminderSettings.daysBefore')}`, t('profile.reminderSettings.onTheDay'));
    expect(profileApi.saveReminderSettings).toHaveBeenLastCalledWith({tripEnd: {daysBefore: 0}});

    await pick(user, t('profile.reminderSettings.dailyTime'), '21:30');
    expect(profileApi.saveReminderSettings).toHaveBeenLastCalledWith({daily: {time: '21:30'}});

    await pick(user, t('profile.reminderSettings.tripTime'), '06:00');
    expect(profileApi.saveReminderSettings).toHaveBeenLastCalledWith({tripTime: '06:00'});

    await pick(user, t('profile.reminderSettings.timezone'), 'Asia/Tokyo');
    expect(profileApi.saveReminderSettings).toHaveBeenLastCalledWith({timezone: 'Asia/Tokyo'});
  });

  it('shows the time zone of this device until the settings are saved once, and stores it with the first change', async () => {
    vi.mocked(profileApi.reminderSettings).mockResolvedValue(state({timezone: 'Asia/Ho_Chi_Minh'}, false));
    vi.mocked(profileApi.saveReminderSettings).mockResolvedValue(saved());
    const user = userEvent.setup();
    render();
    await screen.findByRole('switch', {name: t('profile.reminderSettings.daily.title')});

    expect(screen.getByRole('button', {name: t('profile.reminderSettings.timezone')})).toHaveTextContent(deviceTimezone().replace(/_/g, ' '));
    await user.click(sw('daily'));
    expect(profileApi.saveReminderSettings).toHaveBeenLastCalledWith({timezone: deviceTimezone(), daily: {enabled: false}});
  });

  it('puts the switch back and says so when the server refuses', async () => {
    vi.mocked(profileApi.reminderSettings).mockResolvedValue(state());
    vi.mocked(profileApi.saveReminderSettings).mockRejectedValue(httpError(500));
    const user = userEvent.setup();
    render();
    await screen.findByRole('switch', {name: t('profile.reminderSettings.tripEnd.title')});

    await user.click(sw('tripEnd'));

    expect(await screen.findByText(t('profile.reminderSettings.saveFailed'))).toBeInTheDocument();
    await waitFor(() => expect(sw('tripEnd')).toHaveAttribute('aria-checked', 'true'));
  });

  it('says when the settings cannot be loaded', async () => {
    vi.mocked(profileApi.reminderSettings).mockRejectedValue(httpError(500));
    render();

    expect(await screen.findByText(t('profile.reminderSettings.loadFailed'))).toBeInTheDocument();
    expect(screen.queryByRole('switch')).toBeNull();
  });
});
