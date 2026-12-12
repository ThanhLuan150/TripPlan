import {callsTo, expectCall, mockApi, signIn, t, visit} from '../../support/helpers';

// NOTIFICATION-001: schedule reminders in the notification center and their settings
const note = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  type: 'trip_start',
  tripId: 'trip1',
  tripDayId: null,
  data: {tripName: 'Đà Lạt 3N2Đ', location: 'Đà Lạt', startDate: '2026-12-20', endDate: '2026-12-22', daysBefore: 3},
  isRead: false,
  createdAt: '2026-12-17T01:00:00.000Z',
  readAt: null,
  ...extra,
});
const page = (items: unknown[], unreadCount = items.length) => ({items, page: 1, limit: 20, total: items.length, unreadCount});

const settings = {
  settings: {
    timezone: 'Asia/Ho_Chi_Minh',
    tripTime: '08:00',
    tripStart: {enabled: true, daysBefore: 3},
    tripEnd: {enabled: true, daysBefore: 1},
    daily: {enabled: true, time: '20:00'},
  },
  configured: true,
  maxDaysBefore: 14,
};

describe('reminders in the notification center', () => {
  beforeEach(() => {
    signIn();
  });

  it('lists the reminders with their text and the unread ones marked', () => {
    mockApi({
      'GET /announcements': [],
      'GET /notifications': page([
        note('n1'),
        note('n2', {type: 'daily_itinerary', isRead: true, data: {tripName: 'Hà Giang', dayNumber: 2, title: 'Đồng Văn', activities: ['Cột cờ Lũng Cú', 'Phố cổ Đồng Văn']}}),
      ], 1),
    });
    visit('/notification');

    cy.findByText(t('profile.reminders.tripStart.title')).should('be.visible');
    cy.findByText(t('profile.reminders.daily.title', {tripName: 'Hà Giang'})).should('be.visible');
    cy.contains('Cột cờ Lũng Cú, Phố cổ Đồng Văn').should('be.visible');
    cy.findAllByRole('article').first().should('have.attr', 'data-unread', 'true');
    cy.findAllByRole('article').last().should('have.attr', 'data-unread', 'false');
  });

  it('reads a reminder and opens its trip when tapped', () => {
    const calls = mockApi({
      'GET /announcements': [],
      'GET /notifications': page([note('n1')]),
      'PATCH /notifications/n1/read': {notification: note('n1', {isRead: true}), unreadCount: 0},
    });
    visit('/notification');

    cy.findByText(t('profile.reminders.tripStart.title')).click();

    expectCall(calls, 'PATCH', '/notifications/n1/read');
    cy.location('pathname').should('eq', '/assistant/trips/trip1');
  });

  it('marks one as unread, and all as read', () => {
    const calls = mockApi({
      'GET /announcements': [],
      'GET /notifications': page([note('n1', {isRead: true}), note('n2')], 1),
      'PATCH /notifications/n1/unread': {notification: note('n1'), unreadCount: 2},
      'POST /notifications/read-all': {unreadCount: 0},
    });
    visit('/notification');

    cy.findByRole('button', {name: t('profile.reminders.markUnread')}).click();
    expectCall(calls, 'PATCH', '/notifications/n1/unread');
    cy.findByRole('button', {name: t('profile.reminders.markAllRead')}).click();
    expectCall(calls, 'POST', '/notifications/read-all');
  });

  it('deletes one reminder', () => {
    const calls = mockApi({
      'GET /announcements': [],
      'GET /notifications': page([note('n1')]),
      'DELETE /notifications/n1': {message: 'Notification deleted', unreadCount: 0},
    });
    visit('/notification');

    cy.findByRole('button', {name: t('profile.reminders.delete')}).click();

    expectCall(calls, 'DELETE', '/notifications/n1');
    cy.findByText(t('profile.reminders.deleted')).should('be.visible');
  });

  it('deletes them all only after the confirmation, with the app dialog and not a browser one', () => {
    const calls = mockApi({
      'GET /announcements': [],
      'GET /notifications': page([note('n1'), note('n2')]),
      'DELETE /notifications': {message: 'All notifications deleted', unreadCount: 0},
    });
    visit('/notification');
    cy.window().then(win => cy.stub(win, 'confirm').as('confirm'));

    cy.findByRole('button', {name: t('profile.reminders.deleteAll')}).click();
    cy.findByRole('dialog').should('be.visible');
    cy.findByRole('button', {name: t('common.cancel')}).click();
    cy.then(() => expect(callsTo(calls, 'DELETE', '/notifications')).to.have.length(0));

    cy.findByRole('button', {name: t('profile.reminders.deleteAll')}).click();
    cy.findByRole('dialog').within(() => cy.findByRole('button', {name: t('profile.reminders.deleteAll')}).click());
    expectCall(calls, 'DELETE', '/notifications');
    cy.get('@confirm').should('not.have.been.called');
  });

  it('says when there are none, and links to the reminder settings', () => {
    mockApi({'GET /announcements': [], 'GET /notifications': page([]), 'GET /notifications/reminder-settings': settings});
    visit('/notification');

    cy.findByText(t('profile.reminders.empty')).should('be.visible');
    cy.findByRole('link', {name: t('profile.reminders.settingsLink')}).click();
    cy.location('pathname').should('eq', '/profile/reminder-settings');
  });

  it('badges the unread reminders on the bell of the home page', () => {
    mockApi({'GET /notifications/unread-count': {unreadCount: 4}, 'GET /announcements': []});
    visit('/home');

    cy.findByLabelText(t('home.unread', {count: 4})).should('contain.text', '4');
  });
});

