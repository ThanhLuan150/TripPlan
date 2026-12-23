import {
  assistantMessage,
  conversation,
  exchange,
  tripContext,
  userMessage,
} from '@/__tests__/fixtures/travelAssistant';
import {formatDate} from '@/lib/date';
import {tripDetail} from '../../support/fixtures';
import {callsTo, expectCall, expectNoCall, fixDate, mockApi, reply, signIn, t, visit} from '../../support/helpers';

// AI-008: the Live Travel Copilot, as a person uses it: from the trip page, a conversation about that trip, the
// answer with what is verified and what is assumed, history, retry, and what the page says when something is wrong.
const base = '/travel-assistant';
const QUESTION = 'Tối nay làm gì?';
const messagesOf = (id: string) => `POST ${base}/conversations/${id}/messages`;

// the answers of the API for a trip that can be opened, with nothing said yet
const routes = (extra: Record<string, unknown> = {}) => ({
  [`GET ${base}/trips/t1/context`]: tripContext,
  [`GET ${base}/conversations`]: {conversations: []},
  [`POST ${base}/conversations`]: {conversation: conversation({title: '', messageCount: 0})},
  [messagesOf('c1')]: exchange(),
  ...extra,
});

const noWeather = {weather: {available: false, reason: 'NO_LOCATION', provider: {name: 'Open-Meteo', url: 'https://open-meteo.com/'}, location: null, range: null, today: null, days: []}};
const noSpending = {currency: 'VND', count: 0, total: 0, budget: null, remaining: null, percentUsed: null, status: 'none', comparison: [], byCategory: [], byDay: []};
// the trip page, which the Copilot links to and is opened from (days have ids to point at)
const tripPage = {
  'GET /trip-plan/get-trip/t1': {tripDatas: {...tripDetail, dataTripDays: tripDetail.dataTripDays.map((day, index) => ({...day, _id: `d${index + 1}`}))}},
  'GET /trip-plan/t1/expenses': {currency: 'VND', total: 0, expenses: []},
  'GET /trip-plan/t1/expenses/summary': noSpending,
  'GET /trip-plan/t1/weather': noWeather,
};

const box = () => cy.findByRole('textbox', {name: t('copilot.message')});
const send = () => cy.findByRole('button', {name: t('copilot.send')});
const ask = (text = QUESTION) => {
  box().type(text);
  send().click();
};
// the app's own dropdown: open it from its button, then choose the option by its text
const choose = (label: string, option: string) => {
  cy.findByRole('button', {name: label}).click();
  cy.findByRole('option', {name: option}).find('button').click();
};
const context = () => cy.findByTestId('copilot-context');

describe('Live Travel Copilot: entry points', () => {
  beforeEach(() => {
    signIn();
  });

  it('opens from the trip page, about that trip, with questions to start from', () => {
    mockApi({...routes(), ...tripPage});
    visit('/assistant/trips/t1');

    cy.findByRole('button', {name: t('copilot.open')}).click();

    cy.location('pathname').should('eq', '/assistant/trips/t1/copilot');
    context().should('contain.text', 'Đà Lạt 3 ngày').and('contain.text', 'Lâm Đồng');
    context().should('contain.text', t('copilot.context.counts', {days: 2, activities: 3}));
    // what it knows and what it does not (no live data without a provider)
    context().should('contain.text', t('copilot.context.noLiveData'));
    cy.findByTestId('copilot-empty').should('contain.text', t('copilot.empty.title', {name: 'Đà Lạt 3 ngày'}));
    for (const key of ['waiting', 'moreTime', 'prepare', 'afternoon']) {
      cy.findByRole('button', {name: t(`copilot.suggestions.${key}`)}).should('be.visible');
    }
    // nothing to send, and no conversation exists until the first question
    send().should('be.disabled');
    cy.findByRole('button', {name: t('copilot.newConversation')}).should('be.disabled');
  });

  it('a day of the trip has its own "ask about this day": the Copilot opens on that day', () => {
    const calls = mockApi({...routes(), ...tripPage});
    visit('/assistant/trips/t1');

    cy.findAllByRole('button', {name: t('copilot.askAboutDay')}).first().click();

    cy.location('pathname').should('eq', '/assistant/trips/t1/copilot');
    cy.location('search').should('eq', '?day=d1');
    context().should('contain.text', t('copilot.context.day', {number: 1, date: formatDate('2026-12-20')}));
    ask('Mang gì cho ngày này?');
    expectCall(calls, 'POST', `${base}/conversations`).its('body').should('deep.equal', {tripPlanId: 't1', date: '2026-12-20'});
  });

  it('says so when the trip cannot be opened, and can try again or go back to the plans', () => {
    let attempts = 0;
    mockApi(
      routes({
        [`GET ${base}/trips/t1/context`]: () => (attempts++ === 0 ? reply(404, {message: 'Trip not found'}) : tripContext),
      }),
    );
    visit('/assistant/trips/t1/copilot');

    cy.findByRole('alert').should('contain.text', t('copilot.tripUnavailable'));
    cy.findByRole('link', {name: t('copilot.backToPlans')}).should('have.attr', 'href', '/assistant/trips');
    cy.findByRole('button', {name: t('copilot.retry')}).click();

    context().should('contain.text', 'Đà Lạt 3 ngày');
  });
});

