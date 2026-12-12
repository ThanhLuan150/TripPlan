import {Switch, TouchableOpacity} from 'react-native';
import i18n from '../src/i18n';
import {profileApi, reminderApi} from '../src/api';
import DropdownInput from '../src/components/DropdownInput';
import {subscribeAlert} from '../src/lib/alert';
import {
  COMMON_TIMEZONES,
  deviceTimezone,
  ReminderNotification,
  reminderMessage,
  TIME_OPTIONS,
  timezoneOptions,
} from '../src/lib/reminders';
import NotificationPreferences from '../src/screens/NotificationPreferences';
import Notifications from '../src/screens/Notifications';
import ReminderSettings from '../src/screens/ReminderSettings';
import {nav, resetNav} from './helpers/nav';
import {act, allText, flush, press, pressText, renderApp} from './helpers/render';

jest.mock('@react-navigation/native', () => require('./helpers/nav').navModule);
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  profileApi: {
    notifications: jest.fn(),
    notificationPreferences: jest.fn(),
    saveNotificationPreferences: jest.fn(),
  },
  reminderApi: {
    list: jest.fn(),
    unread: jest.fn(),
    markRead: jest.fn(),
    markUnread: jest.fn(),
    markAllRead: jest.fn(),
    remove: jest.fn(),
    clear: jest.fn(),
    settings: jest.fn(),
    saveSettings: jest.fn(),
  },
}));

const t = (key: string, options?: object) => (i18n.t as any)(key, options) as string;
const formatDate = (iso: string) => `<${iso}>`;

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

let alerts: any[] = [];
let off: () => void;
beforeEach(() => {
  jest.clearAllMocks();
  resetNav();
  alerts = [];
  off = subscribeAlert(a => alerts.push(a));
  (profileApi.notifications as jest.Mock).mockResolvedValue([]);
  (reminderApi.list as jest.Mock).mockResolvedValue(page([]));
});
afterEach(() => off());

describe('reminderMessage', () => {
  it('says how long until a trip starts: today, tomorrow or in n days', () => {
    const at = (daysBefore: number) =>
      reminderMessage(t, note({data: {...note().data, daysBefore}}), formatDate);
    expect(at(3).title).toBe(t('profile.reminders.tripStart.title'));
    expect(at(3).body).toContain('Đà Lạt 3N2Đ');
    expect(at(3).body).toContain('<2026-12-20>');
    expect(at(1).body).toBe(t('profile.reminders.tripStart.tomorrow', {tripName: 'Đà Lạt 3N2Đ', location: 'Đà Lạt'}));
    expect(at(0).body).toBe(t('profile.reminders.tripStart.today', {tripName: 'Đà Lạt 3N2Đ', location: 'Đà Lạt'}));
  });

  it('says how long until a trip ends', () => {
    const end = note({type: 'trip_end', data: {...note().data, daysBefore: 1}});
    expect(reminderMessage(t, end, formatDate).title).toBe(t('profile.reminders.tripEnd.title'));
    expect(reminderMessage(t, end, formatDate).body).toBe(t('profile.reminders.tripEnd.tomorrow', {tripName: 'Đà Lạt 3N2Đ', location: 'Đà Lạt'}));
    expect(reminderMessage(t, {...end, data: {...end.data, daysBefore: 4}}, formatDate).body).toContain('<2026-12-22>');
  });

  it("lists tomorrow's activities, or says there is none", () => {
    const daily = note({type: 'daily_itinerary', data: {tripName: 'Đà Lạt', dayNumber: 2, title: 'Chợ đêm', activities: ['Hồ Xuân Hương', 'Chợ Đà Lạt']}});
    const full = reminderMessage(t, daily, formatDate);
    expect(full.title).toBe(t('profile.reminders.daily.title', {tripName: 'Đà Lạt', location: ''}));
    expect(full.body).toContain('Hồ Xuân Hương, Chợ Đà Lạt');
    expect(reminderMessage(t, {...daily, data: {...daily.data, activities: []}}, formatDate).body).toContain(t('profile.reminders.daily.noActivities'));
  });

  it('fills in what a daily reminder lacks', () => {
    const bare = reminderMessage(t, note({type: 'daily_itinerary', data: {}}), formatDate);
    expect(bare.body).toContain(t('profile.reminders.daily.noActivities'));
    expect(reminderMessage(t, note({data: {tripName: 'A'}}), formatDate).body).toContain('A');
  });

  it('survives missing data and an unknown type', () => {
    expect(reminderMessage(t, note({data: undefined as never, type: 'trip_end'}), formatDate).body).toBeTruthy();
    expect(reminderMessage(t, note({type: null, data: {title: 'Hello'}}), formatDate)).toEqual({title: 'Hello', body: ''});
    expect(reminderMessage(t, note({type: null, data: {tripName: 'Trip'}}), formatDate).title).toBe('Trip');
    expect(reminderMessage(t, note({type: null, data: {}}), formatDate).title).toBe('');
  });
});

