import {tripDetail, trips} from '../../support/fixtures';
import {expectCall, expectNoCall, mockApi, reply, signIn, t, visit} from '../../support/helpers';

const noSpending = {currency: 'VND', count: 0, total: 0, budget: null, remaining: null, percentUsed: null, status: 'none', comparison: [], byCategory: [], byDay: []};
const person = (id: string, fullname: string, username: string) => ({id, fullname, username, image: ''});
const owner = {...person('o1', 'Chủ Nhà', 'chunha'), role: 'owner'};
const members = (role: 'owner' | 'edit' | 'view', list = [{...person('m1', 'Lan Anh', 'lananh'), role: 'edit', addedAt: '2026-03-01'}]) => ({
  role,
  me: 'm1',
  owner,
  members: list,
  maxMembers: 20,
});
const base = (role?: string) => ({
  'GET /trip-plan/get-trip/t1': {tripDatas: tripDetail, ...(role ? {role} : {})},
  'GET /trip-plan/get-trip': {dataTrip: trips},
  'GET /trip-plan/t1/expenses': {currency: 'VND', total: 0, expenses: []},
  'GET /trip-plan/t1/expenses/summary': noSpending,
});
const open = () => {
  cy.findByRole('button', {name: t('trips.members.open')}).click();
  return cy.findByRole('dialog', {name: t('trips.members.title')});
};

// TRIP-001: the owner shares a trip with VIEW / EDIT members; a member sees what the role allows.
describe('trip sharing', () => {
  beforeEach(() => {
    signIn();
  });

  it('the owner invites a person with a role', () => {
    const calls = mockApi({...base(), 'GET /trip-plan/t1/members': members('owner'), 'POST /trip-plan/t1/members': {ok: true}});
    visit('/assistant/trips/t1');
    open();

    cy.findByLabelText(t('trips.members.identifier')).type('minh');
    cy.findByRole('button', {name: new RegExp(t('trips.members.inviteRole'))}).click();
    cy.findByRole('listbox').findByRole('button', {name: t('trips.members.role.edit')}).click();
    cy.findByRole('button', {name: t('trips.members.invite')}).click();

    expectCall(calls, 'POST', '/trip-plan/t1/members').its('body').should('deep.equal', {identifier: 'minh', role: 'edit'});
  });

  it('shows the reason when the person cannot be invited', () => {
    mockApi({...base(), 'GET /trip-plan/t1/members': members('owner'), 'POST /trip-plan/t1/members': reply(404, {code: 'USER_NOT_FOUND'})});
    visit('/assistant/trips/t1');
    open();

    cy.findByLabelText(t('trips.members.identifier')).type('ghost');
    cy.findByRole('button', {name: t('trips.members.invite')}).click();
    cy.findByText(t('trips.members.errors.notFound')).should('be.visible');
  });

  it('the owner changes a role', () => {
    const calls = mockApi({...base(), 'GET /trip-plan/t1/members': members('owner'), 'PATCH /trip-plan/t1/members/m1': {ok: true}});
    visit('/assistant/trips/t1');
    open();

    cy.findByRole('button', {name: new RegExp(t('trips.members.changeRole', {name: 'Lan Anh'}))}).click();
    cy.findByRole('listbox').findByRole('button', {name: t('trips.members.role.view')}).click();
    expectCall(calls, 'PATCH', '/trip-plan/t1/members/m1').its('body').should('deep.equal', {role: 'view'});
  });

  it('the owner revokes access only after confirming', () => {
    const calls = mockApi({...base(), 'GET /trip-plan/t1/members': members('owner'), 'DELETE /trip-plan/t1/members/m1': {removed: true}});
    visit('/assistant/trips/t1');
    open();

    cy.findByRole('button', {name: t('trips.members.removeLabel', {name: 'Lan Anh'})}).click();
    cy.findByText(t('trips.members.removeTitle', {name: 'Lan Anh'})).should('be.visible');
    cy.then(() => expectNoCall(calls, 'DELETE'));
    cy.findByRole('button', {name: t('trips.members.remove')}).click();
    expectCall(calls, 'DELETE', '/trip-plan/t1/members/m1');
  });

  it('the owner reads who changed what', () => {
    mockApi({
      ...base(),
      'GET /trip-plan/t1/members': members('owner'),
      'GET /trip-plan/t1/history': {
        items: [{id: 'h1', action: 'addPlace', summary: 'Thêm Bà Nà Hills', actorRole: 'edit', actor: person('m1', 'Lan Anh', 'lananh'), createdAt: '2026-03-03T01:00:00.000Z'}],
        page: 1,
        limit: 20,
        total: 1,
      },
    });
    visit('/assistant/trips/t1');
    open();

    cy.findByRole('tab', {name: t('trips.members.tab.history')}).click();
    cy.findByText('Thêm Bà Nà Hills').should('be.visible');
    cy.findByText(t('trips.members.history.action.addPlace')).should('be.visible');
  });

  it('a VIEW member sees the plan read only and can only leave', () => {
    const calls = mockApi({...base('view'), 'GET /trip-plan/t1/members': members('view'), 'DELETE /trip-plan/t1/members/m1': {removed: true}});
    visit('/assistant/trips/t1');

    cy.findByText(t('trips.members.sharedWithYou')).should('be.visible');
    open();
    cy.findByLabelText(t('trips.members.identifier')).should('not.exist');
    cy.findByRole('button', {name: t('trips.members.removeLabel', {name: 'Lan Anh'})}).should('not.exist');
    cy.findByRole('tab', {name: t('trips.members.tab.history')}).should('not.exist');

    cy.findByRole('button', {name: t('trips.members.leave')}).click();
    cy.findAllByRole('button', {name: t('trips.members.leave')}).last().click();
    expectCall(calls, 'DELETE', '/trip-plan/t1/members/m1');
  });

  it('lists the trips shared with me with the role', () => {
    mockApi({
      'GET /trip-plan/get-trip': {dataTrip: trips},
      'GET /trip-plan/shared-with-me': {items: [{id: 't9', nameTrip: 'Đà Nẵng 3N', location: 'Đà Nẵng', startDate: '2026-03-02', endDate: '2026-03-04', role: 'edit', owner}]},
    });
    visit('/assistant/trips');

    cy.findByRole('tab', {name: t('trips.list.tabShared')}).click();
    cy.findByText('Đà Nẵng 3N').should('be.visible');
    cy.findByText(t('trips.members.role.edit')).should('be.visible');
  });
});
