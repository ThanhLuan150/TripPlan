import {Text, TextInput, TouchableOpacity} from 'react-native';
import {travelAssistantApi} from '../src/api';
import TripCopilot from '../src/screens/TripCopilot';
import i18n from '../src/i18n';
import {subscribeAlert} from '../src/lib/alert';
import {formatDate} from '../src/lib/date';
import {ymd} from '../src/lib/travelAssistant';
import {nav, resetNav, route} from './helpers/nav';
import {
  assistantMessage,
  conversation,
  exchange,
  httpError,
  tripContext,
  userMessage,
} from './helpers/copilot';
import {act, allText, flush, press, pressText, renderApp} from './helpers/render';

jest.mock('@react-navigation/native', () => require('./helpers/nav').navModule);
// its animation never ends: a test that leaves the assistant "typing" would keep the process alive
jest.mock('../src/components/TypingDots', () => ({__esModule: true, default: () => null}));
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  travelAssistantApi: {
    tripContext: jest.fn(),
    list: jest.fn(),
    create: jest.fn(),
    get: jest.fn(),
    rename: jest.fn(),
    remove: jest.fn(),
    send: jest.fn(),
  },
}));

const api = travelAssistantApi as jest.Mocked<typeof travelAssistantApi>;
const t = (key: string, opts?: object) => (i18n.t as any)(key, opts) as string;
const date = (iso: string) => formatDate(iso, i18n.language);
type Tree = ReturnType<typeof renderApp>;

const mount = async (params: Record<string, unknown> = {}) => {
  resetNav({id: 't1', ...params});
  const tree = renderApp(<TripCopilot />);
  await flush();
  return tree;
};
const allText2 = (n: any) => n.findAllByType(Text).map((x: any) => [x.props.children].flat(Infinity).join('')).join('');
const byLabel = (tree: Tree, label: string) =>
  tree.root.findAll(n => n.type === TouchableOpacity && n.props.accessibilityLabel === label)[0];
const byId = (tree: Tree, testID: string) => tree.root.findAll(n => n.props.testID === testID && typeof n.type === 'string');
const box = (tree: Tree) => tree.root.findAllByType(TextInput).find(n => n.props.accessibilityLabel === t('copilot.message'))!;
const write = (tree: Tree, text: string) => act(() => box(tree).props.onChangeText(text));
const sendButton = (tree: Tree) => byLabel(tree, t('copilot.send'));
const ask = async (tree: Tree, text = 'Tối nay làm gì?') => {
  write(tree, text);
  press(sendButton(tree));
  await flush();
};
const today = () => ymd(new Date());

let alerts: any[] = [];
let off: () => void;
beforeEach(() => {
  jest.resetAllMocks();
  alerts = [];
  off = subscribeAlert(a => alerts.push(a));
  api.tripContext.mockResolvedValue(tripContext);
  api.list.mockResolvedValue([]);
  api.create.mockResolvedValue(conversation({messageCount: 0, title: ''}));
  api.send.mockResolvedValue(exchange());
});
afterEach(() => off());

