import {travelOverview} from '@/__tests__/fixtures/travelAssistant';
import {openAdmin} from '../../support/admin';
import {callsTo, expectCall, expectNoCall, reply, stubDownloads, t} from '../../support/helpers';

// AI-008: the admin page of the Live Travel Copilot. Numbers and rules only: the conversations of the users are private.
const route = {'GET /admin/travel-assistant': travelOverview};
const saveRoute = {'PUT /admin/travel-assistant/settings': {message: 'Settings saved', settings: {...travelOverview.settings, hourlyLimit: 20}}};
const stat = (label: string) => cy.findAllByText(label).first().closest('div.rounded-xl');
const form = () => cy.findByRole('form', {name: t('admin.travelAssistant.settings.title')});
const field = (name: 'hourlyLimit' | 'dailyLimit' | 'timeoutSeconds') => cy.findByLabelText(t(`admin.travelAssistant.settings.${name}`));
const save = () => form().findByRole('button', {name: t('admin.settings.save')});
const enabled = () => cy.findByRole('checkbox', {name: new RegExp(t('admin.travelAssistant.settings.enabled'))});

describe('admin: Live Travel Copilot', () => {
  it('is in the menu and shows the numbers of the period, and says that only numbers are shown', () => {
    const calls = openAdmin('/admin/travel-assistant', route);

    cy.findByRole('navigation', {name: t('admin.nav.label')}).findByRole('link', {name: t('admin.nav.travelAssistant')}).should('be.visible');
    cy.findByRole('heading', {level: 1, name: t('admin.travelAssistant.title')}).should('be.visible');
    stat(t('admin.travelAssistant.stats.conversations')).should('contain.text', '120');
    stat(t('admin.travelAssistant.stats.activeUsers')).should('contain.text', '37');
    stat(t('admin.travelAssistant.stats.requests')).should('contain.text', '500');
    stat(t('admin.travelAssistant.stats.failed')).should('contain.text', '40');
    stat(t('admin.travelAssistant.stats.rateLimited')).should('contain.text', '10');
    stat(t('admin.travelAssistant.stats.failureRate')).should('contain.text', '8,2%');
    cy.findByText(t('admin.travelAssistant.privacy', {days: 90})).should('be.visible');
    expectCall(calls, 'GET', '/admin/travel-assistant').its('query').should('deep.include', {days: '14'});
  });

  it('lists the failures by cause and the busiest people by number only: no conversation, no message', () => {
    openAdmin('/admin/travel-assistant', route);

    cy.findByRole('table', {name: t('admin.travelAssistant.failures')}).within(() => {
      cy.findByText(t('admin.travelAssistant.codes.AI_TIMEOUT')).should('be.visible');
      cy.findByText('25').should('be.visible');
      // a cause the page has no text for shows its code
      cy.findAllByText('AI_SOMETHING_NEW').should('have.length', 2);
    });
    cy.findByRole('table', {name: t('admin.travelAssistant.topUsers')}).within(() => {
      cy.findByText('Nguyễn Văn A').should('be.visible');
      cy.findByText('80').should('be.visible');
      cy.findByText(t('admin.travelAssistant.unknownUser')).should('be.visible');
    });
    cy.findByRole('main').should('not.contain.text', 'Tối nay làm gì?');
  });

  it('shows the provider and its models, never a key; says when it is not set up', () => {
    openAdmin('/admin/travel-assistant', {'GET /admin/travel-assistant': {...travelOverview, provider: {name: 'Google Gemini', configured: false, models: []}}});

    stat(t('admin.travelAssistant.provider.name')).should('contain.text', 'Google Gemini');
    stat(t('admin.travelAssistant.provider.status')).should('contain.text', t('admin.travelAssistant.provider.missing'));
    stat(t('admin.travelAssistant.provider.models')).should('contain.text', t('admin.travelAssistant.none'));
    cy.findByRole('main').invoke('text').should('not.match', /api.?key/i);
  });

  it('says so when nobody used it, and shows no rate or time then', () => {
    openAdmin('/admin/travel-assistant', {
      'GET /admin/travel-assistant': {...travelOverview, failures: [], topUsers: [], stats: {...travelOverview.stats, failureRate: null, avgLatencyMs: null}},
    });

    cy.findByText(t('admin.travelAssistant.noFailures')).should('be.visible');
    cy.findByText(t('admin.travelAssistant.noUsage')).should('be.visible');
    stat(t('admin.travelAssistant.stats.failureRate')).should('contain.text', t('admin.travelAssistant.none'));
    stat(t('admin.travelAssistant.stats.latency')).should('contain.text', t('admin.travelAssistant.none'));
  });

  it('asks for the period that is chosen', () => {
    const calls = openAdmin('/admin/travel-assistant', route);
    cy.findByText(t('admin.travelAssistant.stats.conversations')).should('be.visible');

    cy.findByLabelText(t('admin.travelAssistant.period')).pick('7');

    cy.wrap(calls).should(list => expect(callsTo(list, 'GET', '/admin/travel-assistant').map(call => call.query.days)).to.deep.eq(['14', '7']));
  });

  it('exports the numbers as a PDF file', () => {
    const calls = openAdmin('/admin/travel-assistant', {...route, 'POST /admin/export/pdf': {}});
    cy.findByText(t('admin.travelAssistant.stats.conversations')).should('be.visible');
    const downloads = stubDownloads();

    cy.findByRole('button', {name: t('admin.common.export')}).click();

    cy.wrap(downloads).should(names => expect(names[0]).to.match(/\.pdf$/));
    expectCall(calls, 'POST', '/admin/export/pdf').its('body').should('include', {title: t('admin.export.travelAssistant.title')});
  });

  it('says it could not load, and loads again on request', () => {
    let attempts = 0;
    openAdmin('/admin/travel-assistant', {'GET /admin/travel-assistant': () => (attempts++ < 4 ? reply(500, {message: 'boom'}) : travelOverview)});

    cy.findByText(t('admin.users.errors.loadFailed'), {timeout: 20_000}).should('be.visible');
    cy.findByRole('button', {name: t('admin.common.refresh')}).click();

    cy.findByText(t('admin.travelAssistant.stats.conversations')).should('be.visible');
  });
});

