// AI-012: building, reading, saving and deleting a cultural guide, and asking questions.
import {Linking, Text, TextInput, TouchableOpacity} from 'react-native';
import {CulturalAnswer, culturalApi, CulturalGuide} from '../src/api';
import ConfirmModal from '../src/components/ConfirmModal';
import DateRangeField from '../src/components/DateRangeField';
import DropdownInput from '../src/components/DropdownInput';
import i18n from '../src/i18n';
import {api} from '../src/lib/apiClient';
import {culturalError, dayOf} from '../src/lib/cultural';
import Culture from '../src/screens/Culture';
import CultureAsk from '../src/screens/CultureAsk';
import CultureGuide from '../src/screens/CultureGuide';
import {httpError} from './helpers/copilot';
import {nav, resetNav} from './helpers/nav';
import {act, allText, flush, press, renderApp} from './helpers/render';

jest.mock('@react-navigation/native', () => require('./helpers/nav').navModule);

const t = (key: string, opts?: object) => (i18n.t as any)(key, opts) as string;
type Tree = ReturnType<typeof renderApp>;

const item = {text: 'Cover shoulders.', type: 'law' as const, basis: 'official' as const, sourceIds: ['s1'], verifyLocally: false};
const tip = {text: 'Bargain politely.', type: 'recommendation' as const, basis: 'ai' as const, sourceIds: [], verifyLocally: true};
const head = {
  id: 'g1', destinationName: 'Hue', countryCode: 'VN', language: 'en', startDate: '', endDate: '',
  saved: true, generatedAt: '2026-12-20T10:00:00.000Z', stale: false,
};
const guide: CulturalGuide = {
  ...head,
  saved: false,
  activities: [],
  pointsOfInterest: [],
  content: {
    overview: 'Calm and polite.',
    categories: [{key: 'dress', items: [item]}],
    scenarios: [{key: 'market', items: [tip]}],
    mistakes: [{...tip, text: 'Shouting.'}],
    personal: [{...tip, text: 'Pack a scarf.'}],
  },
  sourceReferences: [
    {id: 's1', name: 'Tourism office', publisher: 'City', url: 'https://example.org', kind: 'official'},
    {id: 's2', name: 'Guidebook', publisher: '', url: '', kind: 'reputable'},
  ],
};
const answer: CulturalAnswer = {
  id: 'q1', question: 'Tip?', answer: 'Optional.', items: [tip], verifyLocally: true, sourceReferences: [],
  destinationName: 'Hue', createdAt: '2026-12-20T10:00:00.000Z',
};