describe('TripCopilot: the trip the Copilot works from', () => {
  it('shows the trip, what the assistant knows and does not know, and the suggested questions', async () => {
    const tree = await mount();

    expect(api.tripContext).toHaveBeenCalledWith('t1');
    expect(byId(tree, 'copilot-context')).toHaveLength(1);
    const text = allText(tree);
    expect(text).toContain('Đà Lạt 3 ngày');
    expect(text).toContain(t('copilot.context.counts', {days: 2, activities: 3}));
    expect(text).toContain(t('copilot.context.noLiveData'));
    expect(text).toContain(t('copilot.title'));
    expect(text).toContain(t('copilot.empty.title', {name: 'Đà Lạt 3 ngày'}));
    for (const key of ['waiting', 'moreTime', 'prepare', 'afternoon']) {
      expect(text).toContain(t(`copilot.suggestions.${key}`));
    }
    // nothing to start over from yet
    expect(api.list).not.toHaveBeenCalled();
  });

  it('shows a spinner while the trip loads', async () => {
    api.tripContext.mockReturnValue(new Promise(() => undefined));
    const tree = await mount();

    expect(byId(tree, 'copilot-context')).toHaveLength(0);
    expect(tree.root.findAllByType(TextInput)).toHaveLength(0);
  });

  it('says so when the trip cannot be opened, and tries again or goes back', async () => {
    api.tripContext.mockRejectedValueOnce(httpError(404)).mockResolvedValueOnce(tripContext);
    const tree = await mount();

    expect(allText(tree)).toContain(t('copilot.tripUnavailable'));
    press(tree.root.findAll(n => n.type === TouchableOpacity && !n.props.accessibilityRole && n.props.onPress)[0]);
    expect(nav.goBack).toHaveBeenCalledTimes(1);

    pressText(tree, t('copilot.retry'));
    await flush();

    expect(api.tripContext).toHaveBeenCalledTimes(2);
    expect(byId(tree, 'copilot-context')).toHaveLength(1);
  });

  it('the back button goes back to the trip', async () => {
    const tree = await mount();

    press(tree.root.findAll(n => n.type === TouchableOpacity && n.props.onPress && !n.props.accessibilityRole && !n.props.accessibilityLabel)[0]);

    expect(nav.goBack).toHaveBeenCalledTimes(1);
  });
});

describe('TripCopilot: asking', () => {
  it('creates the conversation with the first question and shows the answer, its references and assumptions', async () => {
    let answer!: (value: ReturnType<typeof exchange>) => void;
    api.send.mockReturnValue(new Promise(resolve => (answer = resolve)));
    const tree = await mount();

    await ask(tree);

    // while the assistant works: the question is on screen with the typing dots, nothing can be sent
    expect(byId(tree, 'copilot-typing')).toHaveLength(1);
    expect(allText(tree)).toContain('Tối nay làm gì?');
    expect(box(tree).props.value).toBe('');
    expect(sendButton(tree).props.disabled).toBe(true);
    expect(byId(tree, 'copilot-empty')).toHaveLength(0);

    await act(async () => answer(exchange()));
    await flush();

    expect(byId(tree, 'copilot-typing')).toHaveLength(0);
    expect(byId(tree, 'copilot-assistant-message')).toHaveLength(1);
    expect(byId(tree, 'copilot-verified')).toHaveLength(1);
    expect(byId(tree, 'copilot-assumptions')).toHaveLength(1);
    expect(byId(tree, 'copilot-recommendation')).toHaveLength(2);
    expect(api.create).toHaveBeenCalledWith({tripPlanId: 't1'});
    expect(api.send).toHaveBeenCalledWith('c1', {message: 'Tối nay làm gì?', date: null, today: today()});
    expect(allText(tree)).toContain('Bạn nên đi dạo Hồ Xuân Hương');
    expect(api.list).not.toHaveBeenCalled();

    // the next question goes to the same conversation
    api.send.mockResolvedValue(exchange({userMessage: userMessage({id: 'm3'}), assistantMessage: assistantMessage({id: 'm4'})}));
    await ask(tree, 'Còn ngày mai?');
    expect(api.create).toHaveBeenCalledTimes(1);
    expect(api.send).toHaveBeenLastCalledWith('c1', {message: 'Còn ngày mai?', date: null, today: today()});
    expect(byId(tree, 'copilot-assistant-message')).toHaveLength(2);
  });

  it('sends the day and the places the person chose, and starts the conversation on that day', async () => {
    const tree = await mount();

    press(byLabel(tree, t('copilot.options')));
    const open = (placeholder: string) =>
      press(
        tree.root
          .findAllByType(TextInput)
          .find(n => n.props.placeholder === placeholder)!
          .parent!.parent!.findAll(n => n.props.accessibilityRole === 'button' && n.props.onPress)[0],
      );
    open(t('copilot.wholeTrip'));
    pressText(tree, t('copilot.dayOption', {number: 2, date: date('2026-12-21')}));
    expect(allText(tree)).toContain(t('copilot.context.day', {number: 2, date: date('2026-12-21')}));
    open(t('copilot.pickPlace'));
    pressText(tree, t('copilot.placeOption', {number: 2, name: 'Thác Datanla'}));
    await ask(tree, 'Mất bao lâu để đến đó?');

    expect(api.create).toHaveBeenCalledWith({tripPlanId: 't1', date: '2026-12-21'});
    expect(api.send).toHaveBeenCalledWith('c1', {
      message: 'Mất bao lâu để đến đó?',
      date: '2026-12-21',
      today: today(),
      references: [{type: 'activity', id: 'a3'}],
    });
    // what was pointed at is used up by the question
    expect(byLabel(tree, t('copilot.removePlace', {name: 'Thác Datanla'}))).toBeUndefined();
  });

  it('sends a suggested question as it is, and keeps a draft that was being written', async () => {
    const tree = await mount();
    write(tree, 'bản nháp');

    pressText(tree, t('copilot.suggestions.afternoon'));
    await flush();

    expect(api.send.mock.calls[0][1].message).toBe(t('copilot.suggestions.afternoon'));
    expect(byId(tree, 'copilot-assistant-message')).toHaveLength(1);
    expect(box(tree).props.value).toBe('bản nháp');
  });

  it('does not send a question that is only blanks', async () => {
    const tree = await mount();

    write(tree, '   ');
    expect(sendButton(tree).props.disabled).toBe(true);
    expect(api.send).not.toHaveBeenCalled();
  });

  it('starts over with the new conversation button, once there is something to start over from', async () => {
    const tree = await mount();
    expect(byLabel(tree, t('assistant.newChat'))).toBeUndefined();
    const newButton = () => tree.root.findAll(n => n.type === TouchableOpacity && n.props.onPress && n.props.disabled !== undefined).find(n => allText2(n) === t('assistant.newChat'))!;
    expect(newButton().props.disabled).toBe(true);

    await ask(tree);
    expect(newButton().props.disabled).toBe(false);
    press(newButton());
    await flush();

    expect(byId(tree, 'copilot-empty')).toHaveLength(1);
    expect(byId(tree, 'copilot-assistant-message')).toHaveLength(0);
    expect(allText(tree)).toContain(t('copilot.title'));
  });
});