describe('time zone and time lists', () => {
  it('offers every half hour, the common zones, and the current and device zones', () => {
    expect(TIME_OPTIONS).toHaveLength(48);
    expect(TIME_OPTIONS[0]).toBe('00:00');
    expect(TIME_OPTIONS[17]).toBe('08:30');
    const zones = timezoneOptions('Europe/Rome');
    expect(zones[0]).toBe('Europe/Rome');
    expect(zones).toContain(deviceTimezone());
    expect(COMMON_TIMEZONES.every(z => zones.includes(z))).toBe(true);
    expect(new Set(zones).size).toBe(zones.length);
  });

  it('falls back to UTC when the device reports no zone', () => {
    const spy = jest.spyOn(Intl, 'DateTimeFormat').mockImplementation(
      () => ({resolvedOptions: () => ({timeZone: ''})}) as any,
    );
    expect(deviceTimezone()).toBe('UTC');
    spy.mockRestore();
  });

  it('falls back to UTC when the device zone is unknown', () => {
    const spy = jest.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => {
      throw new Error('no Intl');
    });
    expect(deviceTimezone()).toBe('UTC');
    spy.mockRestore();
  });
});

describe('Notifications - reminders', () => {
  const mount = async (items: ReminderNotification[], extra = {}) => {
    (reminderApi.list as jest.Mock).mockResolvedValue(page(items, extra));
    const tree = renderApp(<Notifications />);
    await flush();
    return tree;
  };

  it('lists the reminders with their text, the unread count and the announcements', async () => {
    (profileApi.notifications as jest.Mock).mockResolvedValue([{id: 'a1', title: 'Bảo trì', message: 'Tối nay'}]);
    const tree = await mount([
      note(),
      note({id: 'n2', type: 'daily_itinerary', isRead: true, data: {tripName: 'Hà Giang', dayNumber: 1, title: 'Đồng Văn', activities: ['Cột cờ Lũng Cú']}}),
    ]);

    const text = allText(tree);
    expect(text).toContain(t('profile.reminders.tripStart.title'));
    expect(text).toContain(t('profile.reminders.daily.title', {tripName: 'Hà Giang', location: ''}));
    expect(text).toContain('Cột cờ Lũng Cú');
    expect(text).toContain(t('home.unread', {count: 1}));
    expect(text).toContain('Bảo trì');
    expect(reminderApi.list).toHaveBeenCalledWith(1, 20, false);
  });

  it('links to the reminder settings', async () => {
    const tree = await mount([]);
    pressText(tree, t('profile.reminders.settingsLink'));
    expect(nav.navigate).toHaveBeenCalledWith('ReminderSettings');
  });

  it('says when there are none, and when they cannot be loaded', async () => {
    const empty = await mount([]);
    expect(allText(empty)).toContain(t('profile.reminders.empty'));
    expect(allText(empty)).not.toContain(t('profile.reminders.deleteAll'));

    (reminderApi.list as jest.Mock).mockRejectedValue(new Error('x'));
    const failed = renderApp(<Notifications />);
    await flush();
    expect(allText(failed)).toContain(t('profile.reminders.loadFailed'));
  });

  it('reads a reminder and opens its trip when tapped', async () => {
    (reminderApi.markRead as jest.Mock).mockResolvedValue({notification: note({isRead: true}), unreadCount: 0});
    const tree = await mount([note()]);

    const card = tree.root.findAllByType(TouchableOpacity).find(n => n.props.accessibilityLabel === t('profile.reminders.tripStart.title'))!;
    press(card);
    await flush();

    expect(reminderApi.markRead).toHaveBeenCalled();
    expect((reminderApi.markRead as jest.Mock).mock.calls[0][0]).toBe('n1');
    expect(nav.navigate).toHaveBeenCalledWith('TripDetail', {id: 'trip1'});
  });

  it('opens the day of a daily reminder', async () => {
    (reminderApi.markRead as jest.Mock).mockResolvedValue({});
    const tree = await mount([note({type: 'daily_itinerary', tripDayId: 'day2', data: {tripName: 'X', dayNumber: 2, title: 'T', activities: []}})]);
    const card = tree.root.findAllByType(TouchableOpacity).find(n => n.props.accessibilityLabel === t('profile.reminders.daily.title', {tripName: 'X', location: ''}))!;
    press(card);
    await flush();
    expect(nav.navigate).toHaveBeenCalledWith('TripDetail', {id: 'trip1', dayId: 'day2'});
  });

  it('does not read a read reminder again, and does not navigate without a trip', async () => {
    const tree = await mount([note({isRead: true}), note({id: 'n2', tripId: null, isRead: true})]);
    const cards = tree.root.findAllByType(TouchableOpacity).filter(n => n.props.accessibilityLabel === t('profile.reminders.tripStart.title'));
    press(cards[0]);
    press(cards[1]);
    await flush();

    expect(reminderApi.markRead).not.toHaveBeenCalled();
    expect(nav.navigate).toHaveBeenCalledTimes(1);
  });

  it('marks one as read and as unread, and all as read', async () => {
    (reminderApi.markRead as jest.Mock).mockResolvedValue({});
    (reminderApi.markUnread as jest.Mock).mockResolvedValue({});
    (reminderApi.markAllRead as jest.Mock).mockResolvedValue({unreadCount: 0});
    const tree = await mount([note(), note({id: 'n2', isRead: true})]);

    pressText(tree, t('profile.reminders.markRead'));
    pressText(tree, t('profile.reminders.markUnread'));
    pressText(tree, t('profile.reminders.markAllRead'));
    await flush();

    expect((reminderApi.markRead as jest.Mock).mock.calls[0][0]).toBe('n1');
    expect((reminderApi.markUnread as jest.Mock).mock.calls[0][0]).toBe('n2');
    expect(reminderApi.markAllRead).toHaveBeenCalledTimes(1);
  });

  it('deletes one reminder and says so, or tells when it fails', async () => {
    (reminderApi.remove as jest.Mock).mockResolvedValueOnce({unreadCount: 0}).mockRejectedValueOnce(new Error('x'));
    const tree = await mount([note()]);
    const trash = () => tree.root.findAllByType(TouchableOpacity).find(n => n.props.accessibilityLabel === t('profile.reminders.delete'))!;

    press(trash());
    await flush();
    expect((reminderApi.remove as jest.Mock).mock.calls[0][0]).toBe('n1');
    expect(alerts.at(-1)).toMatchObject({type: 'success', message: t('profile.reminders.deleted')});

    press(trash());
    await flush();
    expect(alerts.at(-1)).toMatchObject({type: 'error', message: t('profile.reminders.actionFailed')});
  });

  it('deletes them all only after the app confirmation (never a native dialog)', async () => {
    (reminderApi.clear as jest.Mock).mockResolvedValue({unreadCount: 0});
    const tree = await mount([note()]);

    pressText(tree, t('profile.reminders.deleteAll'));
    expect(reminderApi.clear).not.toHaveBeenCalled();
    expect(alerts.at(-1)).toMatchObject({type: 'confirm', destructive: true, title: t('profile.reminders.deleteAllTitle')});

    await act(async () => alerts.at(-1).onConfirm());
    await flush();
    expect(reminderApi.clear).toHaveBeenCalledTimes(1);
    expect(alerts.at(-1)).toMatchObject({type: 'success', message: t('profile.reminders.allDeleted')});
  });

  it('shows more when the history is longer than the page', async () => {
    const tree = await mount([note()], {total: 45});
    pressText(tree, t('profile.reminders.loadMore'));
    await flush();
    expect(reminderApi.list).toHaveBeenCalledWith(1, 40, false);
  });
});

