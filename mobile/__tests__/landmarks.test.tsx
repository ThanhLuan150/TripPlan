// AI-014: photographing a landmark, candidates, details, follow-up questions, history and the saved collection.
import {Image, Linking, PermissionsAndroid, Platform, TextInput, TouchableOpacity} from 'react-native';
import {launchCamera, launchImageLibrary} from 'react-native-image-picker';
import {Landmark, landmarkApi, LandmarkDetailResult} from '../src/api';
import ConfirmModal from '../src/components/ConfirmModal';
import i18n from '../src/i18n';
import {api} from '../src/lib/apiClient';
import {alert} from '../src/lib/alert';
import {landmarkError} from '../src/lib/landmark';
import LandmarkDetail from '../src/screens/LandmarkDetail';
import LandmarkResult from '../src/screens/LandmarkResult';
import LandmarkSaved from '../src/screens/LandmarkSaved';
import Landmarks from '../src/screens/Landmarks';
import {httpError} from './helpers/copilot';
import {nav, resetNav} from './helpers/nav';
import {act, allText, flush, press, renderApp} from './helpers/render';

jest.mock('@react-navigation/native', () => require('./helpers/nav').navModule);

const t = (key: string, opts?: object) => (i18n.t as any)(key, opts) as string;
type Tree = ReturnType<typeof renderApp>;

