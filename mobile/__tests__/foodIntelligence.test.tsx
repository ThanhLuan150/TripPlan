// AI-010: capture or pick a menu, the results, dish detail and questions, saved dishes and food preferences.
import {Image, PermissionsAndroid, Platform, TextInput, TouchableOpacity} from 'react-native';
import ImageCropPicker from 'react-native-image-crop-picker';
import {launchCamera, launchImageLibrary} from 'react-native-image-picker';
import {Dish, foodApi} from '../src/api';
import ConfirmModal from '../src/components/ConfirmModal';
import i18n from '../src/i18n';
import {subscribeAlert} from '../src/lib/alert';
import {api} from '../src/lib/apiClient';
import {foodError, menuImageSource} from '../src/lib/food';
import FoodAnalysis from '../src/screens/FoodAnalysis';
import FoodDish from '../src/screens/FoodDish';
import FoodMenu from '../src/screens/FoodMenu';
import FoodPreferences from '../src/screens/FoodPreferences';
import FoodSaved from '../src/screens/FoodSaved';
import {httpError} from './helpers/copilot';
import {nav, resetNav} from './helpers/nav';
import {act, allText, flush, press, renderApp} from './helpers/render';

jest.mock('@react-navigation/native', () => require('./helpers/nav').navModule);

const t = (key: string, opts?: object) => (i18n.t as any)(key, opts) as string;
type Tree = ReturnType<typeof renderApp>;

const dish = (over: Partial<Dish> = {}): Dish => ({
  id: 'p1',
  analysisId: 'm1',
  name: 'Phở bò',
  translatedName: 'Beef pho',
  description: 'tái, nạm',
  category: 'Main',
  cookingMethod: 'Simmered',
  listedIngredients: [{name: 'beef'}],
  inferredIngredients: [{name: 'fish sauce', certainty: 'possible'}],
  uncertainties: ['Pork bones?'],
  price: {text: '45.000đ'},
  confidence: 0.92,
  compatibility: {
    status: 'conflict',
    reasons: [
      {preference: 'vegetarian', ingredient: 'beef', source: 'menu', certainty: null},
      {preference: 'excluded', term: 'fish', ingredient: 'fish sauce', source: 'inferred', certainty: 'possible'},
      {preference: 'halal', ingredient: 'beef', source: 'menu', certainty: null, needsCertification: true},
    ],
  },
  alternatives: [{id: 'p2', name: 'Đậu hũ', translatedName: 'Tofu'}, {id: 'p3', name: 'Cơm', translatedName: ''}],
  savedId: null,
  ...over,
});
const tofu = dish({
  id: 'p2', name: 'Đậu hũ', translatedName: '', description: '', category: '', cookingMethod: '', listedIngredients: [], inferredIngredients: [],
  uncertainties: [], price: null, confidence: 0.4, compatibility: {status: 'not_checked', reasons: []}, alternatives: [], savedId: 's2',
});
const analysis = {id: 'm1', status: 'completed' as const, dishCount: 2, createdAt: '2026-12-20T10:00:00.000Z', hasImage: true, imageExpiresAt: '2027-01-19T10:00:00.000Z'};
const list = (over: object = {}) => ({
  analyses: [analysis, {...analysis, id: 'm2', status: 'failed' as const}],
  page: 1,
  pages: 2,
  limits: {enabled: true, maxImageMb: 5, retentionDays: 30},
  ...over,
});
const detail = (over: object = {}) => ({
  analysis,
  extractedText: 'Phở bò 45.000đ',
  preferences: {preferenceType: ['vegetarian' as const], excludedIngredients: []},
  dishes: [dish(), tofu],
  ...over,
});

let alerts: any[] = [];
let off: () => void;
beforeEach(() => {
  jest.restoreAllMocks();
  alerts = [];
  off = subscribeAlert(a => alerts.push(a));
  jest.spyOn(foodApi, 'list').mockResolvedValue(list());
  jest.spyOn(foodApi, 'get').mockResolvedValue(detail());
  jest.spyOn(foodApi, 'dish').mockResolvedValue({dish: dish(), questions: [{question: 'Spicy?', answer: 'Ask the restaurant.', createdAt: analysis.createdAt}]});
  jest.spyOn(foodApi, 'saved').mockResolvedValue([{...dish(), id: 's1', dishId: 'p1'}]);
  jest.spyOn(foodApi, 'preferences').mockResolvedValue({preferenceType: ['vegan'], excludedIngredients: ['peanut']});
  for (const name of ['analyze', 'remove', 'ask', 'save', 'unsave', 'savePreferences'] as const) {
    jest.spyOn(foodApi, name).mockResolvedValue(undefined as never);
  }
});
afterEach(() => off());

