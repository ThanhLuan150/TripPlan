import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {travelAssistantApi} from '@/features/travelAssistant/api/travelAssistantApi';
import CopilotPage from '@/features/travelAssistant/pages/CopilotPage';
import {formatDate, toInputDate} from '@/lib/date';
import {httpError, LocationProbe, networkError, pending, renderWithProviders, t} from '../../utils/render';
import {assistantMessage, conversation, exchange, tripContext, userMessage} from '../../fixtures/travelAssistant';

vi.mock('@/features/travelAssistant/api/travelAssistantApi', () => ({
  travelAssistantApi: {tripContext: vi.fn(), list: vi.fn(), create: vi.fn(), get: vi.fn(), rename: vi.fn(), remove: vi.fn(), send: vi.fn()},
}));

const api = vi.mocked(travelAssistantApi);
const today = () => toInputDate(new Date());

beforeEach(() => {
  vi.resetAllMocks();
  api.tripContext.mockResolvedValue(tripContext);
  api.list.mockResolvedValue([]);
  api.create.mockResolvedValue(conversation({messageCount: 0, title: ''}));
  api.send.mockResolvedValue(exchange());
});

const page = (search = '') =>
  renderWithProviders(
    <>
      <CopilotPage />
      <LocationProbe />
    </>,
    {route: '/assistant/trips/t1/copilot', path: '/assistant/trips/:idTrip/copilot', search},
  );
const where = () => screen.getByTestId('location');
const box = () => screen.getByRole('textbox', {name: t('copilot.message')});
const send = () => screen.getByRole('button', {name: t('copilot.send')});
const ready = () => screen.findByTestId('copilot-context');
const choose = (user: ReturnType<typeof userEvent.setup>, name: string) =>
  user.click(within(screen.getByRole('option', {name})).getByRole('button'));
const ask = async (user: ReturnType<typeof userEvent.setup>, text = 'Tối nay làm gì?') => {
  await user.type(box(), text);
  await user.click(send());
};