const landmark: Landmark = {
  landmarkName: 'Temple of Literature', location: 'Hanoi', confidence: 0.92, confidenceLevel: 'high', description: 'Pavilion',
  details: {
    historicalBackground: [{text: 'Built in 1070.', sourceIds: ['w1']}],
    culturalSignificance: [], architecture: [], interestingFacts: [], visitorInfo: [],
  },
  hasDetails: true,
  nearby: [{name: 'Museum', distanceM: 250, url: 'https://en.wikipedia.org/?curid=8'}],
  sourceReferences: [
    {id: 'w1', name: 'Temple article', publisher: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/T'},
    {id: 's1', name: 'Office', publisher: '', url: ''},
  ],
};
const candidate = {...landmark, id: 'c1', savedId: null};
const other = {
  ...candidate, id: 'c2', landmarkName: 'Pagoda', location: '', description: '', confidence: 0.4, confidenceLevel: 'low' as const,
  details: {historicalBackground: [], culturalSignificance: [], architecture: [], interestingFacts: [], visitorInfo: []},
  hasDetails: false, nearby: [], sourceReferences: [],
};
const recognition = {id: 'r1', status: 'completed' as const, createdAt: '2026-12-20T00:00:00Z', hasImage: true};
const turn = {id: 'q1', candidateId: 'c1', question: 'When?', answer: 'In 1070.', grounded: true};
const detail: LandmarkDetailResult = {
  recognition, certain: true, candidates: [candidate, other],
  conversation: [turn, {...turn, id: 'q2', question: 'Price?', answer: '', grounded: false}],
};
const history = {
  recognitions: [
    {...recognition, top: {landmarkName: 'Temple of Literature', confidence: 0.92, certain: true}},
    {...recognition, id: 'r2', top: {landmarkName: 'Tower', confidence: 0.3, certain: false}},
    {...recognition, id: 'r3', status: 'unknown' as const, top: null},
  ],
  page: 1, pages: 2, limits: {enabled: true, maxImageMb: 5, retentionDays: 30},
};
const asset = {uri: 'file:///temple.jpg', type: 'image/jpeg', fileName: 'temple.jpg'};

beforeEach(() => {
  jest.restoreAllMocks();
  jest.spyOn(landmarkApi, 'history').mockResolvedValue(history);
  jest.spyOn(landmarkApi, 'get').mockResolvedValue(detail);
  jest.spyOn(landmarkApi, 'analyze').mockResolvedValue(detail);
  jest.spyOn(landmarkApi, 'ask').mockResolvedValue(turn);
  jest.spyOn(landmarkApi, 'save').mockResolvedValue();
  jest.spyOn(landmarkApi, 'unsave').mockResolvedValue();
  jest.spyOn(landmarkApi, 'remove').mockResolvedValue();
  jest.spyOn(landmarkApi, 'saved').mockResolvedValue([{...landmark, id: 'v1', candidateId: 'c1'}]);
  jest.spyOn(alert, 'error').mockImplementation(() => {});
  (launchCamera as jest.Mock).mockReset().mockResolvedValue({assets: [asset]});
  (launchImageLibrary as jest.Mock).mockReset().mockResolvedValue({assets: [asset]});
});

const mount = async (element: React.ReactElement, params: Record<string, unknown> = {}) => {
  resetNav(params);
  const tree = renderApp(element);
  await flush();
  return tree;
};
// the pressable showing exactly this label, or carrying it as its accessibility label
const find = (tree: Tree, label: string) =>
  tree.root.find(
    (n: any) =>
      !!n.props.onPress && (n.props.accessibilityLabel === label || n.props.label === label),
  );
const tap = async (tree: Tree, label: string) => {
  press(find(tree, label));
  await flush();
};

describe('Landmarks', () => {
  it('takes a photo, sends it with the trip and opens the result', async () => {
    const tree = await mount(<Landmarks />, {tripId: 't1'});
    await tap(tree, t('landmarks.upload.camera'));
    expect(tree.root.findAllByType(Image)).not.toHaveLength(0);
    await tap(tree, t('landmarks.upload.analyze'));
    expect(landmarkApi.analyze).toHaveBeenCalledWith(asset, 't1', expect.any(Function));
    expect(nav.navigate).toHaveBeenCalledWith('LandmarkResult', {id: 'r1'});
  });

  it('falls back to the gallery without a camera and reports a picker error', async () => {
    (launchCamera as jest.Mock).mockResolvedValue({errorCode: 'camera_unavailable'});
    const tree = await mount(<Landmarks />);
    await tap(tree, t('landmarks.upload.camera'));
    expect(launchImageLibrary).toHaveBeenCalled();
    (launchImageLibrary as jest.Mock).mockResolvedValue({errorCode: 'permission'});
    await tap(tree, t('landmarks.upload.choose'));
    expect(alert.error).toHaveBeenCalledWith(t('landmarks.errors.generic'));
  });

  it('asks for the camera permission on Android before opening the camera', async () => {
    const os = Platform.OS;
    Platform.OS = 'android';
    const ask = jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue('denied');
    const tree = await mount(<Landmarks />);
    await tap(tree, t('landmarks.upload.camera'));
    expect(launchCamera).not.toHaveBeenCalled();
    expect(alert.error).toHaveBeenCalledWith(t('landmarks.errors.cameraDenied'));
    ask.mockResolvedValue('granted');
    await tap(tree, t('landmarks.upload.camera'));
    expect(launchCamera).toHaveBeenCalled();
    Platform.OS = os;
  });

  it('says why a photo could not be recognised', async () => {
    jest.spyOn(landmarkApi, 'analyze').mockRejectedValue(httpError(429, {code: 'LANDMARK_RATE_LIMITED', retryAfterSeconds: 120}));
    const tree = await mount(<Landmarks />);
    await tap(tree, t('landmarks.upload.choose'));
    await tap(tree, t('landmarks.upload.analyze'));
    expect(alert.error).toHaveBeenCalledWith(t('landmarks.errors.rateLimited', {minutes: 2}));
  });

  it('lists the history without stating a doubtful match, deletes after confirming and pages', async () => {
    const tree = await mount(<Landmarks />);
    expect(allText(tree)).toContain(t('landmarks.history.possibly', {name: 'Tower'}));
    expect(allText(tree)).toContain(t('landmarks.history.unknown'));
    press(tree.root.findAll((n: any) => n.type === TouchableOpacity && String(n.props.accessibilityLabel).includes('2026'))[0]);
    await act(async () => tree.root.findByType(ConfirmModal).props.onConfirm());
    await flush();
    expect(landmarkApi.remove).toHaveBeenCalledWith('r1');
    await tap(tree, t('landmarks.history.older'));
    expect(landmarkApi.history).toHaveBeenCalledWith(2);
  });

  it('shows an empty history and a failed load', async () => {
    jest.spyOn(landmarkApi, 'history').mockResolvedValue({...history, recognitions: [], pages: 1, limits: {...history.limits, enabled: false}});
    expect(allText(await mount(<Landmarks />))).toContain(t('landmarks.history.empty'));
    jest.spyOn(landmarkApi, 'history').mockRejectedValue(httpError(500));
    expect(allText(await mount(<Landmarks />))).toContain(t('landmarks.errors.generic'));
  });
});

describe('LandmarkResult', () => {
  it('shows every candidate and opens one', async () => {
    const tree = await mount(<LandmarkResult />, {id: 'r1'});
    expect(allText(tree)).toContain(t('landmarks.result.certain'));
    await tap(tree, 'Pagoda');
    expect(nav.navigate).toHaveBeenCalledWith('LandmarkDetail', {id: 'r1', candidateId: 'c2'});
  });

  it.each([
    ['landmarks.result.several', [candidate, other]],
    ['landmarks.result.unsure', [candidate]],
  ])('does not claim certainty: %s', async (key, candidates) => {
    jest.spyOn(landmarkApi, 'get').mockResolvedValue({...detail, certain: false, candidates});
    const text = allText(await mount(<LandmarkResult />, {id: 'r1'}));
    expect(text).toContain(t(key));
    expect(text).not.toContain(t('landmarks.result.certain'));
  });

  it('says when the landmark is unknown', async () => {
    jest.spyOn(landmarkApi, 'get').mockResolvedValue({...detail, recognition: {...recognition, status: 'unknown', hasImage: false}, candidates: []});
    const tree = await mount(<LandmarkResult />, {id: 'r1'});
    expect(allText(tree)).toContain(t('landmarks.result.unknown'));
    await tap(tree, t('landmarks.result.another'));
    expect(nav.goBack).toHaveBeenCalled();
  });
});

describe('LandmarkDetail', () => {
  const params = {id: 'r1', candidateId: 'c1'};

  it('shows sourced details, opens links and keeps unanswered questions honest', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const tree = await mount(<LandmarkDetail />, params);
    const text = allText(tree);
    expect(text).toContain('Built in 1070.');
    expect(text).toContain('In 1070.');
    expect(text).toContain(t('landmarks.chat.notFound'));
    tree.root
      .findAll((n: any) => n.type === TouchableOpacity && n.props.accessibilityRole === 'link')
      .forEach(link => press(link));
    expect(open).toHaveBeenCalledWith('https://en.wikipedia.org/?curid=8');
  });

  it('asks suggested and typed questions', async () => {
    const tree = await mount(<LandmarkDetail />, params);
    await tap(tree, t('landmarks.chat.suggestions.famous'));
    expect(landmarkApi.ask).toHaveBeenCalledWith('r1', 'c1', t('landmarks.chat.suggestions.famous'));
    act(() => tree.root.findByType(TextInput).props.onChangeText('  Opening hours?  '));
    await act(async () => tree.root.findByType(TextInput).props.onSubmitEditing());
    await flush();
    expect(landmarkApi.ask).toHaveBeenLastCalledWith('r1', 'c1', 'Opening hours?');
  });

  it('saves, and reports a failed question', async () => {
    jest.spyOn(landmarkApi, 'ask').mockRejectedValue(httpError(503, {code: 'AI_TIMEOUT'}));
    const tree = await mount(<LandmarkDetail />, params);
    await tap(tree, t('landmarks.saved.add'));
    expect(landmarkApi.save).toHaveBeenCalledWith('r1', 'c1');
    await tap(tree, t('landmarks.chat.suggestions.built'));
    expect(allText(tree)).toContain(t('landmarks.errors.timeout'));
  });

  it('removes from the collection and marks a doubtful candidate', async () => {
    jest.spyOn(landmarkApi, 'get').mockResolvedValue({...detail, candidates: [{...candidate, savedId: 'v1'}]});
    const tree = await mount(<LandmarkDetail />, params);
    await tap(tree, t('landmarks.saved.remove'));
    expect(landmarkApi.unsave).toHaveBeenCalledWith('v1');
    jest.spyOn(landmarkApi, 'get').mockResolvedValue(detail);
    const doubtful = allText(await mount(<LandmarkDetail />, {id: 'r1', candidateId: 'c2'}));
    expect(doubtful).toContain(t('landmarks.result.possible'));
    expect(doubtful).toContain(t('landmarks.noDetails'));
    expect(allText(await mount(<LandmarkDetail />, {id: 'r1', candidateId: 'zz'}))).toContain(t('landmarks.errors.notFound'));
  });
});

