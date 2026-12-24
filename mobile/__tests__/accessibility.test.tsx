// AI-011: preferences, place check and search, place details, assessment and comparison.
import {Linking, Text, TextInput, TouchableOpacity} from 'react-native';
import {AccessibilityAnalysis, AccessibilityAssessment, accessibilityApi} from '../src/api';
import ActivityRow from '../src/components/ActivityRow';
import DropdownInput from '../src/components/DropdownInput';
import i18n from '../src/i18n';
import {accessibilityError} from '../src/lib/accessibility';
import {subscribeAlert} from '../src/lib/alert';
import {api} from '../src/lib/apiClient';
import Accessibility from '../src/screens/Accessibility';
import AccessibilityCompare from '../src/screens/AccessibilityCompare';
import AccessibilityPlace from '../src/screens/AccessibilityPlace';
import AccessibilityPreferences from '../src/screens/AccessibilityPreferences';
import AccessibilityResult from '../src/screens/AccessibilityResult';
import {httpError} from './helpers/copilot';
import {nav, resetNav} from './helpers/nav';
import {act, allText, flush, press, renderApp} from './helpers/render';

jest.mock('@react-navigation/native', () => require('./helpers/nav').navModule);

const t = (key: string, opts?: object) => (i18n.t as any)(key, opts) as string;
type Tree = ReturnType<typeof renderApp>;

const analysis: AccessibilityAnalysis = {
  features: [{key: 'wheelchair', status: 'met', basis: 'verified', conflict: true, evidence: ['f1', 'f2', 'gone']}],
  barriers: [{key: 'braille', label: 'Braille signs', status: 'not_met', basis: 'verified', conflict: false, evidence: []}],
  missing: [{key: 'quiet', outdated: true}, {key: 'elevator', outdated: false}],
  unverified: ['wheelchair'],
  facts: [
    {id: 'f1', status: 'yes', kind: 'verified', note: 'Ramp at the gate'},
    {id: 'f2', status: 'limited', kind: 'open_data', tag: 'wheelchair=limited', distanceM: 40},
  ],
  observations: [
    {type: 'nearest_stop', distanceM: 120},
    {type: 'elevation', value: '12'},
    {type: 'steps_nearby', count: 2, distanceM: 30},
  ],
  openDataStatus: 'no_match',
};
const sources = [
  {id: 's1', kind: 'verified' as const, name: 'City office', url: 'https://example.com', date: '2026-10-01T00:00:00.000Z'},
  {id: 's2', kind: 'open_data' as const, name: 'OpenStreetMap', url: '', date: '2026-12-01T00:00:00.000Z'},
];
const destination = {id: 'd1', name: 'Imperial City', province: 'Huế', address: '1 Lê Duẩn'};
const assessment = (over: Partial<AccessibilityAssessment> = {}): AccessibilityAssessment => ({
  id: 'a1',
  destination,
  analysis,
  sourceReferences: sources,
  overall: 'partial',
  confidence: 0.55,
  confidenceLevel: 'medium',
  summary: 'Mostly level.',
  requirements: [{...analysis.features[0], explanation: 'Ramps are recorded.', difficulty: 'Cobbles.'}],
  custom: [{text: 'Benches', status: 'met', basis: 'ai', evidence: ['f1'], explanation: ''}],
  difficulties: ['Long walk'],
  alternatives: [{id: 'd2', name: 'Museum', province: 'Huế', address: '', met: 1, total: 2}],
  aiStatus: 'failed',
  assessedAt: '2026-12-20T10:00:00.000Z',
  stale: true,
  ...over,
});
const categories = [
  {key: 'wheelchair', builtin: true, labelEn: 'x', labelVi: 'x'},
  {key: 'quiet', builtin: true, labelEn: 'x', labelVi: 'x'},
  {key: 'braille', builtin: false, labelEn: 'Braille signs', labelVi: 'Biển chữ nổi'},
];
const place = (id: string, name: string, over: object = {}) => ({
  id, name, province: 'Huế', address: '', features: ['wheelchair'], barriers: ['braille'], verified: true, unverified: ['braille'], ...over,
});

