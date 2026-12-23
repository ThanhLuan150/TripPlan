import {expectCall, expectNoCall, mockApi, reply, signIn, t, visit} from '../../support/helpers';

// COMMUNITY-009: replies, @mention autocomplete, hidden comments and reporting a comment, on the explore feed.
const card = () => ({
  _id: 'p1',
  nameTrip: 'Đà Lạt 3 ngày',
  location: 'Lâm Đồng',
  startDate: '2026-03-02T09:00:00',
  endDate: '2026-03-04T09:00:00',
  postContent: 'Chuyến đi tuyệt vời',
  likesCount: 0,
  commentsCount: 1,
  author: {id: 'u9', fullname: 'Lan Anh', image: ''},
});
const comment = (extra: Record<string, unknown> = {}) => ({
  _id: 'c1',
  content: 'Đẹp quá',
  createdAt: '2026-03-01T09:00:00.000Z',
  author: {id: 'u2', fullname: 'Minh Tuấn', image: ''},
  likesCount: 0,
  liked: false,
  repliesCount: 0,
  canEdit: false,
  canReport: true,
  canDelete: false,
  hidden: false,
  mentions: [],
  ...extra,
});
const page = (items: unknown[]) => ({page: 1, limit: 10, total: items.length, items});
const feed = {'GET /public-trip': {page: 1, limit: 12, total: 1, items: [card()]}};
const people = [
  {id: 'u3', username: 'lan_anh', fullname: 'Lan Anh', image: ''},
  {id: 'u4', username: 'lan_huong', fullname: 'Lan Hương', image: ''},
];
const open = () => cy.findByRole('button', {name: t('trips.postCard.comment')}).click();

describe('replies and mentions', () => {
  beforeEach(() => signIn());

  it('shows the number of replies, opens and collapses them', () => {
    mockApi({
      ...feed,
      'GET /public-trip/p1/comments': page([comment({repliesCount: 2})]),
      'GET /public-trip/p1/comments/c1/replies': page([comment({_id: 'r1', parentId: 'c1', content: 'Trả lời một'}), comment({_id: 'r2', parentId: 'c1', content: 'Trả lời hai'})]),
    });
    visit('/explore');
    open();

    cy.findByRole('button', {name: t('trips.comments.viewReplies', {count: 2})}).click();
    cy.findByText('Trả lời một').should('be.visible');
    cy.findByRole('button', {name: t('trips.comments.hideReplies')}).click();
    cy.findByText('Trả lời một').should('not.exist');
  });

  it('suggests accounts after "@", the keyboard chooses one and the comment is sent with it', () => {
    const calls = mockApi({
      ...feed,
      'GET /public-trip/p1/mention-suggestions': {items: people},
      'POST /public-trip/p1/comments': {item: comment({_id: 'c2'}), commentsCount: 2},
    });
    visit('/explore');
    open();

    cy.findByLabelText(t('trips.comments.placeholder')).type('Chào @lan');
    cy.findByRole('listbox', {name: t('trips.comments.mentionList')}).within(() => {
      cy.findAllByRole('option').should('have.length', 2);
    });
    expectCall(calls, 'GET', '/public-trip/p1/mention-suggestions').its('query').should('deep.equal', {q: 'lan'});

    cy.findByLabelText(t('trips.comments.placeholder')).type('{downarrow}{enter}');
    cy.findByLabelText(t('trips.comments.placeholder')).should('have.value', 'Chào @lan_huong ');
    expectNoCall(calls, 'POST', '/public-trip/p1/comments');

    cy.findByLabelText(t('trips.comments.placeholder')).type('xem nhé{enter}');
    expectCall(calls, 'POST', '/public-trip/p1/comments').its('body').should('deep.equal', {content: 'Chào @lan_huong xem nhé'});
  });

  it('a click chooses a suggestion and Escape closes the list', () => {
    mockApi({...feed, 'GET /public-trip/p1/mention-suggestions': {items: people}});
    visit('/explore');
    open();

    cy.findByLabelText(t('trips.comments.placeholder')).type('@la');
    cy.findByRole('option', {name: /lan_anh/}).click();
    cy.findByLabelText(t('trips.comments.placeholder')).should('have.value', '@lan_anh ');

    cy.findByLabelText(t('trips.comments.placeholder')).type('@l');
    cy.findByRole('listbox').should('be.visible');
    cy.findByLabelText(t('trips.comments.placeholder')).type('{esc}');
    cy.findByRole('listbox').should('not.exist');
  });

  it('shows a confirmed mention as a link to the profile', () => {
    mockApi({...feed, 'GET /public-trip/p1/comments': page([comment({content: 'Cùng đi @lan_anh nhé', mentions: [{id: 'u3', username: 'lan_anh'}]})])});
    visit('/explore');
    open();

    cy.findByRole('link', {name: '@lan_anh'}).should('have.attr', 'href', '/user/u3');
  });
});