describe('LandmarkSaved', () => {
  it('opens a saved landmark and removes it after confirming', async () => {
    jest.spyOn(landmarkApi, 'unsave').mockRejectedValue(httpError(404));
    const tree = await mount(<LandmarkSaved />);
    press(tree.root.find((n: any) => n.type === TouchableOpacity && n.props.accessibilityState?.expanded === false));
    await flush();
    expect(allText(tree)).toContain('Built in 1070.');
    await tap(tree, t('landmarks.saved.removeNamed', {name: 'Temple of Literature'}));
    await act(async () => tree.root.findByType(ConfirmModal).props.onConfirm());
    await flush();
    expect(landmarkApi.unsave).toHaveBeenCalledWith('v1');
    expect(alert.error).toHaveBeenCalledWith(t('landmarks.errors.notFound'));
  });

  it('says when nothing is saved or the load fails', async () => {
    jest.spyOn(landmarkApi, 'saved').mockResolvedValue([]);
    expect(allText(await mount(<LandmarkSaved />))).toContain(t('landmarks.saved.empty'));
    jest.spyOn(landmarkApi, 'saved').mockRejectedValue(httpError(500));
    expect(allText(await mount(<LandmarkSaved />))).toContain(t('landmarks.errors.generic'));
  });
});

it('words every error', () => {
  expect(landmarkError(httpError(413, {code: 'IMAGE_TOO_LARGE'}))).toEqual({key: 'landmarks.errors.imageTooLarge', params: {max: 5}});
  expect(landmarkError(httpError(429, {code: 'LANDMARK_RATE_LIMITED'})).params).toEqual({minutes: 1});
  expect(landmarkError(httpError(503, {code: 'LANDMARK_DISABLED'})).key).toBe('landmarks.errors.disabled');
  expect(landmarkError(httpError(503, {code: 'AI_BUSY'})).key).toBe('landmarks.errors.provider');
  expect(landmarkError({isAxiosError: true}).key).toBe('common.networkError');
});