let alerts: any[] = [];
let off: () => void;
beforeEach(() => {
  jest.restoreAllMocks();
  alerts = [];
  off = subscribeAlert(a => alerts.push(a));
  jest.spyOn(accessibilityApi, 'categories').mockResolvedValue(categories);
  jest.spyOn(accessibilityApi, 'preferences').mockResolvedValue({requirements: ['wheelchair', 'retired'], customRequirements: ['Benches']});
  jest.spyOn(accessibilityApi, 'savePreferences').mockResolvedValue({requirements: [], customRequirements: []});
  jest.spyOn(accessibilityApi, 'places').mockResolvedValue(
    [place('d1', 'Imperial City'), place('d2', 'Museum', {verified: false, barriers: []}), place('d3', 'C'), place('d4', 'D'), place('d5', 'E')],
  );
  jest.spyOn(accessibilityApi, 'place').mockResolvedValue({destination, analysis, sourceReferences: sources});
  jest.spyOn(accessibilityApi, 'assess').mockResolvedValue(assessment());
  jest.spyOn(accessibilityApi, 'assessment').mockResolvedValue(assessment());
  jest.spyOn(accessibilityApi, 'compare').mockResolvedValue({
    assessments: [assessment(), assessment({id: 'a2', destination: {...destination, id: 'd2', name: 'Museum'}})],
    criteria: [{key: 'wheelchair', results: ['met', 'unknown'], bases: ['verified', null]}, {key: 'custom:Benches', label: 'Benches', results: ['unknown', 'partial'], bases: [null, 'ai']}],
    best: 'd1',
  });
});
afterEach(() => off());

const mount = async (element: React.ReactElement, params: Record<string, unknown> = {}) => {
  resetNav(params);
  const tree = renderApp(element);
  await flush();
  return tree;
};
const button = (tree: Tree, label: string) =>
  tree.root.findAll(n => n.type === TouchableOpacity && n.props.accessibilityLabel === label)[0];
// The shared Button component is found by its label text.
const labelled = (tree: Tree, text: string) => {
  let node: any = tree.root.findAllByType(Text).find(n => [n.props.children].flat(Infinity).join('') === text);
  while (node && !node.props.onPress) {
    node = node.parent;
  }
  return node;
};
const tap = async (node: any) => {
  press(node);
  await flush();
};
const type = async (tree: Tree, label: string, value: string) => {
  act(() => tree.root.findAll(n => n.type === TextInput && n.props.accessibilityLabel === label)[0].props.onChangeText(value));
  await flush();
};