describe('hidden comments', () => {
  beforeEach(() => signIn());

  it('a hidden comment shows a placeholder and cannot be answered', () => {
    mockApi({...feed, 'GET /public-trip/p1/comments': page([comment({content: '', hidden: true, canReport: false})])});
    visit('/explore');
    open();

    cy.findByText(t('trips.comments.hiddenByModerator')).should('be.visible');
    cy.findByRole('button', {name: t('trips.comments.reply')}).should('not.exist');
  });
});

describe('report a comment', () => {
  beforeEach(() => signIn());

  const openReport = () => {
    open();
    cy.findByRole('button', {name: t('trips.comments.actions')}).click();
    cy.findByRole('menuitem', {name: t('trips.comments.report')}).click();
    return cy.findByRole('dialog', {name: t('trips.report.commentTitle')});
  };

  it('sends the reason of that comment and thanks the user', () => {
    const calls = mockApi({
      ...feed,
      'GET /public-trip/p1/comments': page([comment()]),
      'POST /public-trip/p1/comments/c1/report': {message: 'Report sent successfully'},
    });
    visit('/explore');

    openReport().within(() => {
      cy.findByText(t('trips.report.commentSubtitle')).should('be.visible');
      cy.findByRole('radio', {name: t('trips.report.reasons.inappropriate')}).check();
      cy.findByRole('button', {name: t('trips.report.submit')}).click();
    });

    expectCall(calls, 'POST', '/public-trip/p1/comments/c1/report').its('body').should('deep.equal', {reason: 'inappropriate'});
    cy.findByText(t('trips.report.commentSuccessText')).should('be.visible');
  });

  it('the reason "other" needs a description', () => {
    const calls = mockApi({
      ...feed,
      'GET /public-trip/p1/comments': page([comment()]),
      'POST /public-trip/p1/comments/c1/report': {message: 'ok'},
    });
    visit('/explore');

    openReport().within(() => {
      cy.findByRole('radio', {name: t('trips.report.reasons.other')}).check();
      cy.findByRole('button', {name: t('trips.report.submit')}).click();
      cy.findByText(t('trips.report.descriptionRequired')).should('be.visible');
    });
    expectNoCall(calls, 'POST', '/public-trip/p1/comments/c1/report');
  });

  it('tells the user when the comment was already reported', () => {
    mockApi({
      ...feed,
      'GET /public-trip/p1/comments': page([comment()]),
      'POST /public-trip/p1/comments/c1/report': reply(409, {message: 'You already reported this comment'}),
    });
    visit('/explore');

    openReport().within(() => cy.findByRole('button', {name: t('trips.report.submit')}).click());

    cy.findByText(t('trips.report.commentDuplicate')).should('be.visible');
  });

  it('the writer has no Report in the menu of their own comment', () => {
    mockApi({...feed, 'GET /public-trip/p1/comments': page([comment({canReport: false, canEdit: true})])});
    visit('/explore');
    open();

    cy.findByRole('button', {name: t('trips.comments.actions')}).click();
    cy.findByRole('menuitem', {name: t('trips.comments.report')}).should('not.exist');
    cy.findByRole('menuitem', {name: t('trips.comments.edit')}).should('be.visible');
  });
});