describe('admin: Live Travel Copilot rules of use', () => {
  it('starts from what is saved, and cannot be saved before something changes', () => {
    openAdmin('/admin/travel-assistant', route);

    field('hourlyLimit').should('have.value', '30');
    field('dailyLimit').should('have.value', '150');
    field('timeoutSeconds').should('have.value', '25');
    enabled().should('be.checked');
    save().should('be.disabled');
    form().should('contain.text', t('admin.travelAssistant.settings.default', {value: 30}));
  });

  it('saves the new rules and says so', () => {
    const calls = openAdmin('/admin/travel-assistant', {...route, ...saveRoute});

    field('hourlyLimit').clear().type('20');
    enabled().click();
    cy.findByLabelText(t('admin.travelAssistant.settings.preferredModel')).pick('gemini-lite');
    save().click();

    expectCall(calls, 'PUT', '/admin/travel-assistant/settings')
      .its('body')
      .should('deep.equal', {enabled: false, hourlyLimit: 20, dailyLimit: 150, timeoutSeconds: 25, preferredModel: 'gemini-lite'});
    cy.findByText(t('admin.travelAssistant.settings.saved')).should('be.visible');
  });

  it('refuses numbers outside the bounds, and a day that allows less than an hour, without calling the server', () => {
    const calls = openAdmin('/admin/travel-assistant', {...route, ...saveRoute});

    field('timeoutSeconds').clear().type('3');
    field('hourlyLimit').clear().type('200');
    field('dailyLimit').clear().type('100');
    save().click();

    cy.findByText(t('admin.travelAssistant.errors.range', {min: 5, max: 60})).should('be.visible');
    cy.findByText(t('admin.travelAssistant.errors.dailyBelowHourly')).should('be.visible');
    field('timeoutSeconds').should('have.attr', 'aria-invalid', 'true');
    expectNoCall(calls, 'PUT');
  });

  it('shows the reason when the server refuses the rules, and keeps what was typed', () => {
    openAdmin('/admin/travel-assistant', {...route, 'PUT /admin/travel-assistant/settings': reply(400, {message: 'dailyLimit cannot be lower than hourlyLimit'})});

    field('hourlyLimit').clear().type('20');
    save().click();

    form().findByRole('alert').should('contain.text', 'dailyLimit cannot be lower than hourlyLimit');
    field('hourlyLimit').should('have.value', '20');
  });

  it('puts the saved values back with Reset', () => {
    openAdmin('/admin/travel-assistant', route);

    field('dailyLimit').clear().type('9');
    form().findByRole('button', {name: t('admin.settings.reset')}).click();

    field('dailyLimit').should('have.value', '150');
    save().should('be.disabled');
  });
});