describe('Accessibility', () => {
  it('checks a place in a province and opens the assessment', async () => {
    const tree = await mount(<Accessibility />);
    expect(allText(tree)).toContain(t('accessibility.disclaimer'));
    expect(allText(tree)).toContain(`${t('accessibility.categories.wheelchair')} · `);
    const submit = () => tree.root.findAllByType(TextInput)[0].props.onSubmitEditing();
    act(() => submit()); // nothing typed
    expect(accessibilityApi.assess).not.toHaveBeenCalled();

    await type(tree, t('accessibility.check.name'), '  Citadel ');
    const dropdown = () => tree.root.findByType(DropdownInput);
    act(() => dropdown().props.onToggle());
    act(() => dropdown().props.onChangeText('hue'));
    expect(dropdown().props.options).toContain('Thừa Thiên Huế');
    act(() => dropdown().props.onPick('Thừa Thiên Huế'));
    expect(dropdown().props.open).toBe(false);
    await flush();
    expect(accessibilityApi.places).toHaveBeenLastCalledWith({q: undefined, province: 'Thừa Thiên Huế', features: undefined});
    await act(async () => submit());
    await flush();
    expect(accessibilityApi.assess).toHaveBeenCalledWith({name: 'Citadel', province: 'Thừa Thiên Huế'});
    expect(nav.navigate).toHaveBeenCalledWith('AccessibilityResult', {id: 'a1'});

    await tap(labelled(tree, t('accessibility.needs.edit')));
    expect(nav.navigate).toHaveBeenCalledWith('AccessibilityPreferences');
    await tap(labelled(tree, t('accessibility.check.submit')));
    await tap(tree.root.findAll(n => n.type === TouchableOpacity)[0]); // back
    expect(nav.goBack).toHaveBeenCalled();
  });

  it('searches, filters and picks two to four places to compare', async () => {
    const tree = await mount(<Accessibility />, {name: 'Citadel', province: 'Atlantis'});
    expect(accessibilityApi.places).toHaveBeenLastCalledWith({q: undefined, province: undefined, features: undefined});
    await type(tree, t('accessibility.places.search'), 'mu');
    await tap(button(tree, t('accessibility.categories.quiet')));
    expect(accessibilityApi.places).toHaveBeenLastCalledWith({q: 'mu', province: undefined, features: 'quiet'});
    await tap(button(tree, t('accessibility.categories.quiet')));

    await tap(button(tree, 'Museum'));
    expect(nav.navigate).toHaveBeenCalledWith('AccessibilityPlace', {id: 'd2'});
    const pick = (name: string) => button(tree, t('accessibility.places.select', {name}));
    const compare = (count: number) => labelled(tree, t('accessibility.places.compare', {count}));
    await tap(pick('Imperial City'));
    expect(compare(1).props.disabled).toBe(true);
    for (const name of ['Museum', 'C', 'D']) {
      await tap(pick(name));
    }
    expect(pick('E').props.disabled).toBe(true);
    await tap(pick('D'));
    await tap(compare(3));
    expect(nav.navigate).toHaveBeenCalledWith('AccessibilityCompare', {ids: ['d1', 'd2', 'd3']});
  });

  it('says when nothing is chosen, nothing matches, loading fails and a check is refused', async () => {
    jest.spyOn(accessibilityApi, 'preferences').mockResolvedValue({requirements: [], customRequirements: []});
    jest.spyOn(accessibilityApi, 'places').mockResolvedValue([]);
    jest.spyOn(accessibilityApi, 'assess').mockRejectedValue(httpError(429, {code: 'ACCESSIBILITY_RATE_LIMITED', retryAfterSeconds: 90}));
    const tree = await mount(<Accessibility />, {name: 'Citadel'});
    expect(allText(tree)).toContain(t('accessibility.needs.none'));
    expect(allText(tree)).toContain(t('accessibility.places.empty'));
    await tap(labelled(tree, t('accessibility.check.submit')));
    expect(alerts.at(-1).title).toBe(t('accessibility.errors.rateLimited', {minutes: 2}));

    const failing = jest.spyOn(accessibilityApi, 'places').mockRejectedValue(httpError(500, {}));
    const again = await mount(<Accessibility />);
    expect(allText(again)).toContain(t('accessibility.errors.generic'));
    const calls = failing.mock.calls.length;
    await tap(labelled(again, t('accessibility.retry')));
    expect(failing.mock.calls.length).toBeGreaterThan(calls);
  });
});