const mount = async (element: React.ReactElement, params: Record<string, unknown> = {}) => {
  resetNav(params);
  const tree = renderApp(element);
  await flush();
  return tree;
};
const pressables = (tree: Tree, label: string) => tree.root.findAll(n => n.type === TouchableOpacity && n.props.accessibilityLabel === label);
const tap = async (tree: Tree, key: string, opts?: object, index = 0) => {
  press(pressables(tree, t(key, opts))[index]);
  await flush();
};
const type = (tree: Tree, key: string, value: string) =>
  act(() => {
    tree.root.findAll(n => n.type === TextInput && n.props.accessibilityLabel === t(key))[0].props.onChangeText(value);
  });
const images = (tree: Tree, key: string) => tree.root.findAll(n => n.type === Image && n.props.accessibilityLabel === t(key));
const asset = {uri: 'file://menu.jpg', fileName: 'menu.jpg', type: 'image/jpeg'};

describe('FoodMenu', () => {
  it('captures a menu with the camera, previews it and analyses it for the trip', async () => {
    (launchCamera as jest.Mock).mockResolvedValue({assets: [asset]});
    (foodApi.analyze as jest.Mock).mockResolvedValue(detail());
    const tree = await mount(<FoodMenu />, {tripId: 't1'});
    expect(allText(tree)).toContain(t('food.disclaimer'));
    await tap(tree, 'food.upload.camera');
    expect(images(tree, 'food.upload.preview')[0].props.source).toEqual({uri: asset.uri});
    await tap(tree, 'food.upload.analyze');
    expect(foodApi.analyze).toHaveBeenCalledWith(asset, 't1', expect.any(Function));
    expect(nav.navigate).toHaveBeenCalledWith('FoodAnalysis', {id: 'm1'});
  });

  it('cuts the photo before sending it, at its own size on iOS', async () => {
    (launchImageLibrary as jest.Mock).mockResolvedValue({assets: [{...asset, width: 1600, height: 2000}]});
    (ImageCropPicker.openCropper as jest.Mock).mockResolvedValue({path: '/tmp/cut.jpg', mime: 'image/jpeg', width: 800, height: 900});
    (foodApi.analyze as jest.Mock).mockResolvedValue(detail());
    const tree = await mount(<FoodMenu />);
    await tap(tree, 'food.upload.choose');
    await tap(tree, 'food.upload.crop');
    expect(ImageCropPicker.openCropper).toHaveBeenCalledWith(
      expect.objectContaining({path: asset.uri, freeStyleCropEnabled: true, width: 1600, height: 2000}),
    );
    const cut = {uri: 'file:///tmp/cut.jpg', type: 'image/jpeg', fileName: 'menu.jpg', width: 800, height: 900};
    expect(images(tree, 'food.upload.preview')[0].props.source).toEqual({uri: cut.uri});
    await tap(tree, 'food.upload.analyze');
    expect(foodApi.analyze).toHaveBeenCalledWith(cut, undefined, expect.any(Function));
    expect(ImageCropPicker.clean).toHaveBeenCalled();
  });

  it('keeps the photo when the cropper is closed, reports a failure, and sets no frame shape on Android', async () => {
    const os = Platform.OS;
    Platform.OS = 'android';
    (launchImageLibrary as jest.Mock).mockResolvedValue({assets: [asset]});
    (ImageCropPicker.openCropper as jest.Mock)
      .mockReset()
      .mockRejectedValueOnce({code: 'E_PICKER_CANCELLED'})
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce({path: 'file:///cut.jpg', mime: 'image/jpeg', width: 1, height: 1});
    const tree = await mount(<FoodMenu />);
    await tap(tree, 'food.upload.choose');
    await tap(tree, 'food.upload.crop');
    expect(alerts).toHaveLength(0);
    await tap(tree, 'food.upload.crop');
    expect(alerts.at(-1).title).toBe(t('food.errors.generic'));
    expect(images(tree, 'food.upload.preview')[0].props.source).toEqual({uri: asset.uri});
    await tap(tree, 'food.upload.crop');
    expect((ImageCropPicker.openCropper as jest.Mock).mock.calls[0][0]).not.toHaveProperty('width');
    expect(images(tree, 'food.upload.preview')[0].props.source).toEqual({uri: 'file:///cut.jpg'});
    Platform.OS = os;
  });

  it('falls back to the gallery without a camera, shows progress and explains a refusal', async () => {
    (launchCamera as jest.Mock).mockResolvedValue({errorCode: 'camera_unavailable'});
    (launchImageLibrary as jest.Mock).mockResolvedValue({assets: [asset]});
    let fail!: (e: unknown) => void;
    (foodApi.analyze as jest.Mock).mockImplementation((_a, _b, onProgress) => {
      onProgress(40);
      return new Promise((_, reject) => (fail = reject));
    });
    const tree = await mount(<FoodMenu />);
    await tap(tree, 'food.upload.camera');
    await tap(tree, 'food.upload.analyze');
    expect(allText(tree)).toContain(t('food.upload.uploading', {percent: 40}));
    await act(async () => fail(httpError(422, {code: 'MENU_UNREADABLE'})));
    await flush();
    expect(alerts.at(-1).title).toBe(t('food.errors.unreadable'));
  });

  it('asks for the camera on Android and opens it only once allowed', async () => {
    const os = Platform.OS;
    Platform.OS = 'android';
    const ask = jest.spyOn(PermissionsAndroid, 'request').mockResolvedValueOnce('denied').mockResolvedValueOnce('granted');
    (launchCamera as jest.Mock).mockReset().mockResolvedValue({assets: [asset]});
    const tree = await mount(<FoodMenu />);
    await tap(tree, 'food.upload.camera');
    expect(alerts.at(-1).title).toBe(t('food.errors.cameraDenied'));
    expect(launchCamera).not.toHaveBeenCalled();
    await tap(tree, 'food.upload.camera');
    expect(ask).toHaveBeenCalledWith(PermissionsAndroid.PERMISSIONS.CAMERA);
    expect(images(tree, 'food.upload.preview')[0].props.source).toEqual({uri: asset.uri});
    Platform.OS = os;
  });

  it('ignores a cancelled choice and reports a picker error', async () => {
    (launchImageLibrary as jest.Mock).mockResolvedValueOnce({didCancel: true}).mockResolvedValueOnce({errorCode: 'permission'});
    const tree = await mount(<FoodMenu />);
    await tap(tree, 'food.upload.choose');
    expect(images(tree, 'food.upload.preview')).toHaveLength(0);
    await tap(tree, 'food.upload.choose');
    expect(alerts.at(-1).title).toBe(t('food.errors.generic'));
  });

  it('opens, pages and deletes earlier menus after confirming, and links to the other screens', async () => {
    (foodApi.remove as jest.Mock).mockRejectedValueOnce(httpError(404));
    const tree = await mount(<FoodMenu />);
    expect(allText(tree)).toContain(t('food.history.failed'));
    await tap(tree, 'food.saved.title');
    await tap(tree, 'food.preferences.title');
    expect(nav.navigate).toHaveBeenCalledWith('FoodSaved');
    expect(nav.navigate).toHaveBeenCalledWith('FoodPreferences');
    const date = '20/12/2026';
    await tap(tree, 'food.history.delete', {date});
    const modal = () => tree.root.findByType(ConfirmModal);
    await act(async () => modal().props.onCancel());
    expect(foodApi.remove).not.toHaveBeenCalled();
    await tap(tree, 'food.history.delete', {date});
    await act(async () => modal().props.onConfirm());
    await flush();
    expect(foodApi.remove).toHaveBeenCalledWith('m1');
    expect(alerts.at(-1).title).toBe(t('food.errors.notFound'));
    await tap(tree, 'food.history.older');
    expect(foodApi.list).toHaveBeenCalledWith(2);
    await tap(tree, 'food.history.newer');
    press(tree.root.findAll(n => n.type === TouchableOpacity && !n.props.accessibilityLabel && !!n.props.style?.flex)[0]);
    expect(nav.navigate).toHaveBeenCalledWith('FoodAnalysis', {id: 'm1'});
  });

  it('says when the history is empty, the feature is off or nothing loads', async () => {
    (foodApi.list as jest.Mock).mockResolvedValue(list({analyses: [], pages: 1, limits: {enabled: false, maxImageMb: 5, retentionDays: 30}}));
    let tree = await mount(<FoodMenu />);
    expect(allText(tree)).toContain(t('food.history.empty'));
    expect(allText(tree)).toContain(t('food.errors.disabled'));
    (foodApi.list as jest.Mock).mockRejectedValue(httpError(500));
    tree = await mount(<FoodMenu />);
    await tap(tree, 'food.retry');
    expect(allText(tree)).toContain(t('food.errors.generic'));
  });
});

