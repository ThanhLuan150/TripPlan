import {afterEach, beforeEach, describe, expect, it, vi, type MockInstance} from 'vitest';
import {travelAssistantApi} from '@/features/travelAssistant/api/travelAssistantApi';
import {copilotError} from '@/features/travelAssistant/errors';
import {api} from '@/lib/apiClient';
import {httpError, networkError} from '../../utils/render';
import {conversation, exchange, tripContext, userMessage} from '../../fixtures/travelAssistant';

const reply = (data: unknown) => ({data}) as never;
let get: MockInstance<typeof api.get>;
let post: MockInstance<typeof api.post>;
let patch: MockInstance<typeof api.patch>;
let del: MockInstance<typeof api.delete>;

beforeEach(() => {
  get = vi.spyOn(api, 'get');
  post = vi.spyOn(api, 'post');
  patch = vi.spyOn(api, 'patch');
  del = vi.spyOn(api, 'delete');
});
afterEach(() => vi.restoreAllMocks());

describe('travelAssistantApi (AI-008)', () => {
  it('reads what the Copilot works from for a trip', async () => {
    get.mockResolvedValue(reply(tripContext));

    await expect(travelAssistantApi.tripContext('t1')).resolves.toEqual(tripContext);

    expect(get).toHaveBeenCalledWith('/travel-assistant/trips/t1/context');
  });

  it('lists the conversations, of one trip or of all, and copes with a missing list', async () => {
    get.mockResolvedValueOnce(reply({conversations: [conversation()]})).mockResolvedValueOnce(reply({}));

    await expect(travelAssistantApi.list('t1')).resolves.toEqual([conversation()]);
    await expect(travelAssistantApi.list()).resolves.toEqual([]);

    expect(get).toHaveBeenNthCalledWith(1, '/travel-assistant/conversations', {params: {tripPlanId: 't1'}});
    expect(get).toHaveBeenNthCalledWith(2, '/travel-assistant/conversations', {params: undefined});
  });

  it('creates, opens, renames and deletes a conversation', async () => {
    post.mockResolvedValue(reply({conversation: conversation()}));
    get.mockResolvedValue(reply({conversation: conversation(), messages: [userMessage()]}));
    patch.mockResolvedValue(reply({conversation: conversation({title: 'Đà Lạt'})}));
    del.mockResolvedValue(reply({message: 'Conversation deleted'}));

    await expect(travelAssistantApi.create({tripPlanId: 't1', date: '2026-12-20'})).resolves.toEqual(conversation());
    await expect(travelAssistantApi.get('c1')).resolves.toEqual({conversation: conversation(), messages: [userMessage()]});
    await expect(travelAssistantApi.rename('c1', 'Đà Lạt')).resolves.toEqual(conversation({title: 'Đà Lạt'}));
    await expect(travelAssistantApi.remove('c1')).resolves.toEqual({message: 'Conversation deleted'});

    expect(post).toHaveBeenCalledWith('/travel-assistant/conversations', {tripPlanId: 't1', date: '2026-12-20'});
    expect(get).toHaveBeenCalledWith('/travel-assistant/conversations/c1');
    expect(patch).toHaveBeenCalledWith('/travel-assistant/conversations/c1', {title: 'Đà Lạt'});
    expect(del).toHaveBeenCalledWith('/travel-assistant/conversations/c1');
  });

  it('sends a message with its day, today and the places it points at', async () => {
    post.mockResolvedValue(reply(exchange()));
    const input = {message: 'Tối nay làm gì?', date: '2026-12-20', today: '2026-12-20', references: [{type: 'activity' as const, id: 'a2'}]};

    await expect(travelAssistantApi.send('c1', input)).resolves.toEqual(exchange());

    expect(post).toHaveBeenCalledWith('/travel-assistant/conversations/c1/messages', input);
  });
});

describe('copilotError: what went wrong, in words the person can act on', () => {
  it('tells how long to wait when the person asked too much (at least a minute)', () => {
    const wait = (retryAfterSeconds?: number) =>
      copilotError(httpError(429, {code: 'COPILOT_RATE_LIMITED', scope: 'hour', limit: 30, retryAfterSeconds}));

    expect(wait(125)).toEqual({key: 'copilot.errors.rateLimited', params: {minutes: 3}, retryable: true});
    expect(wait(5).params).toEqual({minutes: 1});
    expect(wait(undefined).params).toEqual({minutes: 1});
  });

  it('does not offer to retry when the assistant is switched off or the trip is no longer open to the person', () => {
    expect(copilotError(httpError(503, {code: 'COPILOT_DISABLED'}))).toEqual({key: 'copilot.errors.disabled', retryable: false});
    expect(copilotError(httpError(403, {code: 'TRIP_ACCESS_LOST'}))).toEqual({key: 'copilot.errors.accessLost', retryable: false});
  });

  it('checks the AI errors before the connection errors: a 503 of the AI is not a database problem', () => {
    expect(copilotError(httpError(504, {code: 'AI_TIMEOUT', retryable: true}))).toEqual({key: 'copilot.errors.timeout', retryable: true});
    expect(copilotError(httpError(503, {code: 'AI_BUSY'}))).toEqual({key: 'copilot.errors.provider', retryable: true});
    expect(copilotError(httpError(502, {code: 'AI_NO_ANSWER'}))).toEqual({key: 'copilot.errors.provider', retryable: true});
  });

  it.each([
    ['CONVERSATION_FULL', 'copilot.errors.full'],
    ['CONVERSATION_LIMIT', 'copilot.errors.limit'],
    ['MESSAGE_TOO_LONG', 'copilot.errors.tooLong'],
    ['INVALID_MESSAGE', 'copilot.errors.empty'],
    ['DATE_NOT_IN_TRIP', 'copilot.errors.context'],
    ['INVALID_REFERENCE', 'copilot.errors.context'],
  ])('%s is a refusal the person has to act on (no retry)', (code, key) => {
    expect(copilotError(httpError(400, {code}))).toEqual({key, retryable: false});
  });

  it('tells the network and database problems apart, and a conversation that is gone', () => {
    expect(copilotError(networkError())).toEqual({key: 'common.networkError', retryable: true});
    expect(copilotError(httpError(503, {}))).toEqual({key: 'common.databaseError', retryable: true});
    expect(copilotError(httpError(404, {}))).toEqual({key: 'copilot.errors.notFound', retryable: false});
  });

  it('says something went wrong otherwise, and offers a retry only for server-side or flagged errors', () => {
    expect(copilotError(httpError(500, {}))).toEqual({key: 'copilot.errors.generic', retryable: true});
    expect(copilotError(httpError(400, {}))).toEqual({key: 'copilot.errors.generic', retryable: false});
    expect(copilotError(httpError(400, {retryable: true}))).toEqual({key: 'copilot.errors.generic', retryable: true});
    expect(copilotError(new Error('boom'))).toEqual({key: 'copilot.errors.generic', retryable: true});
  });
});