describe('Live Travel Copilot: asking', () => {
  beforeEach(() => {
    signIn();
    fixDate(new Date(2026, 11, 20, 10, 0));
  });

  it('starts the conversation with the first question and shows the answer: references, recommendations, assumptions', () => {
    const calls = mockApi(routes());
    visit('/assistant/trips/t1/copilot');

    ask();

    cy.findByTestId('copilot-user-message').should('contain.text', QUESTION);
    cy.findByTestId('copilot-assistant-message').should('contain.text', 'Bạn nên đi dạo Hồ Xuân Hương');
    box().should('have.value', '');
    // verified: tied to the real itinerary; assumed: what the AI supposed, listed apart
    cy.findByTestId('copilot-verified').should('be.visible');
    cy.findByTestId('copilot-assumptions').should('contain.text', 'Chợ đêm mở đến khuya');
    cy.findAllByTestId('copilot-recommendation').should('have.length', 2);
    cy.findAllByTestId('copilot-recommendation').first().should('contain.text', 'Dạo hồ Xuân Hương').and('contain.text', 'Nằm ngay trong ngày 1 của bạn');
    cy.findAllByTestId('copilot-recommendation').last().should('contain.text', 'Phương án nếu trời mưa');
    // the title of the conversation is the first question, and the address keeps it
    cy.findByRole('heading', {level: 1}).should('contain.text', QUESTION);
    cy.location('search').should('eq', '?c=c1');

    expectCall(calls, 'POST', `${base}/conversations`).its('body').should('deep.equal', {tripPlanId: 't1'});
    expectCall(calls, 'POST', `${base}/conversations/c1/messages`).its('body').should('deep.equal', {message: QUESTION, date: null, today: '2026-12-20'});
  });

  it('the next question goes to the same conversation; the box accepts Enter, and Shift+Enter adds a line', () => {
    const calls = mockApi(routes());
    visit('/assistant/trips/t1/copilot');
    ask();
    cy.findByTestId('copilot-assistant-message').should('be.visible');

    box().type('dòng 1{shift}{enter}dòng 2').should('have.value', 'dòng 1\ndòng 2');
    box().clear().type('Còn ngày mai?{enter}');

    expectCall(calls, 'POST', `${base}/conversations/c1/messages`, 2).its('body').should('deep.include', {message: 'Còn ngày mai?'});
    cy.wrap(calls).should(list => expect(callsTo(list, 'POST', `${base}/conversations`)).to.have.length(1));
  });

  it('a suggested question sends itself', () => {
    const calls = mockApi(routes());
    visit('/assistant/trips/t1/copilot');

    cy.findByRole('button', {name: t('copilot.suggestions.afternoon')}).click();

    cy.findByTestId('copilot-assistant-message').should('be.visible');
    expectCall(calls, 'POST', `${base}/conversations/c1/messages`).its('body').should('deep.include', {message: t('copilot.suggestions.afternoon')});
  });

  it('asks about a chosen day and a chosen place, and says what the question points at', () => {
    const calls = mockApi(routes());
    visit('/assistant/trips/t1/copilot');

    choose(t('copilot.dayLabel'), t('copilot.dayOption', {number: 2, date: formatDate('2026-12-21')}));
    context().should('contain.text', t('copilot.context.day', {number: 2, date: formatDate('2026-12-21')}));
    choose(t('copilot.placeLabel'), t('copilot.placeOption', {number: 2, name: 'Thác Datanla'}));
    cy.findByRole('list', {name: t('copilot.pointingAt')}).should('contain.text', 'Thác Datanla');
    ask('Mất bao lâu để đến đó?');

    expectCall(calls, 'POST', `${base}/conversations`).its('body').should('deep.equal', {tripPlanId: 't1', date: '2026-12-21'});
    expectCall(calls, 'POST', `${base}/conversations/c1/messages`)
      .its('body')
      .should('deep.equal', {message: 'Mất bao lâu để đến đó?', date: '2026-12-21', today: '2026-12-20', references: [{type: 'activity', id: 'a3'}]});
    // used up by the question
    cy.findByRole('list', {name: t('copilot.pointingAt')}).should('not.exist');
  });

  it('a place in the answer opens that day of the trip; its destination has its own page', () => {
    mockApi({...routes(), ...tripPage});
    visit('/assistant/trips/t1/copilot');
    ask();

    cy.findByTestId('copilot-assistant-message')
      .findAllByRole('link', {name: /Hồ Xuân Hương/})
      .first()
      .should('have.attr', 'href', '/assistant/trips/t1?day=d1');
    cy.findAllByRole('link', {name: t('copilot.reference.openDestination', {name: 'Phường 1'})}).first().should('have.attr', 'href', `/destination/${encodeURIComponent('Phường 1')}`);

    cy.findByTestId('copilot-assistant-message').findAllByRole('link', {name: /Hồ Xuân Hương/}).first().click();
    cy.location('pathname').should('eq', '/assistant/trips/t1');
  });

  it('starts over with a new conversation', () => {
    mockApi(routes());
    visit('/assistant/trips/t1/copilot');
    ask();
    cy.findByTestId('copilot-assistant-message').should('be.visible');

    cy.findByRole('button', {name: t('copilot.newConversation')}).click();

    cy.findByTestId('copilot-empty').should('be.visible');
    cy.findByTestId('copilot-assistant-message').should('not.exist');
    cy.location('search').should('eq', '');
  });

  it('refuses a message that is too long, and does not send an empty one', () => {
    const calls = mockApi(routes());
    visit('/assistant/trips/t1/copilot');

    box().type('   ');
    send().should('be.disabled');
    // too long to type one key at a time: the text is put in the box the way a paste does
    box().then(($box) => {
      const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
      setValue.call($box[0], 'x'.repeat(1001));
      $box[0].dispatchEvent(new Event('input', {bubbles: true}));
    });
    cy.findByText(t('copilot.errors.tooLong', {max: 1000})).should('be.visible');
    send().should('be.disabled');
    expectNoCall(calls, 'POST');
  });
});

