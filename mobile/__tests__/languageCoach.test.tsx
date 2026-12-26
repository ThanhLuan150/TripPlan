// AI-013: choosing a scenario, the conversation with its feedback, and the progress screen.
import {ScrollView, Text, TextInput, TouchableOpacity} from 'react-native';
import {QueryClient} from '@tanstack/react-query';
import {coachApi, CoachSession} from '../src/api';
import ConfirmModal from '../src/components/ConfirmModal';
import DropdownInput from '../src/components/DropdownInput';
import i18n from '../src/i18n';
import {api} from '../src/lib/apiClient';
import {languageCoachError} from '../src/lib/languageCoach';
import LanguageCoach from '../src/screens/LanguageCoach';
import LanguageProgress from '../src/screens/LanguageProgress';
import LanguageSession from '../src/screens/LanguageSession';
import {httpError} from './helpers/copilot';
import {nav, resetNav} from './helpers/nav';
import {act, allText, flush, press, renderApp} from './helpers/render';

jest.mock('@react-navigation/native', () => require('./helpers/nav').navModule);

const t = (key: string, opts?: object) => (i18n.t as any)(key, opts) as string;
type Tree = ReturnType<typeof renderApp>;

const catalogue = {
  enabled: true,
  scenarios: [
    {id: 'sc1', name: 'Hotel', description: 'Arrive.', category: 'hotel', difficulty: 'beginner' as const, supportedLanguages: ['en', 'ja']},
  ],
  targetLanguages: [{code: 'en', name: 'English'}, {code: 'ja', name: '日本語'}],
  sourceLanguages: [{code: 'vi', name: 'Tiếng Việt'}, {code: 'en', name: 'English'}],
  levels: ['beginner' as const, 'advanced' as const],
  limits: {maxMessage: 500, maxTurns: 20},
};
const head = {
  id: 's1', scenarioId: 'sc1', scenarioName: 'Hotel', category: 'emergency', sourceLanguage: 'vi', targetLanguage: 'en',
  proficiencyLevel: 'beginner' as const, status: 'active' as const, turnCount: 1, startedAt: '2026-12-20T10:00:00.000Z',
};
const session: CoachSession = {
  ...head,
  maxTurns: 20,
  vocabulary: [{term: 'booking', meaning: 'đặt phòng', example: 'My booking.'}],
  messages: [
    {id: 'm1', role: 'assistant', content: 'Welcome!', translation: 'Chào mừng!', hint: 'My name is An.', feedback: null},
    {
      id: 'm2', role: 'user', content: 'I has booking.', translation: '', hint: '',
      feedback: {
        comment: 'Good try.',
        grammar: [{original: 'I has', correction: 'I have', explanation: 'Use have.'}],
        natural: ['I have a reservation.'],
        alternatives: ['There is a booking.'],
        vocabulary: [{term: 'reservation', meaning: 'đặt chỗ', example: ''}],
        pronunciation: [{term: 'reservation', guide: 're-zer'}],
      },
    },
  ],
};
const progress = {
  completedSessions: 2,
  practiceDays: 1,
  streak: 1,
  scenarios: [{scenarioId: 'sc1', name: 'Hotel', count: 2}],
  calendar: [{date: '2026-12-19', answers: 0}, {date: '2026-12-20', answers: 3}],
  vocabulary: [{term: 'booking', meaning: 'đặt phòng', example: '', language: 'en'}],
};

beforeEach(() => {
  jest.restoreAllMocks();
  jest.spyOn(coachApi, 'catalogue').mockResolvedValue(catalogue);
  jest.spyOn(coachApi, 'start').mockResolvedValue({...session, id: 's9'});
  jest.spyOn(coachApi, 'session').mockResolvedValue(session);
  jest.spyOn(coachApi, 'sessions').mockResolvedValue({sessions: [head, {...head, id: 's2', status: 'completed'}], hasMore: true});
  jest.spyOn(coachApi, 'send').mockResolvedValue({
    session: {...session, turnCount: 2},
    messages: [{id: 'm3', role: 'assistant', content: 'How many nights?', translation: '', hint: 'Two.', feedback: null}],
  });
  jest.spyOn(coachApi, 'complete').mockResolvedValue({...session, status: 'completed'});
  jest.spyOn(coachApi, 'remove').mockResolvedValue();
  jest.spyOn(coachApi, 'progress').mockResolvedValue(progress);
});

