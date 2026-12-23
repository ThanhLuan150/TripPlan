import {travelAssistantApi} from '../src/api';
import {api} from '../src/lib/apiClient';
import {copilotError, ymd} from '../src/lib/travelAssistant';

// AI-008 Live Travel Copilot: the API calls and the way a failure is put into words.
const get = jest.spyOn(api, 'get');
const post = jest.spyOn(api, 'post');
const patch = jest.spyOn(api, 'patch');
const del = jest.spyOn(api, 'delete');
const reply = (data: unknown) => ({data} as any);

afterEach(() => {
  get.mockReset();
  post.mockReset();
  patch.mockReset();
  del.mockReset();
});

const conversation = {id: 'c1', tripPlanId: 't1', title: 'Tối nay'};
const message = {id: 'm1', role: 'user', content: 'Hi', metadata: {}, createdAt: '2026-12-20T08:00:00Z'};

describe('travelAssistantApi', () => {
  it('reads the trip a question can point at', async () => {
    get.mockResolvedValue(reply({trip: {id: 't1'}, itinerary: {days: [], omittedDays: 0}}));

    await expect(travelAssistantApi.tripContext('t1')).resolves.toEqual({trip: {id: 't1'}, itinerary: {days: [], omittedDays: 0}});

    expect(get).toHaveBeenCalledWith('/travel-assistant/trips/t1/context');
  });

  it('lists the conversations of one trip (or all of them), and an empty answer is an empty list', async () => {
    get.mockResolvedValueOnce(reply({conversations: [conversation]})).mockResolvedValueOnce(reply({}));

    await expect(travelAssistantApi.list('t1')).resolves.toEqual([conversation]);
    await expect(travelAssistantApi.list()).resolves.toEqual([]);

    expect(get).toHaveBeenNthCalledWith(1, '/travel-assistant/conversations', {params: {tripPlanId: 't1'}});
    expect(get).toHaveBeenNthCalledWith(2, '/travel-assistant/conversations', {params: undefined});
  });

  it('creates, opens, renames and deletes a conversation', async () => {
    post.mockResolvedValue(reply({conversation}));
    get.mockResolvedValue(reply({conversation, messages: [message]}));
    patch.mockResolvedValue(reply({conversation: {...conversation, title: 'Mới'}}));
    del.mockResolvedValue(reply({message: 'Deleted'}));

    await expect(travelAssistantApi.create({tripPlanId: 't1', date: '2026-12-20'})).resolves.toEqual(conversation);
    await expect(travelAssistantApi.get('c1')).resolves.toEqual({conversation, messages: [message]});
    await expect(travelAssistantApi.rename('c1', 'Mới')).resolves.toEqual({...conversation, title: 'Mới'});
    await expect(travelAssistantApi.remove('c1')).resolves.toEqual({message: 'Deleted'});

    expect(post).toHaveBeenCalledWith('/travel-assistant/conversations', {tripPlanId: 't1', date: '2026-12-20'});
    expect(get).toHaveBeenCalledWith('/travel-assistant/conversations/c1');
    expect(patch).toHaveBeenCalledWith('/travel-assistant/conversations/c1', {title: 'Mới'});
    expect(del).toHaveBeenCalledWith('/travel-assistant/conversations/c1');
  });

  it('sends a message and returns the exchange', async () => {
    const exchange = {conversation, userMessage: message, assistantMessage: {...message, id: 'm2', role: 'assistant'}};
    post.mockResolvedValue(reply({message: 'ok', ...exchange}));
    const input = {message: 'Hi', date: null, today: '2026-12-20'};

    await expect(travelAssistantApi.send('c1', input)).resolves.toEqual(exchange);

    expect(post).toHaveBeenCalledWith('/travel-assistant/conversations/c1/messages', input);
  });
});

const failure = (status: number | undefined, body: object = {}) => ({
  isAxiosError: true,
  response: status === undefined ? undefined : {status, data: body},
});

describe('copilotError', () => {
  it('tells a person who asked too much how long to wait (at least a minute)', () => {
    expect(copilotError(failure(429, {code: 'COPILOT_RATE_LIMITED', retryAfterSeconds: 610}))).toEqual({
      key: 'copilot.errors.rateLimited',
      params: {minutes: 11},
      retryable: true,
    });
    expect(copilotError(failure(429, {code: 'COPILOT_RATE_LIMITED', retryAfterSeconds: 5})).params).toEqual({minutes: 1});
    expect(copilotError(failure(429, {code: 'COPILOT_RATE_LIMITED'})).params).toEqual({minutes: 1});
  });

  it('a switched-off Copilot is not a database problem (the backend answers 503), and cannot be retried', () => {
    expect(copilotError(failure(503, {code: 'COPILOT_DISABLED'}))).toEqual({key: 'copilot.errors.disabled', retryable: false});
  });

  it('a trip the person lost is final, a slow or unavailable AI can be tried again', () => {
    expect(copilotError(failure(403, {code: 'TRIP_ACCESS_LOST'}))).toEqual({key: 'copilot.errors.accessLost', retryable: false});
    expect(copilotError(failure(504, {code: 'AI_TIMEOUT'}))).toEqual({key: 'copilot.errors.timeout', retryable: true});
    expect(copilotError(failure(502, {code: 'AI_NO_ANSWER'}))).toEqual({key: 'copilot.errors.provider', retryable: true});
  });

  it.each([
    ['CONVERSATION_FULL', 'copilot.errors.full'],
    ['CONVERSATION_LIMIT', 'copilot.errors.limit'],
    ['MESSAGE_TOO_LONG', 'copilot.errors.tooLong'],
    ['INVALID_MESSAGE', 'copilot.errors.empty'],
    ['DATE_NOT_IN_TRIP', 'copilot.errors.context'],
    ['INVALID_REFERENCE', 'copilot.errors.context'],
  ])('%s has its own text and sending the same again would fail the same way', (code, key) => {
    expect(copilotError(failure(409, {code}))).toEqual({key, retryable: false});
  });

  it('tells a lost connection and a database that is down apart from the rest', () => {
    expect(copilotError(failure(undefined))).toEqual({key: 'common.networkError', retryable: true});
    expect(copilotError(failure(503))).toEqual({key: 'common.databaseError', retryable: true});
  });

  it('a conversation that is gone is final; other errors may be tried again when the server failed', () => {
    expect(copilotError(failure(404))).toEqual({key: 'copilot.errors.notFound', retryable: false});
    expect(copilotError(failure(500))).toEqual({key: 'copilot.errors.generic', retryable: true});
    expect(copilotError(failure(400))).toEqual({key: 'copilot.errors.generic', retryable: false});
    expect(copilotError(failure(400, {retryable: true})).retryable).toBe(true);
    expect(copilotError(new Error('boom'))).toEqual({key: 'copilot.errors.generic', retryable: true});
    expect(copilotError(undefined).key).toBe('copilot.errors.generic');
  });
});

describe('ymd', () => {
  it('writes a day as the backend reads it, at the place of the traveler', () => {
    expect(ymd(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(ymd(new Date(2026, 11, 31))).toBe('2026-12-31');
  });
});
