import {analysis, detail, suggestion} from '@/__tests__/fixtures/disruption';
import type {DisruptionDetail} from '@/features/disruption/types';
import {formatDate} from '@/lib/date';
import {tripDetail} from '../../support/fixtures';
import {callsTo, expectCall, expectNoCall, mockApi, reply, signIn, t, visit} from '../../support/helpers';

// AI-009: the travel disruption recovery, as a person uses it: report an event from the trip page, have it analysed,
// compare the scenarios, preview one, apply it after a confirmation, undo it. The backend is mocked and remembers
// which step it is at, like the real one.
const POST_REPORT = 'POST /trips/t1/disruptions';
const DETAIL = '/disruptions/x1';
const PAGE = '/assistant/trips/t1/disruptions';

const move = suggestion({id: 's2', scenario: 'move', title: 'Dời chợ đêm sang ngày 2', timeImpactMinutes: 30});
const skip = suggestion();

const applied = {id: 'h1', suggestionId: 's1', appliedBy: 'An', appliedAt: '2026-12-20T09:00:00.000Z', undoneAt: null, undoneBy: null, days: skip.preview!};

const steps = {
  reported: detail(),
  analyzed: detail({}, {status: 'analyzed', analysis}),
  options: detail({suggestions: [skip, move]}, {status: 'options_ready', analysis}),
  applied: detail(
    {suggestions: [{...skip, status: 'applied', applicable: false, preview: null}, move], history: [applied]},
    {status: 'applied', analysis},
  ),
  undone: detail(
    {suggestions: [{...skip, status: 'undone'}, move], history: [{...applied, undoneAt: '2026-12-20T10:00:00.000Z', undoneBy: 'An'}]},
    {status: 'undone', analysis},
  ),
};

// the API of one disruption that moves on with each step. `start` = where it already is.
const server = (start: keyof typeof steps = 'reported', extra: Record<string, unknown> = {}) => {
  let current: DisruptionDetail = steps[start];
  const goTo = (name: keyof typeof steps) => () => (current = steps[name]);
  let reported = start !== 'reported';
  return mockApi({
    'GET /trip-plan/get-trip/t1': {tripDatas: {...tripDetail, dataTripDays: tripDetail.dataTripDays.map((day, i) => ({...day, _id: `d${i + 1}`}))}},
    'GET /trip-plan/t1/expenses': {currency: 'VND', total: 0, expenses: []},
    'GET /trips/t1/disruptions': () => ({disruptions: reported ? [current.disruption] : [], canEdit: true}),
    [POST_REPORT]: () => {
      reported = true;
      return {disruption: current.disruption};
    },
    [`GET ${DETAIL}`]: () => current,
    [`POST ${DETAIL}/analyze`]: goTo('analyzed'),
    [`POST ${DETAIL}/recovery-options`]: goTo('options'),
    [`POST ${DETAIL}/apply`]: goTo('applied'),
    [`POST ${DETAIL}/undo`]: goTo('undone'),
    ...extra,
  });
};

const button = (key: string) => cy.findByRole('button', {name: t(key)});
// the app's own dropdown: open it from its button, then choose the option by its text
const choose = (label: string, option: string) => {
  cy.findByRole('button', {name: label}).click();
  cy.findByRole('option', {name: option}).find('button').click();
};
const form = () => cy.findByRole('form', {name: t('disruption.reportTitle')});
const preview = () => cy.findByRole('region', {name: t('disruption.options.preview')});