describe('FoodAnalysis', () => {
  it('shows dishes by category with printed and estimated ingredients apart, and saves them', async () => {
    const tree = await mount(<FoodAnalysis />, {id: 'm1'});
    const text = allText(tree);
    for (const expected of ['Main', t('food.results.otherCategory'), t('food.dish.listed'), t('food.dish.inferred'), t('food.compatibility.conflict'), t('food.dish.noPrice'), 'Phở bò 45.000đ']) {
      expect(text).toContain(expected);
    }
    expect(images(tree, 'food.results.photo')[0].props.source.uri).toContain('/food-intelligence/analyses/m1/image');
    await tap(tree, 'food.dish.save');
    expect(foodApi.save).toHaveBeenCalledWith('p1');
    await tap(tree, 'food.dish.savedMark');
    expect(foodApi.unsave).toHaveBeenCalledWith('s2');
    (foodApi.save as jest.Mock).mockRejectedValue(httpError(409, {code: 'COLLECTION_FULL'}));
    await tap(tree, 'food.dish.save');
    expect(alerts.at(-1).title).toBe(t('food.errors.collectionFull'));
    await tap(tree, 'food.dish.details');
    expect(nav.push).toHaveBeenCalledWith('FoodDish', {id: 'p1'});
  });

  it('offers the preferences, says the photo is gone, and reports a missing analysis', async () => {
    (foodApi.get as jest.Mock).mockResolvedValue(
      detail({analysis: {...analysis, status: 'failed', hasImage: false, imageExpiresAt: null}, preferences: {preferenceType: [], excludedIngredients: []}, dishes: [], extractedText: ''}),
    );
    let tree = await mount(<FoodAnalysis />, {id: 'm1'});
    expect(allText(tree)).toContain(t('food.results.photoDeleted'));
    await tap(tree, 'food.results.setPreferences');
    expect(nav.navigate).toHaveBeenCalledWith('FoodPreferences');
    (foodApi.get as jest.Mock).mockRejectedValue(httpError(404));
    tree = await mount(<FoodAnalysis />, {id: 'm1'});
    await tap(tree, 'food.retry');
    expect(allText(tree)).toContain(t('food.errors.notFound'));
  });
});