describe('reminder settings', () => {
  beforeEach(() => {
    signIn();
  });

  const switchOf = (key: string) => cy.findByRole('switch', {name: t(`profile.reminderSettings.${key}.title`)});

  it('shows every reminder on by default', () => {
    mockApi({'GET /notifications/reminder-settings': settings});
    visit('/profile/reminder-settings');

    for (const key of ['tripStart', 'tripEnd', 'daily']) {
      switchOf(key).should('have.attr', 'aria-checked', 'true');
    }
    cy.findByRole('button', {name: t('profile.reminderSettings.timezone')}).should('contain.text', 'Asia/Ho Chi Minh');
  });

  it('turns a reminder off and saves only that switch', () => {
    const calls = mockApi({
      'GET /notifications/reminder-settings': settings,
      'PUT /notifications/reminder-settings': {message: 'ok', ...settings, settings: {...settings.settings, daily: {enabled: false, time: '20:00'}}},
    });
    visit('/profile/reminder-settings');

    switchOf('daily').click();

    switchOf('daily').should('have.attr', 'aria-checked', 'false');
    cy.findByText(t('profile.reminderSettings.saved')).should('be.visible');
    expectCall(calls, 'PUT', '/notifications/reminder-settings').its('body').should('deep.eq', {daily: {enabled: false}});
  });

  it('chooses the days before and the time with the app dropdowns', () => {
    const calls = mockApi({
      'GET /notifications/reminder-settings': settings,
      'PUT /notifications/reminder-settings': {message: 'ok', ...settings},
    });
    visit('/profile/reminder-settings');
    cy.get('select').should('not.exist');

    const daysLabel = `${t('profile.reminderSettings.tripStart.title')}: ${t('profile.reminderSettings.daysBefore')}`;
    cy.findByRole('button', {name: daysLabel}).click();
    cy.findByRole('listbox', {name: daysLabel}).within(() => cy.findByRole('button', {name: t('profile.reminderSettings.daysOption', {count: 7})}).click());
    expectCall(calls, 'PUT', '/notifications/reminder-settings').its('body').should('deep.eq', {tripStart: {daysBefore: 7}});

    cy.findByRole('button', {name: t('profile.reminderSettings.dailyTime')}).click();
    cy.findByRole('listbox', {name: t('profile.reminderSettings.dailyTime')}).within(() => cy.findByRole('button', {name: '21:30'}).click());
    expectCall(calls, 'PUT', '/notifications/reminder-settings', 2).its('body').should('deep.eq', {daily: {time: '21:30'}});
  });

  it('puts the switch back when the server refuses', () => {
    mockApi({
      'GET /notifications/reminder-settings': settings,
      'PUT /notifications/reminder-settings': () => ({__reply: true, status: 500, body: {message: 'boom'}}),
    });
    visit('/profile/reminder-settings');

    switchOf('tripEnd').click();

    cy.findByText(t('profile.reminderSettings.saveFailed')).should('be.visible');
    switchOf('tripEnd').should('have.attr', 'aria-checked', 'true');
  });

  it('is reachable from the notification settings', () => {
    mockApi({'GET /user/notification-preferences': {preferences: {updates: true, tips: true, promotions: true, likes: true, comments: true, replies: true, follows: true, mentions: true, interactions: true}, mandatory: ['system']}, 'GET /notifications/reminder-settings': settings});
    visit('/profile/notification-preferences');

    cy.findByRole('link', {name: t('profile.reminderSettings.link')}).click();

    cy.location('pathname').should('eq', '/profile/reminder-settings');
  });
});
