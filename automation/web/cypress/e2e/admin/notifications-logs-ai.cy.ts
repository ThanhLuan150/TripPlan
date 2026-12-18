import {mockActivityLogs, mockAiOverview, mockAnnouncements} from '@/__tests__/fixtures/admin/data';
import {announcementState} from '@/features/admin/notifications/state';
import {bodyRows, openAdmin} from '../../support/admin';
import {callsTo, expectCall, expectNoCall, reply, stubDownloads, t} from '../../support/helpers';

const item = mockAnnouncements[0];
const saveButton = () => cy.findByRole('button', {name: t('admin.users.dialogs.saveChanges')});

describe('admin: notifications', () => {
  it('lists the notifications with their time and status', () => {
    openAdmin('/admin/notifications');

    cy.findByRole('table', {name: t('admin.notifications.title')}).should('be.visible');
    bodyRows().should('have.length', 8);
    cy.findByText(t('admin.pagination.summary', {from: 1, to: 8, total: 12})).should('be.visible');
    bodyRows().first().should('contain.text', item.title).and('contain.text', t('admin.status.scheduled'));
  });

  it('filters by status and searches', () => {
    openAdmin('/admin/notifications');
    bodyRows().should('have.length', 8);

    cy.findByLabelText(t('admin.notifications.columns.status')).pick('scheduled');
    bodyRows().should('have.length', 3);

    cy.findByLabelText(t('admin.notifications.columns.status')).pick('draft');
    bodyRows().should('have.length', mockAnnouncements.filter(a => announcementState(a) === 'draft').length);

    cy.findByLabelText(t('admin.notifications.columns.status')).pick('all');
    cy.findByRole('searchbox', {name: t('admin.notifications.search')}).type('hoan thanh ho so');
    bodyRows().should('have.length', 1);
  });

  it('writes a notification: the title is required', () => {
    const calls = openAdmin('/admin/notifications', {'POST /admin/announcements': {...item, id: 'new'}});
    cy.findByRole('button', {name: t('admin.notifications.create')}).click();
    const dialog = () => cy.findByRole('dialog', {name: t('admin.notifications.create')});

    saveButton().click();
    dialog().findByText(t('admin.notifications.errors.titleRequired')).should('be.visible');
    expectNoCall(calls, 'POST');

    dialog().findByLabelText(t('admin.notifications.columns.title')).type('Bảo trì');
    dialog().findByLabelText(t('admin.notifications.fields.message')).type('Tối nay 22h');
    dialog().findByLabelText(t('admin.common.status')).pick('published');
    saveButton().click();

    cy.findByText(t('admin.notifications.created')).should('be.visible');
    expectCall(calls, 'POST', '/admin/announcements').its('body').should('deep.include', {title: 'Bảo trì', message: 'Tối nay 22h', status: 'published'});
  });

  it('edits a notification', () => {
    const calls = openAdmin('/admin/notifications', {[`PATCH /admin/announcements/${item.id}`]: item});
    cy.findByRole('button', {name: t('admin.common.editItem', {name: item.title})}).click();

    cy.findByRole('dialog', {name: t('admin.notifications.edit')}).findByLabelText(t('admin.notifications.columns.title')).clear().type('Tiêu đề mới');
    saveButton().click();

    cy.findByText(t('admin.notifications.updated')).should('be.visible');
    expectCall(calls, 'PATCH', `/admin/announcements/${item.id}`).its('body').should('deep.include', {title: 'Tiêu đề mới'});
  });

  it('deletes after asking', () => {
    const calls = openAdmin('/admin/notifications', {[`DELETE /admin/announcements/${item.id}`]: {message: 'ok'}});

    cy.findByRole('button', {name: t('admin.common.deleteItem', {name: item.title})}).click();
    cy.findByRole('alertdialog', {name: t('admin.notifications.deleteTitle')}).should('be.visible');
    cy.findByRole('alertdialog').findByRole('button', {name: t('admin.common.delete')}).click();

    cy.findByText(t('admin.notifications.deleted', {name: item.title})).should('be.visible');
    cy.wrap(calls).should(list => expect(callsTo(list, 'DELETE', `/admin/announcements/${item.id}`)).to.have.length(1));
  });
});

describe('admin: activity log', () => {
  it('shows 10 entries per page, newest first', () => {
    openAdmin('/admin/activity-logs');

    cy.findByRole('table', {name: t('admin.activityLogs.title')}).should('be.visible');
    bodyRows().should('have.length', 10);
    cy.findByText(t('admin.pagination.summary', {from: 1, to: 10, total: 42})).should('be.visible');
    bodyRows().first().should('contain.text', mockActivityLogs[0].actor);
  });

  it('filters by level and by action', () => {
    openAdmin('/admin/activity-logs');
    bodyRows().should('have.length', 10);

    cy.findByLabelText(t('admin.activityLogs.columns.level')).pick('warning');
    bodyRows().should('have.length', mockActivityLogs.filter(l => l.level === 'warning').length);

    cy.findByLabelText(t('admin.activityLogs.columns.level')).pick('all');
    cy.findByLabelText(t('admin.activityLogs.columns.action')).pick('deleteUser');
    bodyRows().should('have.length', Math.min(10, mockActivityLogs.filter(l => l.action === 'deleteUser').length));
  });

  it('searches by IP address, and an empty result can be reset', () => {
    openAdmin('/admin/activity-logs');

    cy.findByRole('searchbox', {name: t('admin.activityLogs.search')}).type('khong ton tai');
    cy.findByText(t('admin.common.noResults')).should('be.visible');
    cy.findAllByRole('button', {name: t('admin.common.resetFilters')}).last().click();

    bodyRows().should('have.length', 10);
  });

  it('exports the filtered log as a PDF file', () => {
    const calls = openAdmin('/admin/activity-logs', {'POST /admin/export/pdf': {}});
    bodyRows().should('have.length', 10);
    const downloads = stubDownloads();

    cy.findByRole('button', {name: t('admin.common.export')}).click();

    cy.wrap(downloads).should(names => expect(names[0]).to.match(/\.pdf$/));
    expectCall(calls, 'POST', '/admin/export/pdf').its('body').should('include', {title: t('admin.export.logs.title')});
  });

  it('shows the error when the PDF cannot be made', () => {
    openAdmin('/admin/activity-logs', {'POST /admin/export/pdf': reply(500, {message: 'boom'})});
    bodyRows().should('have.length', 10);

    cy.findByRole('button', {name: t('admin.common.export')}).click();

    cy.findByText(t('admin.common.actionFailed')).should('be.visible');
  });
});

