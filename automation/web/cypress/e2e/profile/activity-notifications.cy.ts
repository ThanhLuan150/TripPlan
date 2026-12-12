import {callsTo, expectCall, mockApi, reply, signIn, t, visit} from '../../support/helpers';

// COMMUNITY-010: community activity (likes, comments, replies, follows, mentions) in the notification center
const actor = {id: 'u2', fullname: 'Lan Anh', image: ''};
const note = (id: string, type: string, extra: Record<string, unknown> = {}) => ({
  id,
  type,
  tripId: 'post1',
  tripDayId: null,
  commentId: null,
  actor,
  data: {postTitle: 'Đà Lạt 3N2Đ'},
  isRead: false,
  createdAt: '2026-12-17T01:00:00.000Z',
  readAt: null,
  ...extra,
});
const page = (items: unknown[], unreadCount = items.length) => ({items, page: 1, limit: 20, total: items.length, unreadCount});
const title = (type: string) => t(`profile.activity.${type}.title`, {name: 'Lan Anh'});

describe('community activity in the notification center', () => {
  beforeEach(() => {
    signIn();
  });

  it('shows one item per kind of activity, with who did it, and marks the unread ones', () => {
    mockApi({
      'GET /announcements': [],
      'GET /notifications': page([
        note('n1', 'post_like'),
        note('n2', 'post_comment', {commentId: 'c1', data: {postTitle: 'Đà Lạt', snippet: 'Đẹp quá'}}),
        note('n3', 'comment_reply', {commentId: 'c2', data: {snippet: 'Mình đồng ý'}}),
        note('n4', 'new_follower', {tripId: null, data: {}, isRead: true}),
        note('n5', 'mention', {commentId: 'c3', data: {snippet: '@me xem này'}}),
        note('n6', 'comment_like', {commentId: 'c1', data: {snippet: 'Đẹp quá'}}),
        note('n7', 'post_save'),
      ], 6),
    });
    visit('/notification');

    for (const type of ['post_like', 'post_comment', 'comment_reply', 'new_follower', 'mention', 'comment_like', 'post_save']) {
      cy.findByText(title(type)).should('be.visible');
    }
    cy.contains('“Đẹp quá”').should('be.visible');
    cy.findAllByRole('article').should('have.length', 7);
    cy.get('article[data-unread="true"]').should('have.length', 6);
    cy.get('article[data-unread="false"]').should('have.length', 1);
  });

  it('reads the notification and opens the post at the comment', () => {
    const calls = mockApi({
      'GET /announcements': [],
      'GET /notifications': page([note('n2', 'post_comment', {commentId: 'c1', data: {snippet: 'Đẹp quá'}})]),
      'PATCH /notifications/n2/read': {notification: note('n2', 'post_comment', {isRead: true}), unreadCount: 0},
      'GET /public-trip/post1': {
        tripDatas: {
          nameTrip: 'Đà Lạt 3N2Đ',
          location: 'Lâm Đồng',
          startDate: '2026-03-02T09:00:00',
          endDate: '2026-03-04T09:00:00',
          dataTripDays: [{title: 'Trung tâm Đà Lạt', date: '2026-03-02T09:00:00', challenges: []}],
        },
        likesCount: 0,
        liked: false,
      },
      'GET /public-trip/post1/comments': {
        items: [{_id: 'c1', content: 'Đẹp quá', createdAt: '2026-12-17T01:00:00.000Z', author: actor, canDelete: false}],
        page: 1,
        limit: 10,
        total: 1,
      },
    });
    visit('/notification');

    cy.findByText(title('post_comment')).click();

    expectCall(calls, 'PATCH', '/notifications/n2/read');
    cy.location('pathname').should('eq', '/trip/post1');
    cy.location('search').should('eq', '?comment=c1');
    // the comment of the notification is on the page
    cy.get('#comment-c1').should('contain.text', 'Đẹp quá');
  });

  it('opens the profile of a new follower', () => {
    const calls = mockApi({
      'GET /announcements': [],
      'GET /notifications': page([note('n4', 'new_follower', {tripId: null, data: {}, isRead: true})]),
    });
    visit('/notification');

    cy.findByText(title('new_follower')).click();

    cy.location('pathname').should('eq', '/user/u2');
    cy.then(() => expect(callsTo(calls, 'PATCH', '/notifications/n4/read')).to.have.length(0));
  });

  it('shows only the unread ones when asked', () => {
    const calls = mockApi({
      'GET /announcements': [],
      'GET /notifications': page([note('n1', 'post_like'), note('n4', 'new_follower', {tripId: null, isRead: true})], 1),
    });
    visit('/notification');

    cy.findByRole('button', {name: t('profile.reminders.unreadOnly')}).click();

    cy.wrap(calls).should(list => {
      expect(list.some(call => call.method === 'GET' && call.path === '/notifications' && call.query.unread === 'true')).to.eq(true);
    });
  });

  it('shows the empty state', () => {
    mockApi({'GET /announcements': [], 'GET /notifications': page([])});
    visit('/notification');
    cy.findByText(t('profile.reminders.empty')).should('be.visible');
  });

  it('shows an error state when the notifications cannot be loaded', () => {
    mockApi({'GET /announcements': [], 'GET /notifications': reply(500, {message: 'boom'})});
    visit('/notification');
    // the request is retried a few times before the error is shown
    cy.findByText(t('profile.reminders.loadFailed'), {timeout: 30000}).should('be.visible');
  });

  it('asks before deleting everything, with the app dialog and not a browser one', () => {
    mockApi({
      'GET /announcements': [],
      'GET /notifications': page([note('n1', 'post_like')]),
    });
    visit('/notification');
    cy.window().then(win => cy.stub(win, 'confirm').as('confirm'));

    cy.findByRole('button', {name: t('profile.reminders.deleteAll')}).click();
    cy.findByRole('dialog').should('be.visible');
    cy.get('@confirm').should('not.have.been.called');
  });
});