const mount = async (element: React.ReactElement, params: Record<string, unknown> = {}) => {
  resetNav(params);
  const tree = renderApp(element);
  await flush();
  return tree;
};
const button = (tree: Tree, label: string) =>
  tree.root.findAll(n => n.type === TouchableOpacity && n.props.accessibilityLabel === label)[0];
const tap = async (node: any) => {
  press(node);
  await flush();
};
const box = (tree: Tree) => tree.root.findAllByType(TextInput).find(n => n.props.accessibilityLabel === t('languageCoach.session.answer'))!;
const type = async (tree: Tree, value: string) => {
  act(() => box(tree).props.onChangeText(value));
  await flush();
};
const pick = async (tree: Tree, index: number, name: string) => {
  act(() => tree.root.findAllByType(DropdownInput)[index].props.onToggle());
  act(() => tree.root.findAllByType(DropdownInput)[index].props.onPick(name));
  await flush();
};
const modal = (tree: Tree, title: string) => tree.root.findAllByType(ConfirmModal).find(n => n.props.title === title)!;

it('calls the documented endpoints', async () => {
  jest.restoreAllMocks();
  const data = {data: {session: {}}} as never;
  const get = jest.spyOn(api, 'get').mockResolvedValue(data);
  const post = jest.spyOn(api, 'post').mockResolvedValue(data);
  const remove = jest.spyOn(api, 'delete').mockResolvedValue(data);
  await coachApi.catalogue();
  await coachApi.session('s1');
  await coachApi.sessions(2);
  await coachApi.progress();
  await coachApi.start({scenarioId: 'a', targetLanguage: 'en', sourceLanguage: 'vi', proficiencyLevel: 'beginner'});
  await coachApi.send('s1', 'hi');
  await coachApi.complete('s1');
  await coachApi.remove('s1');
  expect(get.mock.calls.map(c => c[0])).toEqual([
    '/language-coach/scenarios', '/language-coach/sessions/s1', '/language-coach/sessions', '/language-coach/progress',
  ]);
  expect(post.mock.calls.map(c => c[0])).toEqual([
    '/language-coach/sessions', '/language-coach/sessions/s1/messages', '/language-coach/sessions/s1/complete',
  ]);
  expect(remove.mock.calls[0][0]).toBe('/language-coach/sessions/s1');
});

it('words every failure', () => {
  const key = (error: unknown) => languageCoachError(error).key;
  expect(languageCoachError(httpError(429, {code: 'LANGUAGE_RATE_LIMITED', retryAfterSeconds: 90})).params).toEqual({minutes: 2});
  expect(languageCoachError(httpError(429, {code: 'LANGUAGE_RATE_LIMITED'})).params).toEqual({minutes: 1});
  expect(key(httpError(409, {code: 'SESSION_BUSY'}))).toBe('languageCoach.errors.busy');
  expect(key(httpError(502, {code: 'AI_BUSY'}))).toBe('languageCoach.errors.provider');
  expect(key(httpError(undefined))).toBe('common.networkError');
  expect(key(httpError(404))).toBe('languageCoach.errors.notFound');
  expect(key(httpError(500))).toBe('languageCoach.errors.generic');
});