describe('TripCopilot: when the answer fails (nothing is saved, so asking again sends the same question)', () => {
  it('shows what went wrong, brings the text back, and retries without creating another conversation', async () => {
    api.send.mockRejectedValueOnce(httpError(504, {code: 'AI_TIMEOUT', retryable: true})).mockResolvedValueOnce(exchange());
    const tree = await mount();

    await ask(tree);

    expect(byId(tree, 'copilot-failed')).toHaveLength(1);
    expect(allText(tree)).toContain(t('copilot.errors.timeout'));
    // the question stays on screen and in the box
    expect(allText(tree)).toContain('Tối nay làm gì?');
    expect(box(tree).props.value).toBe('Tối nay làm gì?');

    pressText(tree, t('copilot.retry'));
    await flush();

    expect(byId(tree, 'copilot-assistant-message')).toHaveLength(1);
    expect(byId(tree, 'copilot-failed')).toHaveLength(0);
    expect(api.create).toHaveBeenCalledTimes(1);
    expect(api.send).toHaveBeenCalledTimes(2);
    expect(api.send.mock.calls[1]).toEqual(api.send.mock.calls[0]);
    // the retried question is not left in the box
    expect(box(tree).props.value).toBe('');
  });

  it('keeps what the person typed meanwhile when a retry succeeds', async () => {
    api.send.mockRejectedValueOnce(httpError(502, {code: 'AI_NO_ANSWER'})).mockResolvedValueOnce(exchange());
    const tree = await mount();
    await ask(tree);

    write(tree, 'một câu khác');
    pressText(tree, t('copilot.retry'));
    await flush();

    expect(box(tree).props.value).toBe('một câu khác');
  });

  it('brings the places back too, so the question can be sent again', async () => {
    api.send.mockRejectedValueOnce(httpError(500)).mockResolvedValueOnce(exchange());
    const tree = await mount();
    press(byLabel(tree, t('copilot.options')));
    press(
      tree.root
        .findAllByType(TextInput)
        .find(n => n.props.placeholder === t('copilot.pickPlace'))!
        .parent!.parent!.findAll(n => n.props.accessibilityRole === 'button' && n.props.onPress)[0],
    );
    pressText(tree, t('copilot.placeOption', {number: 1, name: 'Hồ Xuân Hương'}));
    await ask(tree);

    expect(byLabel(tree, t('copilot.removePlace', {name: 'Hồ Xuân Hương'}))).toBeDefined();
    pressText(tree, t('copilot.retry'));
    await flush();

    expect(api.send.mock.calls[1][1].references).toEqual([{type: 'activity', id: 'a1'}]);
    expect(byLabel(tree, t('copilot.removePlace', {name: 'Hồ Xuân Hương'}))).toBeUndefined();
  });

  it('tells a person who asked too much how long to wait', async () => {
    api.send.mockRejectedValue(httpError(429, {code: 'COPILOT_RATE_LIMITED', retryAfterSeconds: 600}));
    const tree = await mount();

    await ask(tree);

    expect(allText(tree)).toContain(t('copilot.errors.rateLimited', {minutes: 10}));
  });

  it('offers no retry when the Copilot is switched off, and keeps the question in the box', async () => {
    api.send.mockRejectedValue(httpError(503, {code: 'COPILOT_DISABLED'}));
    const tree = await mount();

    await ask(tree);

    expect(allText(tree)).toContain(t('copilot.errors.disabled'));
    expect(allText(tree)).not.toContain(t('copilot.retry'));
    expect(box(tree).props.value).toBe('Tối nay làm gì?');
  });

  it('shows a failure to start the conversation the same way, and sends nothing', async () => {
    api.create.mockRejectedValue(httpError(409, {code: 'CONVERSATION_LIMIT'}));
    const tree = await mount();

    await ask(tree);

    expect(allText(tree)).toContain(t('copilot.errors.limit'));
    expect(api.send).not.toHaveBeenCalled();
  });

  it('shows a connection problem as one, with a retry', async () => {
    api.send.mockRejectedValue(httpError(undefined));
    const tree = await mount();

    await ask(tree);

    expect(allText(tree)).toContain(t('common.networkError'));
    expect(allText(tree)).toContain(t('copilot.retry'));
  });

  it('cannot retry while another question is being answered', async () => {
    api.send.mockRejectedValueOnce(httpError(500)).mockReturnValueOnce(new Promise(() => undefined));
    const tree = await mount();
    await ask(tree);

    pressText(tree, t('copilot.retry'));
    await flush();
    expect(byId(tree, 'copilot-typing')).toHaveLength(1);
    expect(api.send).toHaveBeenCalledTimes(2);

    // a second press goes nowhere
    expect(byId(tree, 'copilot-failed')).toHaveLength(0);
  });
});

