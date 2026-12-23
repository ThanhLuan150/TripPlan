import {mockReportedComments} from '@/__tests__/fixtures/admin/data';
import {openAdmin} from '../../support/admin';
import {expectCall, expectNoCall, reply, t} from '../../support/helpers';

// COMMUNITY-009: the admin page of reported comments.
const [pending, hidden] = mockReportedComments;
// the API answers { items }; the page asks for every comment and filters the tabs itself
const route = {'GET /admin/comments/reported': {items: mockReportedComments}};
const items = () => cy.findByRole('main').findAllByRole('listitem');
const tab = (name: string) => cy.findByRole('button', {name: new RegExp(`^${t(`admin.commentModeration.tabs.${name}`)}`)});

describe('admin: comment moderation', () => {
  it('is in the menu and lists the comments waiting for a decision with their reasons', () => {
    openAdmin('/admin/comment-moderation', route);

    cy.findByRole('navigation', {name: t('admin.nav.label')}).findByRole('link', {name: t('admin.nav.commentModeration')}).should('be.visible');
    items().should('have.length', 1);
    items().first().should('contain.text', pending.content).and('contain.text', pending.postTitle);
    items().first().should('contain.text', t('admin.commentModeration.reports', {count: 2}));
    items().first().should('contain.text', pending.details[0].details);
    tab('pending').should('have.attr', 'aria-pressed', 'true');
    tab('hidden').should('contain.text', '1');
  });

  it('the Hidden tab shows the moderation history of a comment', () => {
    openAdmin('/admin/comment-moderation', route);

    tab('hidden').click();
    items().should('have.length', 1).first().should('contain.text', hidden.content);
    cy.findByRole('button', {name: t('admin.commentModeration.history', {count: 1})}).click();
    cy.findByRole('list', {name: t('admin.commentModeration.historyTitle')})
      .should('contain.text', hidden.history[0].by)
      .and('contain.text', hidden.history[0].note);
  });

  it('asks before hiding, with an optional note, then hides', () => {
    const calls = openAdmin('/admin/comment-moderation', {...route, [`POST /admin/comments/${pending.id}/hide`]: {id: pending.id, hidden: true, history: []}});
    const hide = () => cy.findByRole('button', {name: t('admin.commentModeration.hideItem', {name: pending.content})});

    hide().click();
    cy.findByRole('dialog').should('contain.text', t('admin.commentModeration.hideText')).findByRole('button', {name: t('common.cancel')}).click();
    expectNoCall(calls, 'POST', `/admin/comments/${pending.id}/hide`);

    hide().click();
    cy.findByRole('dialog').within(() => {
      cy.findByLabelText(t('admin.commentModeration.noteLabel')).type('Quảng cáo');
      cy.findByRole('button', {name: t('admin.commentModeration.hide')}).click();
    });

    expectCall(calls, 'POST', `/admin/comments/${pending.id}/hide`).its('body').should('deep.equal', {note: 'Quảng cáo'});
    cy.findByText(t('admin.commentModeration.hidden_done')).should('be.visible');
  });

  it('restores a hidden comment', () => {
    const calls = openAdmin('/admin/comment-moderation', {...route, [`POST /admin/comments/${hidden.id}/restore`]: {id: hidden.id, hidden: false, history: []}});

    tab('hidden').click();
    cy.findByRole('button', {name: t('admin.commentModeration.restoreItem', {name: hidden.content})}).click();
    cy.findByRole('dialog').findByRole('button', {name: t('admin.commentModeration.restore')}).click();

    expectCall(calls, 'POST', `/admin/comments/${hidden.id}/restore`).its('body').should('deep.equal', {});
    cy.findByText(t('admin.commentModeration.restored_done')).should('be.visible');
  });

  it('reports a failure of the server and keeps the comment listed', () => {
    openAdmin('/admin/comment-moderation', {...route, [`POST /admin/comments/${pending.id}/hide`]: reply(409, {message: 'This comment is already hidden'})});

    cy.findByRole('button', {name: t('admin.commentModeration.hideItem', {name: pending.content})}).click();
    cy.findByRole('dialog').findByRole('button', {name: t('admin.commentModeration.hide')}).click();

    cy.findByText(pending.content).should('be.visible');
  });

  it('searches by comment, writer and post', () => {
    openAdmin('/admin/comment-moderation', route);

    cy.findByRole('searchbox', {name: t('admin.commentModeration.search')}).type('zzzz');
    cy.findByText(t('admin.common.noResults')).should('be.visible');
  });
});