describe('AccessibilityPreferences', () => {
  it('edits the requirements and saves them without the retired one', async () => {
    const tree = await mount(<AccessibilityPreferences />);
    expect(allText(tree)).toContain(t('accessibility.preferences.privacy'));
    await tap(button(tree, t('accessibility.categories.quiet')));
    await tap(button(tree, 'Biển chữ nổi'));
    await tap(button(tree, t('accessibility.categories.wheelchair')));
    const field = t('accessibility.preferences.custom');
    const submit = async () => {
      act(() => tree.root.findByType(TextInput).props.onSubmitEditing());
      await flush();
    };
    await type(tree, field, ' benches ');
    await submit(); // already there
    await type(tree, field, 'Shade');
    await tap(labelled(tree, t('accessibility.preferences.add')));
    await tap(button(tree, t('accessibility.preferences.remove', {name: 'Benches'})));
    await tap(labelled(tree, t('accessibility.preferences.save')));
    expect(accessibilityApi.savePreferences).toHaveBeenCalledWith({requirements: ['quiet', 'braille'], customRequirements: ['Shade']});
    expect(alerts.at(-1).title).toBe(t('accessibility.preferences.saved'));

    for (const value of ['a', 'b', 'c', 'd', 'e']) {
      await type(tree, field, value);
      await submit();
    }
    expect(labelled(tree, t('accessibility.preferences.add')).props.disabled).toBe(true);
    jest.spyOn(accessibilityApi, 'savePreferences').mockRejectedValue(httpError(400, {code: 'INVALID_PREFERENCES'}));
    await tap(labelled(tree, t('accessibility.preferences.save')));
    expect(alerts.at(-1).title).toBe(t('accessibility.errors.invalidPreferences'));
  });

  it('offers a retry when it cannot load', async () => {
    const load = jest.spyOn(accessibilityApi, 'preferences').mockRejectedValue(httpError(503, {code: 'ACCESSIBILITY_DISABLED'}));
    const tree = await mount(<AccessibilityPreferences />);
    expect(allText(tree)).toContain(t('accessibility.errors.disabled'));
    await tap(labelled(tree, t('accessibility.retry')));
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe('AccessibilityPlace', () => {
  it('shows what is recorded, where from, and checks it', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const tree = await mount(<AccessibilityPlace />, {id: 'd1'});
    const text = allText(tree);
    for (const expected of [
      'Imperial City',
      '1 Lê Duẩn',
      'Ramp at the gate',
      'wheelchair=limited',
      'Braille signs',
      t('accessibility.analysis.conflict'),
      t('accessibility.openData.no_match'),
      t('accessibility.analysis.outdated'),
      t('accessibility.observations.nearest_stop', {value: t('accessibility.analysis.unnamed'), distance: 120}),
    ]) {
      expect(text).toContain(expected);
    }
    await tap(button(tree, 'City office'));
    expect(open).toHaveBeenCalledWith('https://example.com');
    await tap(labelled(tree, t('accessibility.check.forMe')));
    expect(accessibilityApi.assess).toHaveBeenCalledWith({destinationId: 'd1'});
    expect(nav.navigate).toHaveBeenCalledWith('AccessibilityResult', {id: 'a1'});
    await tap(tree.root.findAll(n => n.type === TouchableOpacity)[0]);
    expect(nav.goBack).toHaveBeenCalled();
  });

  it('says what is missing when nothing is recorded', async () => {
    jest.spyOn(accessibilityApi, 'place').mockResolvedValue({
      destination: {...destination, address: ''},
      analysis: {features: [], barriers: [], missing: [], unverified: [], facts: [], observations: [], openDataStatus: 'found'},
      sourceReferences: [],
    });
    jest.spyOn(accessibilityApi, 'assess').mockRejectedValue(httpError(400, {code: 'NO_REQUIREMENTS'}));
    const tree = await mount(<AccessibilityPlace />, {id: 'd1'});
    for (const key of ['noFeatures', 'noBarriers', 'nothingMissing', 'noInformation']) {
      expect(allText(tree)).toContain(t(`accessibility.analysis.${key}`));
    }
    expect(allText(tree)).toContain(t('accessibility.sources.none'));
    await tap(labelled(tree, t('accessibility.check.forMe')));
    expect(alerts.at(-1).title).toBe(t('accessibility.errors.noRequirements'));
  });

  it('offers a retry when the place cannot be loaded', async () => {
    const load = jest.spyOn(accessibilityApi, 'place').mockRejectedValue(httpError(404, {}));
    const tree = await mount(<AccessibilityPlace />, {id: 'd1'});
    expect(allText(tree)).toContain(t('accessibility.errors.notFound'));
    await tap(labelled(tree, t('accessibility.retry')));
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe('AccessibilityResult', () => {
  it('explains the fit, its confidence and the alternatives', async () => {
    const tree = await mount(<AccessibilityResult />, {id: 'a1'});
    const text = allText(tree);
    for (const expected of [
      t('accessibility.disclaimer'),
      t('accessibility.overall.partial'),
      'Ramps are recorded.',
      'Cobbles.',
      'Benches',
      'Long walk',
      t('accessibility.result.aiFailed'),
      t('accessibility.aiStatus.met'),
      t('accessibility.basis.ai'),
      t('accessibility.result.restsOnUnverified'),
      t('accessibility.result.stale'),
      t('accessibility.result.meets', {met: 1, total: 2}),
    ]) {
      expect(text).toContain(expected);
    }
    await tap(button(tree, 'Museum'));
    expect(nav.push).toHaveBeenCalledWith('AccessibilityPlace', {id: 'd2'});
    await tap(labelled(tree, t('accessibility.result.compare')));
    expect(nav.navigate).toHaveBeenCalledWith('AccessibilityCompare', {ids: ['d1', 'd2']});
    await tap(tree.root.findAll(n => n.type === TouchableOpacity)[0]);
    expect(nav.goBack).toHaveBeenCalled();
  });

  it('leaves out what an assessment does not have, and retries a failed load', async () => {
    jest.spyOn(accessibilityApi, 'assessment').mockResolvedValue(
      assessment({summary: '', aiStatus: 'used', stale: false, difficulties: [], alternatives: []}),
    );
    const tree = await mount(<AccessibilityResult />, {id: 'a1'});
    expect(allText(tree)).not.toContain(t('accessibility.result.alternatives'));
    expect(allText(tree)).not.toContain(t('accessibility.result.difficulties'));

    const load = jest.spyOn(accessibilityApi, 'assessment').mockRejectedValue(httpError(500, {code: 'AI_FAILED'}));
    load.mockClear();
    const failed = await mount(<AccessibilityResult />, {id: 'a1'});
    expect(allText(failed)).toContain(t('accessibility.errors.provider'));
    await tap(labelled(failed, t('accessibility.retry')));
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe('AccessibilityCompare', () => {
  it('lines the places up by requirement', async () => {
    const tree = await mount(<AccessibilityCompare />, {ids: ['d1', 'd2']});
    expect(accessibilityApi.compare).toHaveBeenCalledWith(['d1', 'd2']);
    expect(allText(tree)).toContain(t('accessibility.compare.best', {name: 'Imperial City'}));
    expect(allText(tree)).toContain('Benches');
    await tap(labelled(tree, t('accessibility.result.placeLink')));
    expect(nav.navigate).toHaveBeenCalledWith('AccessibilityResult', {id: 'a1'});
    await tap(tree.root.findAll(n => n.type === TouchableOpacity)[0]);
    expect(nav.goBack).toHaveBeenCalled();
  });

  it('says when no place stands out, and retries a failed load', async () => {
    jest.spyOn(accessibilityApi, 'compare').mockResolvedValue({assessments: [assessment()], criteria: [], best: null});
    const tree = await mount(<AccessibilityCompare />, {ids: ['d1', 'd2']});
    expect(allText(tree)).toContain(t('accessibility.compare.noBest'));
    const load = jest.spyOn(accessibilityApi, 'compare').mockRejectedValue(httpError(400, {code: 'INVALID_COMPARISON'}));
    load.mockClear();
    const failed = await mount(<AccessibilityCompare />, {ids: ['d1']});
    expect(allText(failed)).toContain(t('accessibility.errors.invalidComparison'));
    await tap(labelled(failed, t('accessibility.retry')));
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe('api, errors and the activity row', () => {
  it('calls the endpoints', async () => {
    jest.restoreAllMocks();
    const get = jest.spyOn(api, 'get').mockResolvedValue({data: {categories: [], destinations: []}});
    const post = jest.spyOn(api, 'post').mockResolvedValue({data: {}});
    const put = jest.spyOn(api, 'put').mockResolvedValue({data: {}});
    await accessibilityApi.categories();
    await accessibilityApi.preferences();
    await accessibilityApi.savePreferences({requirements: [], customRequirements: []});
    await accessibilityApi.places({q: 'x'});
    await accessibilityApi.place('d1');
    await accessibilityApi.assess({destinationId: 'd1'});
    await accessibilityApi.assessment('a1');
    await accessibilityApi.compare(['d1', 'd2']);
    expect(get.mock.calls.map(call => call[0])).toEqual([
      '/accessibility/categories', '/accessibility/preferences', '/accessibility/destinations',
      '/accessibility/destinations/d1', '/accessibility/assessments/a1',
    ]);
    expect(post.mock.calls.map(call => call[0])).toEqual(['/accessibility/assessments', '/accessibility/compare']);
    expect(put.mock.calls[0][0]).toBe('/accessibility/preferences');
  });

  it('turns failures into messages', () => {
    expect(accessibilityError({isAxiosError: true})).toEqual({key: 'common.networkError'});
    expect(accessibilityError(undefined)).toEqual({key: 'accessibility.errors.generic'});
    expect(accessibilityError(httpError(429, {code: 'ACCESSIBILITY_RATE_LIMITED'}))).toEqual({
      key: 'accessibility.errors.rateLimited',
      params: {minutes: 1},
    });
  });

  it('offers the check only for a named place', () => {
    const onCheckAccess = jest.fn();
    const props = {
      challenge: {_id: 'c1', nameLocation: 'Citadel'} as any,
      busy: false,
      disabled: false,
      onAddPhoto: jest.fn(),
      onRetake: jest.fn(),
    };
    const tree = renderApp(<ActivityRow {...props} onCheckAccess={onCheckAccess} />);
    press(button(tree, t('accessibility.checkPlace')));
    expect(onCheckAccess).toHaveBeenCalled();
    expect(button(renderApp(<ActivityRow {...props} />), t('accessibility.checkPlace'))).toBeUndefined();
  });
});
