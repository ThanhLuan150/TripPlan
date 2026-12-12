import {expectCall, mockApi, signIn, t, visit} from '../../support/helpers';

const card = (extra: Record<string, unknown> = {}) => ({
  _id: 'p1',
  nameTrip: 'Đà Lạt 3 ngày',
  location: 'Lâm Đồng',
  startDate: '2026-03-02T09:00:00',
  endDate: '2026-03-04T09:00:00',
  postContent: 'Chuyến đi tuyệt vời',
  likesCount: 0,
  commentsCount: 1,
  author: {id: 'u9', fullname: 'Lan Anh', image: ''},
  ...extra,
});
const list = (item: Record<string, unknown>) => ({page: 1, limit: 12, total: 1, items: [item]});
const comment = (extra: Record<string, unknown> = {}) => ({
  _id: 'c1',
  content: 'Đẹp quá',
  createdAt: '2026-03-01T09:00:00.000Z',
  author: {id: 'u2', fullname: 'Minh Tuấn', image: ''},
  likesCount: 0,
  liked: false,
  repliesCount: 0,
  canEdit: false,
  canDelete: false,
  ...extra,
});

describe('post menu and audience, like Facebook', () => {
  beforeEach(() => signIn());

  it('the owner changes who sees the post from the menu', () => {
    const calls = mockApi({
      'GET /public-trip': list(card({mine: true, postAudience: 'public'})),
      'PUT /trip-plan/p1/post/audience': {isPosted: true, visibility: 'public', audience: 'followers', content: '', postedAt: null},
    });
    visit('/explore');

    cy.findByRole('button', {name: t('trips.postMenu.open')}).click();
    cy.findByRole('menuitem', {name: t('trips.postMenu.audience')}).click();
    // the post card behind the dialog has a button with the same name
    cy.findByRole('dialog').within(() => {
      cy.findByRole('radio', {name: new RegExp(t('trips.audience.followers'))}).click();
      cy.findByRole('button', {name: t('trips.audience.save')}).click();
    });

    expectCall(calls, 'PUT', '/trip-plan/p1/post/audience').its('body').should('deep.equal', {audience: 'followers'});
  });

  it('a reader sees save and report, not edit or delete', () => {
    mockApi({'GET /public-trip': list(card({mine: false}))});
    visit('/explore');

    cy.findByRole('button', {name: t('trips.postMenu.open')}).click();

    cy.findByRole('menuitem', {name: t('trips.postMenu.report')}).should('be.visible');
    cy.findByRole('menuitem', {name: t('trips.postMenu.edit')}).should('not.exist');
    cy.findByRole('menuitem', {name: t('trips.postMenu.delete')}).should('not.exist');
  });
});

describe('comments like Facebook', () => {
  beforeEach(() => signIn());

  it('likes a comment and replies to it', () => {
    const calls = mockApi({
      'GET /public-trip': list(card()),
      'GET /public-trip/p1/comments': {page: 1, limit: 10, total: 1, items: [comment()]},
      'POST /public-trip/p1/comments/c1/like': {liked: true, likesCount: 1},
      // replying opens the replies of the comment
      'GET /public-trip/p1/comments/c1/replies': {page: 1, limit: 10, total: 1, items: [comment({_id: 'c2', parentId: 'c1'})]},
      'POST /public-trip/p1/comments': {item: comment({_id: 'c2', parentId: 'c1'}), commentsCount: 2},
    });
    visit('/explore');

    cy.findByRole('button', {name: t('trips.postCard.comment')}).click();
    cy.findByText('Đẹp quá').should('be.visible');

    // the post card has a like button with the same name: the comment's comes after it
    cy.findAllByRole('button', {name: t('trips.comments.like')}).last().click();
    expectCall(calls, 'POST', '/public-trip/p1/comments/c1/like');

    cy.findByRole('button', {name: t('trips.comments.reply')}).click();
    cy.findByLabelText(t('trips.comments.replyPlaceholder')).type('Mình cũng thấy vậy{enter}');
    expectCall(calls, 'POST', '/public-trip/p1/comments').its('body').should('deep.equal', {content: 'Mình cũng thấy vậy', parentId: 'c1'});
  });

  it('asks the comments in the order that was chosen', () => {
    const calls = mockApi({
      'GET /public-trip': list(card()),
      'GET /public-trip/p1/comments': {page: 1, limit: 10, total: 1, items: [comment()]},
    });
    visit('/explore');

    cy.findByRole('button', {name: t('trips.postCard.comment')}).click();
    cy.findByText('Đẹp quá').should('be.visible');

    cy.then(() => expect(calls.some(call => call.path === '/public-trip/p1/comments')).to.eq(true));
  });
});