beforeEach(() => {
  jest.restoreAllMocks();
  jest.spyOn(culturalApi, 'options').mockResolvedValue({
    categories: ['dress'],
    scenarios: ['market'],
    countries: [{code: 'TH', name: 'Thailand'}, {code: 'VN', name: 'Vietnam'}],
    languages: [{code: 'ja', name: '日本語'}, {code: 'vi', name: 'Tiếng Việt'}],
  });
  jest.spyOn(culturalApi, 'tripContext').mockResolvedValue({
    tripPlanId: 't1', destination: 'Da Nang', startDate: '2027-01-05', endDate: '2027-01-08', pointsOfInterest: ['Pagoda', 'Market'],
  });
  jest.spyOn(culturalApi, 'guides').mockResolvedValue([head, {...head, id: 'g2', destinationName: 'Sapa', stale: true}]);
  jest.spyOn(culturalApi, 'guide').mockResolvedValue(guide);
  jest.spyOn(culturalApi, 'generate').mockResolvedValue(guide);
  jest.spyOn(culturalApi, 'save').mockResolvedValue({...guide, saved: true});
  jest.spyOn(culturalApi, 'removeGuide').mockResolvedValue();
  jest.spyOn(culturalApi, 'ask').mockResolvedValue(answer);
  jest.spyOn(culturalApi, 'history').mockResolvedValue({queries: [{...answer, id: 'q0', question: 'Old?'}], page: 1, total: 21, hasMore: true});
  jest.spyOn(culturalApi, 'removeQuery').mockResolvedValue();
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
const input = (tree: Tree, label: string) => tree.root.findAll(n => n.type === TextInput && n.props.accessibilityLabel === label)[0];
const type = async (tree: Tree, label: string, value: string) => {
  act(() => input(tree, label).props.onChangeText(value));
  await flush();
};
const dropdown = (tree: Tree, index: number) => tree.root.findAllByType(DropdownInput)[index];
const modal = (tree: Tree, title: string) => tree.root.findAllByType(ConfirmModal).find(n => n.props.title === title)!;

describe('Culture', () => {
  it('builds a guide with the app dropdowns', async () => {
    const tree = await mount(<Culture />, {destination: 'Hue'});
    expect(allText(tree)).toContain(t('cultural.disclaimer'));
    for (const [index, name] of [[0, 'Thailand'], [1, '日本語']] as const) {
      act(() => dropdown(tree, index).props.onToggle());
      expect(dropdown(tree, index).props.options).toContain(name);
      act(() => dropdown(tree, index).props.onPick(name));
    }
    act(() => dropdown(tree, 0).props.onPick('Nowhere'));
    await type(tree, t('cultural.form.activities'), 'temple, , market');
    await type(tree, t('cultural.form.points'), 'Citadel');
    await tap(button(tree, t('cultural.form.submit')));
    expect(culturalApi.generate).toHaveBeenCalledWith({
      destination: 'Hue', countryCode: 'TH', language: 'ja', tripPlanId: undefined, startDate: undefined, endDate: undefined,
      activities: ['temple', 'market'], pointsOfInterest: ['Citadel'],
    });
    expect(nav.navigate).toHaveBeenCalledWith('CultureGuide', {id: 'g1'});
    await tap(button(tree, t('cultural.ask.open')));
    expect(nav.navigate).toHaveBeenCalledWith('CultureAsk', {tripId: undefined});
    await tap(tree.root.findAll(n => n.type === TouchableOpacity)[0]); // back
    expect(nav.goBack).toHaveBeenCalled();
  });

  it('fills in from a trip, with its dates and places', async () => {
    const tree = await mount(<Culture />, {tripId: 't1'});
    expect(input(tree, t('cultural.form.destination')).props.value).toBe('Da Nang');
    await tap(button(tree, 'Market'));
    await tap(button(tree, 'Pagoda'));
    await tap(button(tree, 'Pagoda'));
    const range = () => tree.root.findByType(DateRangeField);
    act(() => range().props.onStart(new Date(2027, 0, 9)));
    await tap(button(tree, t('cultural.form.submit')));
    expect(culturalApi.generate).toHaveBeenLastCalledWith(
      expect.objectContaining({tripPlanId: 't1', startDate: '2027-01-09', endDate: '2027-01-09', pointsOfInterest: ['Pagoda']}),
    );
    act(() => range().props.onEnd(new Date(2027, 0, 12)));
    await tap(button(tree, t('cultural.form.submit')));
    expect(culturalApi.generate).toHaveBeenLastCalledWith(expect.objectContaining({endDate: '2027-01-12'}));
    await tap(button(tree, t('cultural.form.withDates')));
    expect(tree.root.findAllByType(DateRangeField)).toHaveLength(0);
  });

  it('opens, lists and deletes saved guides after confirming', async () => {
    const tree = await mount(<Culture />);
    expect(allText(tree)).toContain(t('cultural.guides.stale'));
    await tap(button(tree, 'Hue'));
    expect(nav.navigate).toHaveBeenCalledWith('CultureGuide', {id: 'g1'});
    await tap(button(tree, t('cultural.guides.showAll')));
    expect(culturalApi.guides).toHaveBeenLastCalledWith(false);
    await tap(button(tree, t('cultural.guides.delete', {name: 'Hue'})));
    const dialog = () => modal(tree, t('cultural.guides.deleteTitle'));
    act(() => dialog().props.onCancel());
    expect(culturalApi.removeGuide).not.toHaveBeenCalled();
    await tap(button(tree, t('cultural.guides.delete', {name: 'Hue'})));
    await act(async () => dialog().props.onConfirm());
    await flush();
    expect(culturalApi.removeGuide).toHaveBeenCalledWith('g1');
  });

  it('shows why a guide or the list failed', async () => {
    jest.spyOn(culturalApi, 'generate').mockRejectedValue(httpError(503, {code: 'CULTURAL_DISABLED'}));
    jest.spyOn(culturalApi, 'guides').mockRejectedValue(httpError(500));
    const tree = await mount(<Culture />, {destination: 'Hue'});
    await tap(button(tree, t('cultural.retry')));
    await tap(button(tree, t('cultural.form.submit')));
    expect(allText(tree)).toContain(t('cultural.errors.disabled'));
    expect(allText(tree)).toContain(t('cultural.errors.generic'));
  });

  it('says when there is no guide, and why a delete failed', async () => {
    jest.spyOn(culturalApi, 'guides').mockResolvedValue([]);
    expect(allText(await mount(<Culture />))).toContain(t('cultural.guides.empty'));
    jest.spyOn(culturalApi, 'guides').mockResolvedValue([head]);
    jest.spyOn(culturalApi, 'removeGuide').mockRejectedValue(httpError(404));
    const tree = await mount(<Culture />);
    await tap(button(tree, t('cultural.guides.delete', {name: 'Hue'})));
    await act(async () => modal(tree, t('cultural.guides.deleteTitle')).props.onConfirm());
    await flush();
    expect(allText(tree)).toContain(t('cultural.errors.notFound'));
  });
});

describe('CultureGuide', () => {
  it('shows category and scenario cards, the sources, and saves the guide', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const tree = await mount(<CultureGuide />, {id: 'g1'});
    expect(allText(tree)).toContain('Calm and polite.');
    expect(allText(tree)).not.toContain('Cover shoulders.');
    await tap(button(tree, t('cultural.categories.dress')));
    expect(allText(tree)).toContain('Cover shoulders.');
    await tap(button(tree, t('cultural.categories.dress')));
    expect(allText(tree)).not.toContain('Cover shoulders.');
    await tap(button(tree, t('cultural.scenarios.market')));
    expect(allText(tree)).toContain('Bargain politely.');
    expect(allText(tree)).toContain(t('cultural.verifyLocally'));
    await tap(button(tree, 'Tourism office'));
    expect(open).toHaveBeenCalledWith('https://example.org');
    await tap(button(tree, t('cultural.ask.open')));
    expect(nav.navigate).toHaveBeenCalledWith('CultureAsk', {destination: 'Hue', countryCode: 'VN'});
    await tap(button(tree, t('cultural.guide.save')));
    expect(culturalApi.save).toHaveBeenCalledWith('g1', true);
    expect(button(tree, t('cultural.guide.saved'))).toBeTruthy();
    await tap(tree.root.findAll(n => n.type === TouchableOpacity)[0]); // back
    expect(nav.goBack).toHaveBeenCalled();
  });

  it('says when a guide is old and has no source, or cannot be read or saved', async () => {
    jest.spyOn(culturalApi, 'guide').mockResolvedValue({
      ...guide, stale: true, sourceReferences: [],
      content: {overview: '', categories: [], scenarios: [], mistakes: [], personal: []},
    });
    jest.spyOn(culturalApi, 'save').mockRejectedValue(httpError(404));
    const tree = await mount(<CultureGuide />, {id: 'g1'});
    expect(allText(tree)).toContain(t('cultural.guide.stale'));
    expect(allText(tree)).toContain(t('cultural.sources.none'));
    await tap(button(tree, t('cultural.guide.save')));
    expect(allText(tree)).toContain(t('cultural.errors.notFound'));

    jest.spyOn(culturalApi, 'guide').mockRejectedValue(httpError(404));
    const failed = await mount(<CultureGuide />, {id: 'g1'});
    await tap(button(failed, t('cultural.retry')));
    expect(allText(failed)).toContain(t('cultural.errors.notFound'));
  });
});

describe('CultureAsk', () => {
  it('asks a suggested question about the trip and shows the answer', async () => {
    const tree = await mount(<CultureAsk />, {tripId: 't1'});
    expect(button(tree, t('cultural.ask.submit')).props.disabled).toBe(true);
    await tap(button(tree, t('cultural.ask.suggestions.tipping')));
    await tap(button(tree, t('cultural.ask.submit')));
    expect(culturalApi.ask).toHaveBeenCalledWith({
      destination: 'Da Nang', countryCode: 'VN', language: expect.any(String), question: t('cultural.ask.suggestions.tipping'), tripPlanId: 't1',
    });
    expect(allText(tree)).toContain('Optional.');
    expect(input(tree, t('cultural.ask.question')).props.value).toBe('');
  });

  it('pages through the history and deletes an entry after confirming', async () => {
    const tree = await mount(<CultureAsk />, {destination: 'Hue', countryCode: 'TH'});
    await tap(button(tree, t('cultural.history.older')));
    expect(culturalApi.history).toHaveBeenLastCalledWith(2);
    await tap(button(tree, t('cultural.history.newer')));
    await tap(button(tree, t('cultural.history.delete', {question: 'Old?'})));
    const dialog = () => modal(tree, t('cultural.history.deleteTitle'));
    act(() => dialog().props.onCancel());
    await tap(button(tree, t('cultural.history.delete', {question: 'Old?'})));
    await act(async () => dialog().props.onConfirm());
    await flush();
    expect(culturalApi.removeQuery).toHaveBeenCalledWith('q0');
    await tap(tree.root.findAll(n => n.type === TouchableOpacity)[0]); // back
    expect(nav.goBack).toHaveBeenCalled();
  });

  it('shows errors and an empty history', async () => {
    jest.spyOn(culturalApi, 'history').mockResolvedValue({queries: [], page: 1, total: 0, hasMore: false});
    jest.spyOn(culturalApi, 'ask').mockRejectedValue(httpError(400, {code: 'INVALID_QUESTION'}));
    const tree = await mount(<CultureAsk />, {destination: 'Hue'});
    expect(allText(tree)).toContain(t('cultural.history.empty'));
    await type(tree, t('cultural.ask.question'), 'Why?');
    await tap(button(tree, t('cultural.ask.submit')));
    expect(allText(tree)).toContain(t('cultural.errors.invalidQuestion'));

    jest.spyOn(culturalApi, 'history').mockRejectedValue(httpError(500));
    const failed = await mount(<CultureAsk />);
    await tap(button(failed, t('cultural.retry')));
    expect(allText(failed)).toContain(t('cultural.errors.generic'));
    expect(failed.root.findAllByType(Text).length).toBeGreaterThan(0);
  });

  it('says why a delete failed', async () => {
    jest.spyOn(culturalApi, 'removeQuery').mockRejectedValue(httpError(404));
    const tree = await mount(<CultureAsk />);
    await tap(button(tree, t('cultural.history.delete', {question: 'Old?'})));
    await act(async () => modal(tree, t('cultural.history.deleteTitle')).props.onConfirm());
    await flush();
    expect(allText(tree)).toContain(t('cultural.errors.notFound'));
  });
});

describe('cultural api and errors', () => {
  it('uses the documented endpoints', async () => {
    jest.restoreAllMocks();
    const spy = (method: 'get' | 'post' | 'patch' | 'delete') =>
      jest.spyOn(api, method).mockResolvedValue({data: {guides: []}} as never);
    const get = spy('get');
    const post = spy('post');
    const patch = spy('patch');
    const remove = spy('delete');
    await culturalApi.options();
    await culturalApi.tripContext('t1');
    await culturalApi.guides(true);
    await culturalApi.guide('g1');
    await culturalApi.history(2);
    await culturalApi.generate({destination: 'Hue', countryCode: 'VN', language: 'en'});
    await culturalApi.ask({destination: 'Hue', countryCode: 'VN', language: 'en', question: 'Tip?'});
    await culturalApi.save('g1', true);
    await culturalApi.removeGuide('g1');
    await culturalApi.removeQuery('q1');
    expect(get).toHaveBeenCalledTimes(5);
    expect(post).toHaveBeenCalledTimes(2);
    expect(patch).toHaveBeenCalledWith('/cultural-intelligence/guides/g1', {saved: true});
    expect(remove.mock.calls.map(call => call[0])).toEqual(['/cultural-intelligence/guides/g1', '/cultural-intelligence/history/q1']);
  });

  it('turns errors into messages a person can act on', () => {
    expect(culturalError(httpError(429, {code: 'CULTURAL_RATE_LIMITED', retryAfterSeconds: 90})).params).toEqual({minutes: 2});
    expect(culturalError(httpError(429, {code: 'CULTURAL_RATE_LIMITED'})).params).toEqual({minutes: 1});
    expect(culturalError(httpError(503, {code: 'AI_BUSY'})).key).toBe('cultural.errors.provider');
    expect(culturalError(httpError(undefined)).key).toBe('common.networkError');
    expect(culturalError(undefined).key).toBe('cultural.errors.generic');
    expect(dayOf(new Date(2027, 0, 5))).toBe('2027-01-05');
  });
});