describe('CopilotPage: the trip the Copilot works from', () => {
  it('shows the trip, what the assistant knows and does not know, and suggested questions', async () => {
    page();

    const context = await ready();
    expect(context).toHaveTextContent('Đà Lạt 3 ngày');
    expect(context).toHaveTextContent('Lâm Đồng');
    expect(context).toHaveTextContent(`${formatDate('2026-12-20')} - ${formatDate('2026-12-22')}`);
    expect(context).toHaveTextContent(t('copilot.context.counts', {days: 2, activities: 3}));
    expect(context).toHaveTextContent(`${t('copilot.context.focus')} ${t('copilot.wholeTrip')}`);
    expect(context).toHaveTextContent(t('copilot.context.noLiveData'));
    expect(within(context).getByRole('link', {name: /Đà Lạt 3 ngày/})).toHaveAttribute('href', '/assistant/trips/t1');
    expect(within(context).getByRole('link', {name: /Lâm Đồng/})).toHaveAttribute('href', `/destination/${encodeURIComponent('Lâm Đồng')}`);

    const empty = screen.getByTestId('copilot-empty');
    expect(empty).toHaveTextContent(t('copilot.empty.title', {name: 'Đà Lạt 3 ngày'}));
    for (const key of ['waiting', 'moreTime', 'prepare', 'afternoon']) {
      expect(within(empty).getByRole('button', {name: t(`copilot.suggestions.${key}`)})).toBeInTheDocument();
    }
    expect(api.tripContext).toHaveBeenCalledWith('t1');
    expect(api.list).not.toHaveBeenCalled();
    expect(screen.getByRole('button', {name: t('copilot.newConversation')})).toBeDisabled();
  });

  it('says how many days were left out of a very long plan, and shows a trip without dates', async () => {
    api.tripContext.mockResolvedValue({
      ...tripContext,
      trip: {...tripContext.trip, startDate: null, endDate: null},
      itinerary: {...tripContext.itinerary, omittedDays: 4},
    });
    page();

    const context = await ready();
    expect(context).toHaveTextContent(t('copilot.context.omitted', {count: 4}));
    expect(context).not.toHaveTextContent(formatDate('2026-12-20'));
  });

  it('shows a spinner while the trip loads', () => {
    api.tripContext.mockReturnValue(pending());
    page();

    expect(screen.queryByTestId('copilot-context')).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('says so when the trip cannot be opened, and lets the person retry or go back to the plans', async () => {
    api.tripContext.mockRejectedValueOnce(httpError(404)).mockResolvedValueOnce(tripContext);
    const user = userEvent.setup();
    page();

    expect(await screen.findByRole('alert')).toHaveTextContent(t('copilot.tripUnavailable'));
    expect(screen.getByRole('link', {name: t('copilot.backToPlans')})).toHaveAttribute('href', '/assistant/trips');
    await user.click(screen.getByRole('button', {name: t('copilot.retry')}));

    expect(await ready()).toBeInTheDocument();
    expect(api.tripContext).toHaveBeenCalledTimes(2);
  });
});

describe('CopilotPage: asking', () => {
  it('creates the conversation with the first question and shows the answer with its references and assumptions', async () => {
    let answer!: (value: ReturnType<typeof exchange>) => void;
    api.send.mockReturnValue(new Promise(resolve => (answer = resolve)));
    const user = userEvent.setup();
    page();
    await ready();

    await ask(user);

    // while the assistant works: the question is on screen with the typing indicator, nothing can be sent
    expect(await screen.findByTestId('copilot-typing')).toBeInTheDocument();
    expect(screen.getByText('Tối nay làm gì?')).toBeInTheDocument();
    expect(box()).toHaveValue('');
    expect(send()).toBeDisabled();
    expect(screen.queryByTestId('copilot-empty')).toBeNull();

    answer(exchange());

    expect(await screen.findByTestId('copilot-assistant-message')).toHaveTextContent('Bạn nên đi dạo Hồ Xuân Hương');
    expect(screen.queryByTestId('copilot-typing')).toBeNull();
    expect(screen.getByTestId('copilot-verified')).toBeInTheDocument();
    expect(screen.getByTestId('copilot-assumptions')).toHaveTextContent('Chợ đêm mở đến khuya');
    expect(screen.getAllByTestId('copilot-recommendation')).toHaveLength(2);
    expect(api.create).toHaveBeenCalledWith({tripPlanId: 't1'});
    expect(api.send).toHaveBeenCalledWith('c1', {message: 'Tối nay làm gì?', date: null, today: today()});
    expect(screen.getByRole('heading', {level: 1})).toHaveTextContent('Tối nay làm gì?');
    await waitFor(() => expect(where().dataset.search).toBe('?c=c1'));
    // the next question goes to the same conversation
    api.send.mockResolvedValue(exchange({userMessage: userMessage({id: 'm3'}), assistantMessage: assistantMessage({id: 'm4'})}));
    await ask(user, 'Còn ngày mai?');
    await waitFor(() => expect(api.send).toHaveBeenCalledTimes(2));
    expect(api.create).toHaveBeenCalledTimes(1);
    expect(vi.mocked(api.send).mock.calls[1][0]).toBe('c1');
    expect(await screen.findAllByTestId('copilot-assistant-message')).toHaveLength(2);
  });

  it('sends the day and the places the person chose, and starts the conversation on that day', async () => {
    const user = userEvent.setup();
    page();
    await ready();

    await user.click(screen.getByRole('button', {name: t('copilot.dayLabel')}));
    await choose(user, t('copilot.dayOption', {number: 2, date: formatDate('2026-12-21')}));
    expect(screen.getByTestId('copilot-context')).toHaveTextContent(t('copilot.context.day', {number: 2, date: formatDate('2026-12-21')}));
    await user.click(screen.getByRole('button', {name: t('copilot.placeLabel')}));
    await choose(user, t('copilot.placeOption', {number: 2, name: 'Thác Datanla'}));
    await ask(user, 'Mất bao lâu để đến đó?');

    await waitFor(() => expect(api.send).toHaveBeenCalled());
    expect(api.create).toHaveBeenCalledWith({tripPlanId: 't1', date: '2026-12-21'});
    expect(api.send).toHaveBeenCalledWith('c1', {
      message: 'Mất bao lâu để đến đó?',
      date: '2026-12-21',
      today: today(),
      references: [{type: 'activity', id: 'a3'}],
    });
    // what was pointed at is used up by the question
    await waitFor(() => expect(screen.queryByRole('list', {name: t('copilot.pointingAt')})).toBeNull());
  });

  it('sends a suggested question as it is', async () => {
    const user = userEvent.setup();
    page();
    await ready();

    await user.click(screen.getByRole('button', {name: t('copilot.suggestions.afternoon')}));

    await waitFor(() => expect(api.send).toHaveBeenCalled());
    expect(vi.mocked(api.send).mock.calls[0][1].message).toBe(t('copilot.suggestions.afternoon'));
    expect(await screen.findByTestId('copilot-assistant-message')).toBeInTheDocument();
  });

  it('keeps a draft the person was writing when a suggestion is used', async () => {
    const user = userEvent.setup();
    page();
    await ready();

    await user.type(box(), 'bản nháp');
    await user.click(screen.getByRole('button', {name: t('copilot.suggestions.waiting')}));

    await screen.findByTestId('copilot-assistant-message');
    expect(box()).toHaveValue('bản nháp');
  });

  it('starts over with the new conversation button, once there is something to start over from', async () => {
    const user = userEvent.setup();
    page();
    await ready();
    await ask(user);
    await screen.findByTestId('copilot-assistant-message');

    await user.click(screen.getByRole('button', {name: t('copilot.newConversation')}));

    expect(screen.getByTestId('copilot-empty')).toBeInTheDocument();
    expect(screen.queryByTestId('copilot-assistant-message')).toBeNull();
    await waitFor(() => expect(where().dataset.search).toBe(''));
    expect(screen.getByRole('heading', {level: 1})).toHaveTextContent(t('copilot.title'));
  });
});

describe('CopilotPage: when the answer fails (nothing is saved, so asking again sends the same question)', () => {
  it('shows what went wrong, brings the text back, and retries without creating another conversation', async () => {
    api.send.mockRejectedValueOnce(httpError(504, {code: 'AI_TIMEOUT', retryable: true})).mockResolvedValueOnce(exchange());
    const user = userEvent.setup();
    page();
    await ready();

    await ask(user);

    const failed = await screen.findByTestId('copilot-failed');
    expect(failed).toHaveTextContent(t('copilot.errors.timeout'));
    // the question stays on screen and in the box
    expect(screen.getByText('Tối nay làm gì?', {selector: 'p'})).toBeInTheDocument();
    expect(box()).toHaveValue('Tối nay làm gì?');

    await user.click(within(failed).getByRole('button', {name: t('copilot.retry')}));

    expect(await screen.findByTestId('copilot-assistant-message')).toBeInTheDocument();
    expect(screen.queryByTestId('copilot-failed')).toBeNull();
    expect(api.create).toHaveBeenCalledTimes(1);
    expect(api.send).toHaveBeenCalledTimes(2);
    expect(vi.mocked(api.send).mock.calls[1]).toEqual(vi.mocked(api.send).mock.calls[0]);
    // the retried question is not left in the box
    expect(box()).toHaveValue('');
  });

  it('keeps what the person typed meanwhile when a retry succeeds', async () => {
    api.send.mockRejectedValueOnce(httpError(502, {code: 'AI_NO_ANSWER', retryable: true})).mockResolvedValueOnce(exchange());
    const user = userEvent.setup();
    page();
    await ready();
    await ask(user);
    const failed = await screen.findByTestId('copilot-failed');

    await user.clear(box());
    await user.type(box(), 'một câu khác');
    await user.click(within(failed).getByRole('button', {name: t('copilot.retry')}));

    await screen.findByTestId('copilot-assistant-message');
    expect(box()).toHaveValue('một câu khác');
  });

  it('tells a person who asked too much how long to wait', async () => {
    api.send.mockRejectedValue(httpError(429, {code: 'COPILOT_RATE_LIMITED', scope: 'hour', limit: 30, retryAfterSeconds: 600}));
    const user = userEvent.setup();
    page();
    await ready();

    await ask(user);

    expect(await screen.findByTestId('copilot-failed')).toHaveTextContent(t('copilot.errors.rateLimited', {minutes: 10}));
  });

  it('offers no retry when the Copilot is switched off, and keeps the question in the box', async () => {
    api.send.mockRejectedValue(httpError(503, {code: 'COPILOT_DISABLED'}));
    const user = userEvent.setup();
    page();
    await ready();

    await ask(user);

    expect(await screen.findByTestId('copilot-failed')).toHaveTextContent(t('copilot.errors.disabled'));
    expect(screen.queryByRole('button', {name: t('copilot.retry')})).toBeNull();
    expect(box()).toHaveValue('Tối nay làm gì?');
  });

  it('shows a failure to start the conversation the same way, and sends nothing', async () => {
    api.create.mockRejectedValue(httpError(409, {code: 'CONVERSATION_LIMIT'}));
    const user = userEvent.setup();
    page();
    await ready();

    await ask(user);

    expect(await screen.findByTestId('copilot-failed')).toHaveTextContent(t('copilot.errors.limit'));
    expect(api.send).not.toHaveBeenCalled();
    await waitFor(() => expect(where().dataset.search).toBe(''));
  });

  it('shows a connection problem as one, with a retry', async () => {
    api.send.mockRejectedValue(networkError());
    const user = userEvent.setup();
    page();
    await ready();

    await ask(user);

    const failed = await screen.findByTestId('copilot-failed');
    expect(failed).toHaveTextContent(t('common.networkError'));
    expect(within(failed).getByRole('button', {name: t('copilot.retry')})).toBeInTheDocument();
  });
});

describe('CopilotPage: opening a saved conversation', () => {
  const saved = (over: Parameters<typeof conversation>[0] = {}) => ({
    conversation: conversation({selectedDate: '2026-12-20', ...over}),
    messages: [userMessage(), assistantMessage()],
  });

  it('loads its messages and its day, and carries on in the same conversation', async () => {
    api.get.mockResolvedValue(saved());
    const user = userEvent.setup();
    page('?c=c1');

    expect(await screen.findByTestId('copilot-assistant-message')).toBeInTheDocument();
    expect(screen.getByTestId('copilot-user-message')).toHaveTextContent('Tối nay làm gì?');
    expect(screen.getByRole('heading', {level: 1})).toHaveTextContent('Tối nay làm gì?');
    expect(screen.getByTestId('copilot-context')).toHaveTextContent(t('copilot.context.day', {number: 1, date: formatDate('2026-12-20')}));
    expect(api.get).toHaveBeenCalledWith('c1');

    await ask(user, 'Còn buổi sáng?');

    await waitFor(() => expect(api.send).toHaveBeenCalled());
    expect(api.create).not.toHaveBeenCalled();
    expect(api.send).toHaveBeenCalledWith('c1', {message: 'Còn buổi sáng?', date: '2026-12-20', today: today()});
  });

  it('shows placeholders while it loads, and cannot be used until it is there', async () => {
    api.get.mockReturnValue(pending());
    page('?c=c1');

    expect(await screen.findByRole('status', {name: t('copilot.loading')})).toBeInTheDocument();
    expect(send()).toBeDisabled();
  });

  it.each([
    [403, {code: 'TRIP_ACCESS_LOST'}, 'copilot.errors.accessLost', false],
    [404, {}, 'copilot.errors.notFound', false],
    [500, {}, 'copilot.errors.generic', true],
  ])('says why a conversation cannot be opened (%i)', async (status, body, key, retry) => {
    api.get.mockRejectedValue(httpError(status, body));
    page('?c=c1');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(t(key));
    expect(screen.queryByRole('button', {name: t('copilot.retry')}) !== null).toBe(retry);
    expect(screen.getByRole('textbox', {name: t('copilot.message')})).toBeInTheDocument();
    expect(send()).toBeDisabled();
  });

  it('tries again when loading failed on the server, and can start a new conversation instead', async () => {
    api.get.mockRejectedValueOnce(httpError(500)).mockResolvedValueOnce(saved());
    const user = userEvent.setup();
    page('?c=c1');

    await user.click(await screen.findByRole('button', {name: t('copilot.retry')}));
    expect(await screen.findByTestId('copilot-assistant-message')).toBeInTheDocument();

    api.get.mockRejectedValue(httpError(404));
    await user.click(screen.getByRole('button', {name: t('copilot.newConversation')}));
    expect(await screen.findByTestId('copilot-empty')).toBeInTheDocument();
    await waitFor(() => expect(where().dataset.search).toBe(''));
  });

  it('lets the person leave a conversation that cannot be opened for a new one', async () => {
    api.get.mockRejectedValue(httpError(403, {code: 'TRIP_ACCESS_LOST'}));
    const user = userEvent.setup();
    page('?c=c1');

    await user.click(within(await screen.findByRole('alert')).getByRole('button', {name: t('copilot.newConversation')}));

    expect(await screen.findByTestId('copilot-empty')).toBeInTheDocument();
  });

  it('opens on a day of the trip when it is asked for with ?day=', async () => {
    const user = userEvent.setup();
    page('?day=d2');

    expect(await screen.findByTestId('copilot-context')).toHaveTextContent(t('copilot.context.day', {number: 2, date: formatDate('2026-12-21')}));
    await ask(user, 'Mang gì cho ngày này?');
    await waitFor(() => expect(api.create).toHaveBeenCalledWith({tripPlanId: 't1', date: '2026-12-21'}));
  });

  it('ignores a day that is not in the trip', async () => {
    page('?day=nope');

    expect(await ready()).toHaveTextContent(`${t('copilot.context.focus')} ${t('copilot.wholeTrip')}`);
  });
});

describe('CopilotPage: the history of the trip', () => {
  const second = conversation({id: 'c2', title: 'Ngày thác', selectedDate: '2026-12-21'});

  it('opens another conversation from the drawer', async () => {
    api.list.mockResolvedValue([conversation(), second]);
    api.get.mockImplementation(async id =>
      id === 'c2'
        ? {conversation: second, messages: [userMessage({id: 'x1', content: 'Thác có đẹp không?', metadata: {}}), assistantMessage({id: 'x2', content: 'Đây là câu trả lời về thác.'})]}
        : {conversation: conversation(), messages: [userMessage()]},
    );
    const user = userEvent.setup();
    page('?c=c1');
    await screen.findByTestId('copilot-user-message');

    await user.click(screen.getByRole('button', {name: t('copilot.history')}));
    await user.click(await screen.findByRole('button', {name: /^Ngày thác/}));

    expect(await screen.findByText('Đây là câu trả lời về thác.')).toBeInTheDocument();
    expect(screen.queryByRole('complementary')).toBeNull();
    await waitFor(() => expect(where().dataset.search).toBe('?c=c2'));
    expect(screen.getByRole('heading', {level: 1})).toHaveTextContent('Ngày thác');
    expect(screen.getByTestId('copilot-context')).toHaveTextContent(t('copilot.context.day', {number: 2, date: formatDate('2026-12-21')}));
  });

  it('does nothing when the conversation that is already open is chosen', async () => {
    api.list.mockResolvedValue([conversation()]);
    api.get.mockResolvedValue({conversation: conversation(), messages: [userMessage()]});
    const user = userEvent.setup();
    page('?c=c1');
    await screen.findByTestId('copilot-user-message');

    await user.click(screen.getByRole('button', {name: t('copilot.history')}));
    await user.click(await screen.findByRole('button', {name: /^Tối nay làm gì\?/}));

    expect(api.get).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('copilot-user-message')).toBeInTheDocument();
  });

  it('starts a new conversation from the drawer', async () => {
    api.list.mockResolvedValue([conversation()]);
    api.get.mockResolvedValue({conversation: conversation(), messages: [userMessage()]});
    const user = userEvent.setup();
    page('?c=c1');
    await screen.findByTestId('copilot-user-message');

    await user.click(screen.getByRole('button', {name: t('copilot.history')}));
    const drawer = await screen.findByRole('complementary');
    await user.click(within(drawer).getByRole('button', {name: t('copilot.newConversation')}));

    expect(await screen.findByTestId('copilot-empty')).toBeInTheDocument();
    expect(screen.queryByRole('complementary')).toBeNull();
  });

  it('deletes the open conversation and goes back to a new one; renaming it changes the title', async () => {
    api.list.mockResolvedValue([conversation()]);
    api.get.mockResolvedValue({conversation: conversation(), messages: [userMessage()]});
    api.rename.mockResolvedValue(conversation({title: 'Đà Lạt'}));
    api.remove.mockResolvedValue({});
    const user = userEvent.setup();
    page('?c=c1');
    await screen.findByTestId('copilot-user-message');

    await user.click(screen.getByRole('button', {name: t('copilot.history')}));
    await user.click(await screen.findByRole('button', {name: t('copilot.rename.open', {name: 'Tối nay làm gì?'})}));
    const field = within(screen.getByRole('dialog')).getByRole('textbox');
    await user.clear(field);
    await user.type(field, 'Đà Lạt');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('copilot.rename.save')}));
    await waitFor(() => expect(screen.getByRole('heading', {level: 1})).toHaveTextContent('Đà Lạt'));

    await user.click(screen.getByRole('button', {name: t('copilot.delete.open', {name: 'Tối nay làm gì?'})}));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('common.delete')}));

    expect(await screen.findByTestId('copilot-empty', {}, {timeout: 5000})).toBeInTheDocument();
    expect(await screen.findByText(t('copilot.delete.done'))).toBeInTheDocument();
    await waitFor(() => expect(where().dataset.search).toBe(''));
  });

  it('keeps the screen when another conversation is renamed or deleted', async () => {
    api.list.mockResolvedValue([conversation(), second]);
    api.get.mockResolvedValue({conversation: conversation(), messages: [userMessage()]});
    api.rename.mockResolvedValue({...second, title: 'Thác'});
    api.remove.mockResolvedValue({});
    const user = userEvent.setup();
    page('?c=c1');
    await screen.findByTestId('copilot-user-message');

    await user.click(screen.getByRole('button', {name: t('copilot.history')}));
    await user.click(await screen.findByRole('button', {name: t('copilot.rename.open', {name: 'Ngày thác'})}));
    const field = within(screen.getByRole('dialog')).getByRole('textbox');
    await user.clear(field);
    await user.type(field, 'Thác');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('copilot.rename.save')}));
    await waitFor(() => expect(api.rename).toHaveBeenCalledWith('c2', 'Thác'));
    expect(screen.getByRole('heading', {level: 1})).toHaveTextContent('Tối nay làm gì?');

    await user.click(screen.getByRole('button', {name: t('copilot.delete.open', {name: 'Ngày thác'})}));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('common.delete')}));
    await waitFor(() => expect(api.remove).toHaveBeenCalledWith('c2'));
    expect(screen.getByTestId('copilot-user-message')).toBeInTheDocument();
  });
});