describe('LanguageCoach', () => {
  it('starts a practice with the app dropdowns', async () => {
    const tree = await mount(<LanguageCoach />);
    await tap(button(tree, 'Hotel'));
    await pick(tree, 0, 'Tiếng Việt');
    await pick(tree, 1, '日本語');
    await pick(tree, 2, t('languageCoach.levels.advanced'));
    await tap(button(tree, t('languageCoach.setup.start')));
    expect(coachApi.start).toHaveBeenCalledWith({scenarioId: 'sc1', sourceLanguage: 'vi', targetLanguage: 'ja', proficiencyLevel: 'advanced'});
    expect(nav.navigate).toHaveBeenCalledWith('LanguageSession', {id: 's9'});
    await tap(button(tree, t('languageCoach.progress.open')));
    expect(nav.navigate).toHaveBeenCalledWith('LanguageProgress');
    act(() => tree.root.findByType(ScrollView).findAllByType(TouchableOpacity)[0].props.onPress());
    expect(nav.goBack).toHaveBeenCalled();
  });

  it('repeats an earlier choice and shows why it failed', async () => {
    jest.spyOn(coachApi, 'start').mockRejectedValue(httpError(503, {code: 'AI_BUSY'}));
    const tree = await mount(<LanguageCoach />, {scenarioId: 'sc1', targetLanguage: 'ja', level: 'advanced'});
    await tap(button(tree, t('languageCoach.setup.start')));
    expect(allText(tree)).toContain(t('languageCoach.errors.provider'));
  });

  it('says when the coach is off, empty or unreachable', async () => {
    jest.spyOn(coachApi, 'catalogue').mockResolvedValue({...catalogue, enabled: false});
    expect(allText(await mount(<LanguageCoach />))).toContain(t('languageCoach.errors.disabled'));
    jest.spyOn(coachApi, 'catalogue').mockResolvedValue({...catalogue, scenarios: []});
    expect(allText(await mount(<LanguageCoach />))).toContain(t('languageCoach.setup.empty'));
    const spy = jest.spyOn(coachApi, 'catalogue').mockRejectedValue(httpError(500));
    spy.mockClear();
    const tree = await mount(<LanguageCoach />);
    await tap(button(tree, t('languageCoach.retry')));
    expect(spy).toHaveBeenCalledTimes(2);
  });
});

describe('LanguageSession', () => {
  it('shows the conversation with feedback, translation, hint and words', async () => {
    const tree = await mount(<LanguageSession />, {id: 's1'});
    const text = allText(tree);
    for (const piece of ['Welcome!', 'Good try.', 'I have', 'Use have.', 'I have a reservation.', 'There is a booking.', 'booking']) {
      expect(text).toContain(piece);
    }
    expect(text).toContain(t('languageCoach.emergencyNote'));
    await tap(button(tree, t('languageCoach.session.showTranslation')));
    expect(allText(tree)).toContain('Chào mừng!');
    await tap(button(tree, t('languageCoach.session.hideTranslation')));
    await tap(button(tree, t('languageCoach.session.hint')));
    expect(allText(tree)).toContain('My name is An.');
    await tap(button(tree, t('languageCoach.feedback.title')));
    expect(allText(tree)).not.toContain('Good try.');
  });

  it('sends an answer and ends the session', async () => {
    const tree = await mount(<LanguageSession />, {id: 's1'});
    await type(tree, '  Two nights.  ');
    await tap(button(tree, t('languageCoach.session.send')));
    expect(coachApi.send).toHaveBeenCalledWith('s1', 'Two nights.');
    expect(box(tree).props.value).toBe('');
    expect(allText(tree)).toContain('How many nights?');
    await tap(button(tree, t('languageCoach.session.finish')));
    expect(coachApi.complete).toHaveBeenCalledWith('s1');
    expect(allText(tree)).toContain(t('languageCoach.session.completed'));
  });

  it('refreshes history and progress after an answer and after finishing', async () => {
    const spy = jest.spyOn(QueryClient.prototype, 'invalidateQueries');
    const tree = await mount(<LanguageSession />, {id: 's1'});
    const refreshed = () => spy.mock.calls.map(([filters]) => (filters?.queryKey ?? []).join('/'));
    await type(tree, 'Two nights.');
    await tap(button(tree, t('languageCoach.session.send')));
    expect(refreshed()).toEqual(['coach/history', 'coach/progress']);
    spy.mockClear();
    await tap(button(tree, t('languageCoach.session.finish')));
    expect(refreshed()).toEqual(['coach/history', 'coach/progress']);
    spy.mockRestore();
  });

  it('restarts only after confirming in the app', async () => {
    const tree = await mount(<LanguageSession />, {id: 's1'});
    await tap(button(tree, t('languageCoach.session.restart')));
    act(() => modal(tree, t('languageCoach.session.restartTitle')).props.onCancel());
    expect(coachApi.start).not.toHaveBeenCalled();
    await tap(button(tree, t('languageCoach.session.restart')));
    act(() => modal(tree, t('languageCoach.session.restartTitle')).props.onConfirm());
    await flush();
    expect(coachApi.remove).toHaveBeenCalledWith('s1');
    expect(nav.replace).toHaveBeenCalledWith('LanguageSession', {id: 's9'});
  });

  it('keeps the text when the AI fails, and stops at the last turn', async () => {
    jest.spyOn(coachApi, 'send').mockRejectedValue(httpError(502, {code: 'AI_INVALID_RESPONSE'}));
    const tree = await mount(<LanguageSession />, {id: 's1'});
    await type(tree, 'Hello');
    await tap(button(tree, t('languageCoach.session.send')));
    expect(allText(tree)).toContain(t('languageCoach.errors.provider'));
    expect(box(tree).props.value).toBe('Hello');
    jest.spyOn(coachApi, 'session').mockResolvedValue({...session, turnCount: 20});
    expect(allText(await mount(<LanguageSession />, {id: 's1'}))).toContain(t('languageCoach.errors.full'));
  });

  it('offers a retry when the session cannot be read', async () => {
    const spy = jest.spyOn(coachApi, 'session').mockRejectedValue(httpError(404));
    spy.mockClear();
    const tree = await mount(<LanguageSession />, {id: 's1'});
    expect(allText(tree)).toContain(t('languageCoach.errors.notFound'));
    await tap(button(tree, t('languageCoach.retry')));
    expect(spy).toHaveBeenCalledTimes(2);
  });
});