describe('travel disruption: report', () => {
  beforeEach(() => signIn());

  it('opens from the trip page and reports an event with the affected activity, day and delay', () => {
    const calls = server();
    visit('/assistant/trips/t1');
    button('disruption.open').click();
    cy.location('pathname').should('eq', PAGE);
    cy.findByText(t('disruption.unverified')).should('be.visible');
    cy.findByText(t('disruption.empty')).should('be.visible');

    choose(t('disruption.category'), t('disruption.categories.attraction_closure'));
    choose(t('disruption.day'), t('disruption.dayOption', {number: 1, date: formatDate('2026-03-02T09:00:00')}));
    form().findByLabelText('Ăn bánh tráng nướng').check();
    cy.get('#disruption-description').type('Quán đóng cửa hôm nay');
    cy.get('#disruption-delay').type('90');
    button('disruption.submit').click();

    expectCall(calls, 'POST', '/trips/t1/disruptions').its('body').should('deep.equal', {
      category: 'attraction_closure',
      description: 'Quán đóng cửa hôm nay',
      affectedActivityIds: ['c2'],
      date: '2026-03-02',
      expectedDelayMinutes: 90,
      attachments: [],
    });
    cy.location('pathname').should('eq', `${PAGE}/x1`);
  });

  it('does not send a report without a description or with a delay that is not a number', () => {
    const calls = server();
    visit(PAGE);

    cy.get('#disruption-delay').type('two hours');
    button('disruption.submit').click();

    cy.findByText(t('disruption.errors.description')).should('be.visible');
    cy.findByText(t('disruption.errors.delay')).should('be.visible');
    expectNoCall(calls, 'POST');
  });
});

describe('travel disruption: analyze, preview and apply', () => {
  beforeEach(() => signIn());

  it('analyses, compares, previews, applies only after a confirmation, then undoes', () => {
    const calls = server();
    visit(`${PAGE}/x1`);

    button('disruption.analysis.run').click();
    cy.findByRole('region', {name: t('disruption.analysis.title')})
      .should('contain.text', analysis.summary)
      .and('contain.text', 'Chợ đêm')
      .and('contain.text', 'Cà phê khuya');

    button('disruption.options.run').click();
    cy.findByTestId('scenario-skip').should('contain.text', 'Bỏ chợ đêm').and('contain.text', t('disruption.options.costUnknown'));
    cy.findByTestId('scenario-move').should('contain.text', 'Dời chợ đêm sang ngày 2');
    cy.findByTestId('scenario-skip').should('contain.text', t('disruption.options.change.skip', {name: 'Chợ đêm', day: 1}));

    cy.findByTestId('scenario-skip').findByRole('button', {name: t('disruption.options.preview')}).click();
    preview().should('contain.text', t('disruption.options.before')).and('contain.text', t('disruption.options.after'));
    expectNoCall(calls, 'POST', `${DETAIL}/apply`);

    // cancelling the confirmation changes nothing
    button('disruption.apply.button').click();
    cy.findByRole('dialog').findByRole('button', {name: t('common.cancel')}).click();
    cy.findByRole('dialog').should('not.exist');
    expectNoCall(calls, 'POST', `${DETAIL}/apply`);

    button('disruption.apply.button').click();
    cy.findByRole('dialog').findByRole('button', {name: t('disruption.apply.confirm')}).click();
    expectCall(calls, 'POST', `${DETAIL}/apply`).its('body').should('deep.equal', {suggestionId: 's1', confirm: true});
    cy.findByRole('region', {name: t('disruption.changes.title')}).should('be.visible');
    // an applied plan has to be undone before anything else
    button('disruption.analysis.again').should('not.exist');

    button('disruption.undo.button').click();
    cy.findByRole('dialog').findByRole('button', {name: t('disruption.undo.confirm')}).click();
    expectCall(calls, 'POST', `${DETAIL}/undo`).its('body').should('deep.equal', {confirm: true});
    button('disruption.analysis.again').should('be.visible');
  });

  it('says so when the itinerary changed since the options were made', () => {
    const calls = server('options', {[`POST ${DETAIL}/apply`]: reply(409, {message: 'changed', code: 'ITINERARY_CHANGED'})});
    visit(`${PAGE}/x1`);

    cy.findByTestId('scenario-move').findByRole('button', {name: t('disruption.options.preview')}).click();
    button('disruption.apply.button').click();
    cy.findByRole('dialog').findByRole('button', {name: t('disruption.apply.confirm')}).click();

    cy.findByText(t('disruption.errors.changed')).should('be.visible');
    cy.wrap(calls).should(list => expect(callsTo(list as typeof calls, 'GET', DETAIL).length).to.be.greaterThan(1));
  });

  it('lets a view-only member read, without any action', () => {
    server('options', {[`GET ${DETAIL}`]: {...steps.options, canEdit: false}});
    visit(`${PAGE}/x1`);

    cy.findByTestId('scenario-skip').should('be.visible');
    button('disruption.analysis.again').should('not.exist');
    button('disruption.options.again').should('not.exist');
  });
});