describe('FoodDish', () => {
  it('shows alternatives and asks a follow-up question', async () => {
    const tree = await mount(<FoodDish />, {id: 'p1'});
    expect(allText(tree)).toContain('Ask the restaurant.');
    press(pressables(tree, 'Đậu hũ (Tofu)')[0]);
    press(pressables(tree, 'Cơm')[0]);
    expect(nav.push).toHaveBeenCalledWith('FoodDish', {id: 'p3'});
    type(tree, 'food.questions.label', ' Pork? ');
    await tap(tree, 'food.questions.send');
    expect(foodApi.ask).toHaveBeenCalledWith('p1', 'Pork?');
    await tap(tree, 'food.dish.save');
    expect(foodApi.save).toHaveBeenCalledWith('p1');
  });

  it('reports a failed question, unsaves, and handles a missing dish', async () => {
    (foodApi.dish as jest.Mock).mockResolvedValue({dish: tofu, questions: []});
    (foodApi.ask as jest.Mock).mockRejectedValue(httpError(429, {code: 'FOOD_RATE_LIMITED', retryAfterSeconds: 120}));
    let tree = await mount(<FoodDish />, {id: 'p2'});
    type(tree, 'food.questions.label', 'Nuts?');
    await tap(tree, 'food.questions.send');
    expect(alerts.at(-1).title).toBe(t('food.errors.rateLimited', {minutes: 2}));
    await tap(tree, 'food.dish.savedMark');
    expect(foodApi.unsave).toHaveBeenCalledWith('s2');
    (foodApi.dish as jest.Mock).mockRejectedValue(httpError(404));
    tree = await mount(<FoodDish />, {id: 'p2'});
    await tap(tree, 'food.retry');
    expect(allText(tree)).toContain(t('food.errors.notFound'));
  });
});