describe('LanguageProgress', () => {
  it('shows totals and history, repeats and deletes after confirming', async () => {
    const tree = await mount(<LanguageProgress />);
    expect(allText(tree)).toContain('đặt phòng');
    await tap(button(tree, `${t('languageCoach.progress.repeat')}: Hotel`));
    expect(nav.navigate).toHaveBeenCalledWith('LanguageCoach', {scenarioId: 'sc1'});
    await tap(button(tree, t('languageCoach.history.continue')));
    expect(nav.navigate).toHaveBeenCalledWith('LanguageSession', {id: 's1'});
    await tap(button(tree, t('languageCoach.progress.repeat')));
    expect(nav.navigate).toHaveBeenCalledWith('LanguageCoach', {scenarioId: 'sc1', targetLanguage: 'en', level: 'beginner'});
    await tap(button(tree, t('languageCoach.history.delete', {name: 'Hotel'})));
    act(() => modal(tree, t('languageCoach.history.deleteTitle')).props.onCancel());
    await tap(button(tree, t('languageCoach.history.delete', {name: 'Hotel'})));
    act(() => modal(tree, t('languageCoach.history.deleteTitle')).props.onConfirm());
    await flush();
    expect(coachApi.remove).toHaveBeenCalledWith('s1');
    await tap(button(tree, t('languageCoach.history.older')));
    expect(coachApi.sessions).toHaveBeenLastCalledWith(2);
    await tap(button(tree, t('languageCoach.history.newer')));
  });

  it('shows empty states and failures', async () => {
    jest.spyOn(coachApi, 'progress').mockResolvedValue({...progress, scenarios: [], vocabulary: []});
    jest.spyOn(coachApi, 'sessions').mockResolvedValue({sessions: [], hasMore: false});
    const text = allText(await mount(<LanguageProgress />));
    expect(text).toContain(t('languageCoach.progress.noScenarios'));
    expect(text).toContain(t('languageCoach.progress.noVocabulary'));
    expect(text).toContain(t('languageCoach.history.empty'));
    const spy = jest.spyOn(coachApi, 'progress').mockRejectedValue(httpError(500));
    jest.spyOn(coachApi, 'sessions').mockRejectedValue(httpError(500));
    spy.mockClear();
    const tree = await mount(<LanguageProgress />);
    await tap(button(tree, t('languageCoach.retry')));
    expect(spy).toHaveBeenCalledTimes(2);
    expect(tree.root.findAllByType(Text).length).toBeGreaterThan(0);
  });
});