describe('admin: AI usage', () => {
  const chat = mockAiOverview.chats[0];

  it('shows the usage figures, the daily chart and the conversations', () => {
    openAdmin('/admin/ai');

    cy.findByText('21.430').should('be.visible');
    cy.findByText('9.870').should('be.visible');
    cy.findByText(t('admin.common.showTable')).click();
    cy.findByRole('table', {name: t('admin.ai.dailyMessages')}).should('be.visible');
    bodyRows(t('admin.ai.conversations')).should('have.length', 8);
    cy.findByText(t('admin.pagination.summary', {from: 1, to: 8, total: 26})).should('be.visible');
    bodyRows(t('admin.ai.conversations')).first().should('contain.text', chat.title);
  });

  it('shows the weather service (TRIP-005): provider, key, status and cache; clearing the cache asks first', () => {
    const calls = openAdmin('/admin/ai', {'DELETE /admin/weather/cache': {message: 'ok', removed: 59}});

    cy.findByRole('heading', {name: t('admin.ai.weather.title')})
      .closest('section')
      .within(() => {
        cy.findByText('Open-Meteo').should('be.visible');
        cy.findByText(t('admin.ai.weather.keyFree')).should('be.visible');
        cy.findByText(t('admin.ai.weather.ready')).should('be.visible');
        cy.findByText(t('admin.ai.weather.forecasts')).closest('div.rounded-xl').should('contain.text', '42');
        cy.findByText(t('admin.ai.weather.locations')).closest('div.rounded-xl').should('contain.text', '17');
        cy.findByRole('button', {name: t('admin.ai.weather.clear')}).click();
      });

    cy.findByRole('alertdialog', {name: t('admin.ai.weather.clearTitle')}).findByRole('button', {name: t('common.cancel')}).click();
    expectNoCall(calls, 'DELETE');

    cy.findByRole('button', {name: t('admin.ai.weather.clear')}).click();
    cy.findByRole('alertdialog').findByRole('button', {name: t('admin.ai.weather.clear')}).click();
    cy.findByText(t('admin.ai.weather.cleared', {count: 59})).should('be.visible');
    expectCall(calls, 'DELETE', '/admin/weather/cache');
  });

  it('shows the exchange-rate service (TRIP-006): provider, key, status and cache; clearing the cache asks first', () => {
    const calls = openAdmin('/admin/ai', {'DELETE /admin/currency/cache': {message: 'ok', removed: 3}});

    cy.findByRole('heading', {name: t('admin.ai.currency.title')})
      .closest('section')
      .within(() => {
        cy.findByText('ExchangeRate-API').should('be.visible');
        cy.findByText(t('admin.ai.currency.keyFree')).should('be.visible');
        cy.findByText(t('admin.ai.currency.ready')).should('be.visible');
        cy.findByText(t('admin.ai.currency.tables')).closest('div.rounded-xl').should('contain.text', '1');
        cy.findByText(t('admin.ai.currency.currencies')).closest('div.rounded-xl').should('contain.text', '55');
        cy.findByRole('button', {name: t('admin.ai.currency.clear')}).click();
      });

    cy.findByRole('alertdialog', {name: t('admin.ai.currency.clearTitle')}).findByRole('button', {name: t('common.cancel')}).click();
    expectNoCall(calls, 'DELETE');

    cy.findByRole('button', {name: t('admin.ai.currency.clear')}).click();
    cy.findByRole('alertdialog').findByRole('button', {name: t('admin.ai.currency.clear')}).click();
    cy.findByText(t('admin.ai.currency.cleared', {count: 3})).should('be.visible');
    expectCall(calls, 'DELETE', '/admin/currency/cache');
  });

  it('counts the packing lists (TRIP-004): lists, lists with AI suggestions and items, never their content', () => {
    openAdmin('/admin/ai');

    cy.findByRole('region', {name: t('admin.ai.tools')}).within(() => {
      cy.findByText(t('admin.ai.features.packingLists')).closest('div.rounded-xl').should('contain.text', '731');
      cy.findByText(t('admin.ai.features.packingAiLists')).closest('div.rounded-xl').should('contain.text', '502');
      cy.findByText(t('admin.ai.features.packingItems')).closest('div.rounded-xl').should('contain.text', '14.870');
    });
  });

  it('searches by user and title', () => {
    openAdmin('/admin/ai');
    bodyRows(t('admin.ai.conversations')).should('have.length', 8);

    cy.findByRole('searchbox', {name: t('admin.ai.search')}).type(chat.user);

    bodyRows(t('admin.ai.conversations')).first().should('contain.text', chat.user);
  });
});