describe('NotificationPreferences - reminder link', () => {
  it('opens the reminder settings', async () => {
    (profileApi.notificationPreferences as jest.Mock).mockResolvedValue({preferences: {updates: true, tips: true, promotions: true}, mandatory: ['system']});
    const tree = renderApp(<NotificationPreferences />);
    await flush();
    pressText(tree, t('profile.reminderSettings.link'));
    expect(nav.navigate).toHaveBeenCalledWith('ReminderSettings');
  });
});

describe('ReminderSettings screen', () => {
  const settings = (extra: object = {}) => ({
    timezone: 'Asia/Ho_Chi_Minh',
    tripTime: '08:00',
    tripStart: {enabled: true, daysBefore: 3},
    tripEnd: {enabled: true, daysBefore: 1},
    daily: {enabled: true, time: '20:00'},
    ...extra,
  });
  const state = (extra: object = {}, configured = true) => ({settings: settings(extra), configured, maxDaysBefore: 14});
  const saved = (extra: object = {}) => ({message: 'ok', ...state(extra)});
  const mount = async (data: any = state()) => {
    (reminderApi.settings as jest.Mock).mockResolvedValue(data);
    const tree = renderApp(<ReminderSettings />);
    await flush();
    return tree;
  };
  type Tree = Awaited<ReturnType<typeof mount>>;
  const switchOf = (tree: Tree, key: string) =>
    tree.root.findAllByType(Switch).find(s => s.props.accessibilityLabel === t(`profile.reminderSettings.${key}.title`))!;
  const dropdown = (tree: Tree, placeholder: string) =>
    tree.root.findAllByType(DropdownInput).find(d => d.props.placeholder === placeholder)!;

  it('shows every reminder on by default, with its days before and times', async () => {
    const tree = await mount();
    for (const key of ['tripStart', 'tripEnd', 'daily']) {
      expect(switchOf(tree, key).props.value).toBe(true);
    }
    expect(tree.root.findAllByType(DropdownInput).map(d => d.props.value)).toEqual([
      t('profile.reminderSettings.daysOption', {count: 3}),
      t('profile.reminderSettings.daysOption', {count: 1}),
      '20:00',
      '08:00',
      'Asia/Ho_Chi_Minh',
    ]);
    expect(allText(tree)).toContain(t('profile.reminderSettings.pushNote'));
  });

  it.each(['tripStart', 'tripEnd', 'daily'])('turns %s off and back on, saving only that switch', async key => {
    (reminderApi.saveSettings as jest.Mock)
      .mockResolvedValueOnce(saved({[key]: {...(settings() as any)[key], enabled: false}}))
      .mockResolvedValueOnce(saved());
    const tree = await mount();

    await act(async () => switchOf(tree, key).props.onValueChange(false));
    await flush();
    expect(reminderApi.saveSettings).toHaveBeenLastCalledWith({[key]: {enabled: false}});
    expect(switchOf(tree, key).props.value).toBe(false);
    expect(alerts.at(-1)).toMatchObject({type: 'success', message: t('profile.reminderSettings.saved')});

    await act(async () => switchOf(tree, key).props.onValueChange(true));
    await flush();
    expect(reminderApi.saveSettings).toHaveBeenLastCalledWith({[key]: {enabled: true}});
    expect(switchOf(tree, key).props.value).toBe(true);
  });

  it('hides the options of a reminder that is off', async () => {
    const tree = await mount(state({tripStart: {enabled: false, daysBefore: 3}, daily: {enabled: false, time: '20:00'}}));
    expect(tree.root.findAllByType(DropdownInput).map(d => d.props.placeholder)).toEqual([
      t('profile.reminderSettings.daysBefore'),
      t('profile.reminderSettings.tripTime'),
      t('profile.reminderSettings.timezone'),
    ]);
  });

  it('chooses the days before, the times and the time zone with the app dropdown (no native picker)', async () => {
    (reminderApi.saveSettings as jest.Mock).mockResolvedValue(saved());
    const tree = await mount();
    const days = () => tree.root.findAllByType(DropdownInput).filter(d => d.props.placeholder === t('profile.reminderSettings.daysBefore'));

    // opens and closes
    act(() => days()[0].props.onToggle());
    expect(days()[0].props.open).toBe(true);
    expect(days()[0].props.options).toHaveLength(15);
    expect(days()[0].props.options[0]).toBe(t('profile.reminderSettings.onTheDay'));
    act(() => days()[0].props.onToggle());
    expect(days()[0].props.open).toBe(false);

    await act(async () => days()[0].props.onPick(t('profile.reminderSettings.daysOption', {count: 7})));
    expect(reminderApi.saveSettings).toHaveBeenLastCalledWith({tripStart: {daysBefore: 7}});
    await act(async () => days()[1].props.onPick(t('profile.reminderSettings.onTheDay')));
    expect(reminderApi.saveSettings).toHaveBeenLastCalledWith({tripEnd: {daysBefore: 0}});
    await act(async () => dropdown(tree, t('profile.reminderSettings.dailyTime')).props.onPick('21:30'));
    expect(reminderApi.saveSettings).toHaveBeenLastCalledWith({daily: {time: '21:30'}});
    await act(async () => dropdown(tree, t('profile.reminderSettings.tripTime')).props.onPick('06:00'));
    expect(reminderApi.saveSettings).toHaveBeenLastCalledWith({tripTime: '06:00'});
    await act(async () => dropdown(tree, t('profile.reminderSettings.timezone')).props.onPick('Asia/Tokyo'));
    expect(reminderApi.saveSettings).toHaveBeenLastCalledWith({timezone: 'Asia/Tokyo'});
    await flush();
  });

  it('goes back from the settings, and opens and closes each dropdown', async () => {
    const tree = await mount();
    press(tree.root.findAllByType(TouchableOpacity)[0]);
    expect(nav.goBack).toHaveBeenCalled();
    for (const placeholder of [t('profile.reminderSettings.dailyTime'), t('profile.reminderSettings.tripTime'), t('profile.reminderSettings.timezone')]) {
      act(() => dropdown(tree, placeholder).props.onToggle());
      expect(dropdown(tree, placeholder).props.open).toBe(true);
      act(() => dropdown(tree, placeholder).props.onToggle());
      expect(dropdown(tree, placeholder).props.open).toBe(false);
    }
  });

  it('shows the time zone of this device until the settings are saved once, and stores it with the first change', async () => {
    (reminderApi.saveSettings as jest.Mock).mockResolvedValue(saved());
    const tree = await mount(state({timezone: 'Asia/Ho_Chi_Minh'}, false));

    expect(dropdown(tree, t('profile.reminderSettings.timezone')).props.value).toBe(deviceTimezone());
    await act(async () => switchOf(tree, 'daily').props.onValueChange(false));
    expect(reminderApi.saveSettings).toHaveBeenLastCalledWith({timezone: deviceTimezone(), daily: {enabled: false}});
    await flush();
  });

  it('puts the switch back and shows an error when saving fails', async () => {
    (reminderApi.saveSettings as jest.Mock).mockRejectedValue(new Error('boom'));
    const tree = await mount();

    await act(async () => switchOf(tree, 'tripEnd').props.onValueChange(false));
    await flush();

    expect(switchOf(tree, 'tripEnd').props.value).toBe(true);
    expect(alerts.at(-1)).toMatchObject({type: 'error'});
  });

  it('says when the settings cannot be loaded', async () => {
    (reminderApi.settings as jest.Mock).mockRejectedValue(new Error('x'));
    const tree = renderApp(<ReminderSettings />);
    await flush();
    expect(allText(tree)).toContain(t('profile.reminderSettings.loadFailed'));
    expect(tree.root.findAllByType(Switch)).toHaveLength(0);
  });
});