describe('Live Travel Copilot: when the answer fails nothing is saved, so asking again sends the same question', () => {
  beforeEach(() => {
    signIn();
    fixDate(new Date(2026, 11, 20, 10, 0));
  });

  it('shows what went wrong, keeps the question in the box, and retries without a second conversation', () => {
    let attempts = 0;
    const calls = mockApi(
      routes({[messagesOf('c1')]: () => (attempts++ === 0 ? reply(504, {message: 'timeout', code: 'AI_TIMEOUT', retryable: true}) : exchange())}),
    );
    visit('/assistant/trips/t1/copilot');

    ask();

    cy.findByTestId('copilot-failed').should('contain.text', t('copilot.errors.timeout'));
    box().should('have.value', QUESTION);
    cy.findByTestId('copilot-failed').findByRole('button', {name: t('copilot.retry')}).click();

    cy.findByTestId('copilot-assistant-message').should('be.visible');
    cy.findByTestId('copilot-failed').should('not.exist');
    box().should('have.value', '');
    cy.wrap(calls).should(list => {
      expect(callsTo(list, 'POST', `${base}/conversations`)).to.have.length(1);
      const sent = callsTo(list, 'POST', `${base}/conversations/c1/messages`);
      expect(sent).to.have.length(2);
      expect(sent[1].body).to.deep.equal(sent[0].body);
    });
  });

  it('tells a person who asked too much how long to wait', () => {
    mockApi(routes({[messagesOf('c1')]: reply(429, {message: 'slow down', code: 'COPILOT_RATE_LIMITED', scope: 'hour', limit: 30, retryAfterSeconds: 600})}));
    visit('/assistant/trips/t1/copilot');

    ask();

    cy.findByTestId('copilot-failed').should('contain.text', t('copilot.errors.rateLimited', {minutes: 10}));
  });

  it('offers no retry when the Copilot is switched off, and keeps the question', () => {
    mockApi(routes({[`POST ${base}/conversations`]: reply(503, {message: 'off', code: 'COPILOT_DISABLED'})}));
    visit('/assistant/trips/t1/copilot');

    ask();

    cy.findByTestId('copilot-failed').should('contain.text', t('copilot.errors.disabled'));
    cy.findByRole('button', {name: t('copilot.retry')}).should('not.exist');
    box().should('have.value', QUESTION);
  });

  it('says a provider failure can be retried', () => {
    mockApi(routes({[messagesOf('c1')]: reply(502, {message: 'bad gateway', code: 'AI_ERROR', retryable: true})}));
    visit('/assistant/trips/t1/copilot');

    ask();

    cy.findByTestId('copilot-failed').should('contain.text', t('copilot.errors.provider')).findByRole('button', {name: t('copilot.retry')}).should('be.visible');
  });
});