it('uses the documented endpoints', async () => {
  jest.restoreAllMocks();
  const data = {data: {landmarks: [], turn}};
  const get = jest.spyOn(api, 'get').mockResolvedValue(data as never);
  const post = jest.spyOn(api, 'post').mockResolvedValue(data as never);
  const remove = jest.spyOn(api, 'delete').mockResolvedValue(data as never);
  const progress = jest.fn();
  await landmarkApi.analyze({uri: 'file:///a.jpg'}, 't1', progress);
  await landmarkApi.history();
  await landmarkApi.get('r1');
  await landmarkApi.saved();
  await landmarkApi.ask('r1', 'c1', 'Why?');
  await landmarkApi.save('r1', 'c1');
  await landmarkApi.remove('r1');
  await landmarkApi.unsave('v1');
  const config = post.mock.calls[0][2] as any;
  config.onUploadProgress({loaded: 1, total: 4});
  config.onUploadProgress({loaded: 1});
  expect(progress.mock.calls).toEqual([[25]]);
  expect(get.mock.calls.map(call => call[0])).toEqual(['/landmark-recognition/history', '/landmark-recognition/r1', '/landmark-recognition/saved']);
  expect(post.mock.calls.map(call => call[0])).toEqual(['/landmark-recognition/analyze', '/landmark-recognition/r1/questions', '/landmark-recognition/r1/save']);
  expect(remove.mock.calls.map(call => call[0])).toEqual(['/landmark-recognition/r1', '/landmark-recognition/saved/v1']);
});