describe('TripCopilot: opening a saved conversation', () => {
  const saved = (over: Parameters<typeof conversation>[0] = {}) => ({
    conversation: conversation({selectedDate: '2026-12-20', ...over}),
    messages: [userMessage(), assistantMessage()],
  });

  it('loads its messages and its day, and carries on in the same conversation', async () => {
    api.get.mockResolvedValue(saved());
    api.send.mockResolvedValue(exchange({userMessage: userMessage({id: 'm3'}), assistantMessage: assistantMessage({id: 'm4'})}));
    const tree = await mount({conversationId: 'c1'});

    expect(api.get).toHaveBeenCalledWith('c1');
    expect(byId(tree, 'copilot-user-message')).toHaveLength(1);
    expect(byId(tree, 'copilot-assistant-message')).toHaveLength(1);
    expect(allText(tree)).toContain(t('copilot.context.day', {number: 1, date: date('2026-12-20')}));
    expect(byId(tree, 'copilot-empty')).toHaveLength(0);

    await ask(tree, 'Còn buổi sáng?');

    expect(api.create).not.toHaveBeenCalled();
    expect(api.send).toHaveBeenCalledWith('c1', {message: 'Còn buổi sáng?', date: '2026-12-20', today: today()});
  });

  it('cannot be used until it is there', async () => {
    api.get.mockReturnValue(new Promise(() => undefined));
    const tree = await mount({conversationId: 'c1'});

    expect(tree.root.findAll(n => n.props.accessibilityLabel === t('copilot.loading')).length).toBeGreaterThan(0);
    expect(sendButton(tree).props.disabled).toBe(true);
  });

  it.each([
    [403, {code: 'TRIP_ACCESS_LOST'}, 'copilot.errors.accessLost', false],
    [404, {}, 'copilot.errors.notFound', false],
    [500, {}, 'copilot.errors.generic', true],
  ])('says why a conversation cannot be opened (%i)', async (status, body, key, retry) => {
    api.get.mockRejectedValue(httpError(status, body));
    const tree = await mount({conversationId: 'c1'});

    expect(allText(tree)).toContain(t(key));
    expect(allText(tree).includes(t('copilot.retry'))).toBe(retry);
    expect(sendButton(tree).props.disabled).toBe(true);
  });

  it('tries again when loading failed on the server, and can start a new conversation instead', async () => {
    api.get.mockRejectedValueOnce(httpError(500)).mockResolvedValueOnce(saved());
    const tree = await mount({conversationId: 'c1'});

    pressText(tree, t('copilot.retry'));
    await flush();
    expect(byId(tree, 'copilot-assistant-message')).toHaveLength(1);

    api.get.mockRejectedValue(httpError(404));
    const other = await mount({conversationId: 'c9'});
    pressText(other, t('copilot.newConversation'), 'last');
    await flush();
    expect(byId(other, 'copilot-empty')).toHaveLength(1);
  });

  it('opens on a day of the trip when it is asked for', async () => {
    const tree = await mount({dayId: 'd2'});

    expect(allText(tree)).toContain(t('copilot.context.day', {number: 2, date: date('2026-12-21')}));
    await ask(tree, 'Mang gì cho ngày này?');
    expect(api.create).toHaveBeenCalledWith({tripPlanId: 't1', date: '2026-12-21'});
  });

  it('ignores a day that is not in the trip, or that has no date', async () => {
    const tree = await mount({dayId: 'nope'});
    expect(allText(tree)).toContain(t('copilot.wholeTrip'));

    api.tripContext.mockResolvedValue({
      ...tripContext,
      itinerary: {...tripContext.itinerary, days: [{...tripContext.itinerary.days[0], date: null}]},
    });
    const undated = await mount({dayId: 'd1'});
    expect(allText(undated)).toContain(t('copilot.wholeTrip'));
  });
});