describe('Live Travel Copilot: conversations and history', () => {
  const second = conversation({id: 'c2', title: 'Ngày thác', selectedDate: '2026-12-21'});
  const saved = {conversation: conversation(), messages: [userMessage(), assistantMessage()]};

  beforeEach(() => {
    signIn();
  });

  it('opens a saved conversation from the address, with its messages and its day', () => {
    const calls = mockApi(routes({[`GET ${base}/conversations/c1`]: {...saved, conversation: conversation({selectedDate: '2026-12-20'})}}));
    visit('/assistant/trips/t1/copilot?c=c1');

    cy.findByTestId('copilot-user-message').should('contain.text', QUESTION);
    cy.findByTestId('copilot-assistant-message').should('contain.text', 'Bạn nên đi dạo Hồ Xuân Hương');
    context().should('contain.text', t('copilot.context.day', {number: 1, date: formatDate('2026-12-20')}));

    ask('Còn buổi sáng?');
    expectCall(calls, 'POST', `${base}/conversations/c1/messages`).its('body').should('deep.include', {message: 'Còn buổi sáng?', date: '2026-12-20'});
    cy.wrap(calls).should(list => expect(callsTo(list, 'POST', `${base}/conversations`)).to.have.length(0));
  });

  const unavailable: [number, Record<string, unknown>, string][] = [
    [403, {code: 'TRIP_ACCESS_LOST'}, 'copilot.errors.accessLost'],
    [404, {}, 'copilot.errors.notFound'],
  ];
  unavailable.forEach(([status, body, key]) => {
    it(`says why a conversation cannot be opened (${status}), and lets the person start a new one`, () => {
      mockApi(routes({[`GET ${base}/conversations/c1`]: reply(status, {message: 'no', ...body})}));
      visit('/assistant/trips/t1/copilot?c=c1');

      cy.findByRole('alert').should('contain.text', t(key));
      send().should('be.disabled');
      cy.findByRole('alert').findByRole('button', {name: t('copilot.newConversation')}).click();
      cy.findByTestId('copilot-empty').should('be.visible');
    });
  });

  it('lists the conversations of this trip and opens another one', () => {
    const calls = mockApi(
      routes({
        [`GET ${base}/conversations`]: {conversations: [conversation(), second]},
        [`GET ${base}/conversations/c1`]: saved,
        [`GET ${base}/conversations/c2`]: {
          conversation: second,
          messages: [userMessage({id: 'x1', content: 'Thác có đẹp không?', metadata: {}}), assistantMessage({id: 'x2', content: 'Đây là câu trả lời về thác.'})],
        },
      }),
    );
    visit('/assistant/trips/t1/copilot?c=c1');
    cy.findByTestId('copilot-user-message').should('be.visible');

    cy.findByRole('button', {name: t('copilot.history')}).click();
    cy.findByRole('complementary').should('contain.text', 'Ngày thác').and('contain.text', QUESTION);
    cy.findByRole('button', {name: /^Ngày thác/}).click();

    cy.findByText('Đây là câu trả lời về thác.').should('be.visible');
    cy.findByRole('complementary').should('not.exist');
    cy.location('search').should('eq', '?c=c2');
    cy.findByRole('heading', {level: 1}).should('contain.text', 'Ngày thác');
    context().should('contain.text', t('copilot.context.day', {number: 2, date: formatDate('2026-12-21')}));
    // the list was asked for this trip only
    cy.wrap(calls).should(list => expect(callsTo(list, 'GET', `${base}/conversations`)[0].query).to.deep.include({tripPlanId: 't1'}));
  });

  it('renames a conversation; the title changes on the screen', () => {
    let items = [conversation(), second];
    const calls = mockApi(
      routes({
        [`GET ${base}/conversations`]: () => ({conversations: items}),
        [`GET ${base}/conversations/c1`]: saved,
        [`PATCH ${base}/conversations/c1`]: (call: {body: unknown}) => {
          const title = (call.body as {title: string}).title;
          items = items.map(item => (item.id === 'c1' ? {...item, title} : item));
          return {conversation: {...conversation(), title}};
        },
      }),
    );
    visit('/assistant/trips/t1/copilot?c=c1');
    cy.findByTestId('copilot-user-message').should('be.visible');

    cy.findByRole('button', {name: t('copilot.history')}).click();
    cy.findByRole('button', {name: t('copilot.rename.open', {name: QUESTION})}).click();
    cy.findByRole('dialog').findByRole('textbox').clear().type('Đà Lạt');
    cy.findByRole('dialog').findByRole('button', {name: t('copilot.rename.save')}).click();

    expectCall(calls, 'PATCH', `${base}/conversations/c1`).its('body').should('deep.equal', {title: 'Đà Lạt'});
    cy.findByRole('heading', {level: 1}).should('contain.text', 'Đà Lạt');
  });

  it('does not rename to an empty title', () => {
    const calls = mockApi(routes({[`GET ${base}/conversations`]: {conversations: [conversation()]}, [`GET ${base}/conversations/c1`]: saved}));
    visit('/assistant/trips/t1/copilot?c=c1');
    cy.findByTestId('copilot-user-message').should('be.visible');

    cy.findByRole('button', {name: t('copilot.history')}).click();
    cy.findByRole('button', {name: t('copilot.rename.open', {name: QUESTION})}).click();
    cy.findByRole('dialog').findByRole('textbox').clear();
    cy.findByRole('dialog').findByRole('button', {name: t('copilot.rename.save')}).click();

    cy.findByRole('dialog').should('contain.text', t('copilot.rename.empty'));
    expectNoCall(calls, 'PATCH');
  });

  it('asks before deleting (in the app, not the browser); cancel keeps it, confirm deletes it and starts a new one', () => {
    let items = [conversation(), second];
    const calls = mockApi(
      routes({
        [`GET ${base}/conversations`]: () => ({conversations: items}),
        [`GET ${base}/conversations/c1`]: saved,
        [`DELETE ${base}/conversations/c1`]: () => {
          items = items.filter(item => item.id !== 'c1');
          return {message: 'Conversation deleted'};
        },
      }),
    );
    cy.on('window:confirm', () => {
      throw new Error('the browser confirm must not be used');
    });
    visit('/assistant/trips/t1/copilot?c=c1');
    cy.findByTestId('copilot-user-message').should('be.visible');

    cy.findByRole('button', {name: t('copilot.history')}).click();
    cy.findByRole('button', {name: t('copilot.delete.open', {name: QUESTION})}).click();
    cy.findByRole('dialog').should('contain.text', t('copilot.delete.text', {title: QUESTION})).findByRole('button', {name: t('common.cancel')}).click();
    expectNoCall(calls, 'DELETE');
    cy.findByTestId('copilot-user-message').should('be.visible');

    cy.findByRole('button', {name: t('copilot.delete.open', {name: QUESTION})}).click();
    cy.findByRole('dialog').findByRole('button', {name: t('common.delete')}).click();

    expectCall(calls, 'DELETE', `${base}/conversations/c1`);
    cy.findByText(t('copilot.delete.done')).should('be.visible');
    // the open conversation is gone: the page goes back to a new one
    cy.findByTestId('copilot-empty').should('be.visible');
    cy.location('search').should('eq', '');
    // the other conversation is still in the history
    cy.findByRole('button', {name: t('copilot.history')}).click();
    cy.findByRole('button', {name: /^Ngày thác/}).should('be.visible');
    cy.findByRole('button', {name: t('copilot.delete.open', {name: QUESTION})}).should('not.exist');
  });

  it('says so when there is no history, and when it cannot be loaded; it can be loaded again', () => {
    let attempts = 0;
    mockApi(routes({[`GET ${base}/conversations`]: () => (attempts++ === 0 ? reply(500, {message: 'boom'}) : {conversations: []})}));
    visit('/assistant/trips/t1/copilot');

    cy.findByRole('button', {name: t('copilot.history')}).click();
    cy.findByRole('complementary').should('contain.text', t('copilot.historyFailed'));
    cy.findByRole('complementary').findByRole('button', {name: t('copilot.retry')}).click();

    cy.findByRole('complementary').should('contain.text', t('copilot.noHistory'));
  });
});