describe('FoodSaved', () => {
  it('lists the collection, removes a dish, and shows empty and failed states', async () => {
    let tree = await mount(<FoodSaved />);
    await tap(tree, 'food.saved.remove');
    expect(foodApi.unsave).toHaveBeenCalledWith('s1');
    (foodApi.unsave as jest.Mock).mockRejectedValue(httpError(404));
    await tap(tree, 'food.saved.remove');
    expect(alerts.at(-1).title).toBe(t('food.errors.notFound'));
    (foodApi.saved as jest.Mock).mockResolvedValue([]);
    tree = await mount(<FoodSaved />);
    expect(allText(tree)).toContain(t('food.saved.empty'));
    (foodApi.saved as jest.Mock).mockRejectedValue(httpError(500));
    tree = await mount(<FoodSaved />);
    await tap(tree, 'food.retry');
    expect(allText(tree)).toContain(t('food.errors.generic'));
  });
});

describe('FoodPreferences', () => {
  it('saves the diet and the excluded ingredients', async () => {
    const tree = await mount(<FoodPreferences />);
    await tap(tree, 'food.preferences.types.halal');
    await tap(tree, 'food.preferences.types.vegan');
    type(tree, 'food.preferences.excluded', 'sesame');
    await tap(tree, 'food.preferences.add');
    type(tree, 'food.preferences.excluded', 'PEANUT');
    act(() => {
      tree.root.findByType(TextInput).props.onSubmitEditing();
    });
    await tap(tree, 'food.preferences.remove', {name: 'peanut'});
    await tap(tree, 'food.preferences.save');
    expect(foodApi.savePreferences).toHaveBeenCalledWith({preferenceType: ['halal'], excludedIngredients: ['sesame']});
    expect(alerts.at(-1).title).toBe(t('food.preferences.saved'));
    (foodApi.savePreferences as jest.Mock).mockRejectedValue(httpError(400));
    await tap(tree, 'food.preferences.save');
    expect(alerts.at(-1).title).toBe(t('food.errors.generic'));
  });

  it('can be loaded again after a failure', async () => {
    (foodApi.preferences as jest.Mock).mockRejectedValue(httpError(500));
    const tree = await mount(<FoodPreferences />);
    await tap(tree, 'food.retry');
    expect(allText(tree)).toContain(t('food.errors.generic'));
  });
});

describe('food errors and the private photo', () => {
  it.each([
    [httpError(429, {code: 'FOOD_RATE_LIMITED'}), 'food.errors.rateLimited'],
    [httpError(413, {code: 'IMAGE_TOO_LARGE'}), 'food.errors.imageTooLarge'],
    [httpError(503, {code: 'AI_BUSY'}), 'food.errors.provider'],
    [{isAxiosError: true}, 'common.networkError'],
    [new Error('x'), 'food.errors.generic'],
  ])('reads %p', (error, key) => {
    expect(foodError(error).key).toBe(key);
  });

  it('asks for the photo with the token', () => {
    expect(menuImageSource('m1').headers.Authorization).toMatch(/^Bearer /);
  });
});

describe('foodApi', () => {
  it('uploads the photo with a long time limit and calls every endpoint', async () => {
    jest.restoreAllMocks();
    const get = jest.spyOn(api, 'get').mockResolvedValue({data: {dishes: ['d']}});
    const post = jest.spyOn(api, 'post').mockResolvedValue({data: {questions: ['q']}});
    const put = jest.spyOn(api, 'put').mockResolvedValue({data: 'p'});
    const del = jest.spyOn(api, 'delete').mockResolvedValue({data: {}});
    const progress = jest.fn();
    await foodApi.analyze(asset, 't1', progress);
    const options = post.mock.calls[0][2] as any;
    expect(options.timeout).toBe(180000);
    options.onUploadProgress({loaded: 1, total: 4});
    options.onUploadProgress({loaded: 1});
    expect(progress.mock.calls).toEqual([[25]]);
    await foodApi.analyze({uri: 'file://x'});
    await foodApi.list();
    await foodApi.list(2);
    await foodApi.get('a');
    await foodApi.dish('d');
    await foodApi.preferences();
    expect(await foodApi.saved()).toEqual(['d']);
    expect(await foodApi.ask('d', 'q')).toEqual(['q']);
    await foodApi.save('d');
    await foodApi.savePreferences({preferenceType: [], excludedIngredients: []});
    await foodApi.remove('a');
    await foodApi.unsave('s');
    expect(get).toHaveBeenCalledWith('/food-intelligence/analyses', {params: {page: 2}});
    expect(put).toHaveBeenCalled();
    expect(del).toHaveBeenLastCalledWith('/food-intelligence/saved-dishes/s');
  });
});