describe('TripCopilot: the history of the trip', () => {
  const second = conversation({id: 'c2', title: 'Ngày thác', selectedDate: '2026-12-21'});
  const openHistory = async (tree: Tree) => {
    pressText(tree, t('assistant.history'));
    await flush();
  };

  it('opens another conversation from the drawer', async () => {
    api.list.mockResolvedValue([conversation(), second]);
    api.get.mockImplementation(async id =>
      id === 'c2'
        ? {conversation: second, messages: [userMessage({id: 'x1', content: 'Thác có đẹp không?', metadata: {}}), assistantMessage({id: 'x2', content: 'Đây là câu trả lời về thác.'})]}
        : {conversation: conversation(), messages: [userMessage()]},
    );
    const tree = await mount({conversationId: 'c1'});

    await openHistory(tree);
    pressText(tree, 'Ngày thác');
    await flush();

    expect(allText(tree)).toContain('Đây là câu trả lời về thác.');
    expect(allText(tree)).toContain(t('copilot.context.day', {number: 2, date: date('2026-12-21')}));
    expect(api.get).toHaveBeenLastCalledWith('c2');
  });

  it('does nothing when the conversation that is already open is chosen', async () => {
    api.list.mockResolvedValue([conversation()]);
    api.get.mockResolvedValue({conversation: conversation(), messages: [userMessage()]});
    const tree = await mount({conversationId: 'c1'});

    await openHistory(tree);
    // the title is also the question on screen and the title of the toolbar: take the one in the drawer
    const items = tree.root.findAll(n => n.type === TouchableOpacity && n.props.accessibilityRole === 'button' && n.props.onPress && allText2(n).startsWith('Tối nay làm gì?'));
    press(items[items.length - 1]);
    await flush();

    expect(api.get).toHaveBeenCalledTimes(1);
    expect(byId(tree, 'copilot-user-message')).toHaveLength(1);
  });

  it('starts a new conversation from the drawer', async () => {
    api.list.mockResolvedValue([conversation()]);
    api.get.mockResolvedValue({conversation: conversation(), messages: [userMessage()]});
    const tree = await mount({conversationId: 'c1'});

    await openHistory(tree);
    pressText(tree, t('copilot.newConversation'), 'last');
    await flush();

    expect(byId(tree, 'copilot-empty')).toHaveLength(1);
  });

  it('renames the open conversation (the title changes) and deletes it (back to a new one)', async () => {
    api.list.mockResolvedValue([conversation()]);
    api.get.mockResolvedValue({conversation: conversation(), messages: [userMessage()]});
    api.rename.mockResolvedValue(conversation({title: 'Đà Lạt'}));
    api.remove.mockResolvedValue({});
    const tree = await mount({conversationId: 'c1'});
    expect(allText(tree)).toContain('Tối nay làm gì?');

    await openHistory(tree);
    press(byLabel(tree, t('copilot.rename.open', {name: 'Tối nay làm gì?'})));
    await flush();
    act(() => tree.root.findAllByType(TextInput).find(n => n.props.accessibilityLabel === t('copilot.rename.field'))!.props.onChangeText('Đà Lạt'));
    pressText(tree, t('copilot.rename.save'));
    await flush();
    expect(allText(tree)).toContain('Đà Lạt');

    press(byLabel(tree, t('copilot.delete.open', {name: 'Tối nay làm gì?'})));
    await act(async () => alerts[alerts.length - 1].onConfirm());
    await flush();

    expect(api.remove).toHaveBeenCalledWith('c1');
    expect(byId(tree, 'copilot-empty')).toHaveLength(1);
  });

  it('keeps the screen when another conversation is renamed or deleted', async () => {
    api.list.mockResolvedValue([conversation(), second]);
    api.get.mockResolvedValue({conversation: conversation(), messages: [userMessage()]});
    api.rename.mockResolvedValue({...second, title: 'Thác'});
    api.remove.mockResolvedValue({});
    const tree = await mount({conversationId: 'c1'});

    await openHistory(tree);
    press(byLabel(tree, t('copilot.rename.open', {name: 'Ngày thác'})));
    await flush();
    act(() => tree.root.findAllByType(TextInput).find(n => n.props.accessibilityLabel === t('copilot.rename.field'))!.props.onChangeText('Thác'));
    pressText(tree, t('copilot.rename.save'));
    await flush();
    expect(api.rename).toHaveBeenCalledWith('c2', 'Thác');

    press(byLabel(tree, t('copilot.delete.open', {name: 'Ngày thác'})));
    await act(async () => alerts[alerts.length - 1].onConfirm());
    await flush();

    expect(api.remove).toHaveBeenCalledWith('c2');
    expect(byId(tree, 'copilot-user-message')).toHaveLength(1);
    expect(route.params.conversationId).toBe('c1');
  });
});
