// AI-009: report a disruption, read the analysis, compare and preview recovery options, apply only after a
// confirmation, undo, and the recovery history.
import {TextInput, TouchableOpacity} from 'react-native';
import {launchImageLibrary} from 'react-native-image-picker';
import {DisruptionDetail, RecoverySuggestion, disruptionApi, tripsApi} from '../src/api';
import ConfirmModal from '../src/components/ConfirmModal';
import DropdownInput from '../src/components/DropdownInput';
import i18n from '../src/i18n';
import {subscribeAlert} from '../src/lib/alert';
import {disruptionError} from '../src/lib/disruption';
import {uploadImage} from '../src/lib/upload';
import Disruption from '../src/screens/Disruption';
import TripDisruptions from '../src/screens/TripDisruptions';
import {httpError} from './helpers/copilot';
import {nav, resetNav} from './helpers/nav';
import {act, allText, flush, press, renderApp} from './helpers/render';

jest.mock('@react-navigation/native', () => require('./helpers/nav').navModule);
jest.mock('react-native-image-picker', () => ({launchImageLibrary: jest.fn()}));
jest.mock('../src/lib/upload', () => ({uploadImage: jest.fn()}));
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  tripsApi: {get: jest.fn()},
  disruptionApi: {list: jest.fn(), report: jest.fn(), get: jest.fn(), analyze: jest.fn(), recoveryOptions: jest.fn(), apply: jest.fn(), undo: jest.fn()},
}));

const api = disruptionApi as jest.Mocked<typeof disruptionApi>;
const t = (key: string, opts?: object) => (i18n.t as any)(key, opts) as string;
type Tree = ReturnType<typeof renderApp>;

const dayPreview = (after: DisruptionDetail['history'][number]['days'][number]['after']) => ({
  dayId: 'd1',
  number: 1,
  date: '2026-12-20',
  title: 'Ngày 1',
  before: [{id: 'a1', name: 'Hồ Xuân Hương'}],
  after,
});
const suggestion = (over: Partial<RecoverySuggestion> = {}): RecoverySuggestion => ({
  id: 's1',
  scenario: 'skip',
  title: 'Bỏ chợ đêm',
  impactSummary: 'Nhẹ hơn',
  proposedChanges: [{type: 'skip', name: 'Chợ đêm', day: 1}],
  timeImpactMinutes: -60,
  additionalCost: null,
  pros: ['Đỡ vội'],
  cons: ['Không đi chợ'],
  verify: ['Giờ đóng cửa'],
  status: 'proposed',
  stale: false,
  applicable: true,
  preview: [dayPreview([])],
  ...over,
});
const analysis = {
  summary: 'Buổi tối bị ảnh hưởng.',
  affected: [{activityId: 'a2', day: 1, name: 'Chợ đêm', impact: 'blocked' as const, explanation: 'Đến muộn', completed: true}],
  subsequent: [{activityId: 'a3', day: 1, name: 'Cà phê khuya'}],
  dependencies: [{from: 'Hồ', to: 'Chợ', reason: 'đi bộ'}],
  conflicts: ['Lịch dày'],
  remainingTime: 'Còn 2 ngày',
  remainingDays: 3,
  verify: ['Giờ bay'],
};
const detail = (over: Partial<DisruptionDetail> = {}, disruption: Partial<DisruptionDetail['disruption']> = {}): DisruptionDetail => ({
  disruption: {
    id: 'x1',
    tripPlanId: 't1',
    reportedBy: 'An',
    category: 'flight',
    customCategory: '',
    description: 'Chuyến bay trễ',
    affectedActivityIds: [],
    date: '2026-12-20',
    expectedDelayMinutes: 240,
    attachments: [],
    status: 'reported',
    analysis: null,
    createdAt: '2026-12-20T08:00:00.000Z',
    ...disruption,
  },
  suggestions: [],
  history: [],
  canEdit: true,
  ...over,
});
const trip = {
  dataTripDays: [
    {_id: 'd1', title: 'Ngày 1', date: '2026-12-20T00:00:00.000Z', challenges: [{_id: 'a1', nameLocation: 'Hồ Xuân Hương', challengeSummary: 'x', points: 1}, {_id: 'a2', challengeSummary: 'Chợ đêm', points: 1}]},
  ],
};

let alerts: any[] = [];
let off: () => void;
beforeEach(() => {
  jest.resetAllMocks();
  alerts = [];
  off = subscribeAlert(a => alerts.push(a));
  (tripsApi.get as jest.Mock).mockResolvedValue(trip);
  api.list.mockResolvedValue({disruptions: [], canEdit: true});
  api.report.mockResolvedValue(detail().disruption);
  api.get.mockResolvedValue(detail());
});
afterEach(() => off());

const mount = async (element: React.ReactElement, params: Record<string, unknown>) => {
  resetNav(params);
  const tree = renderApp(element);
  await flush();
  return tree;
};
const listScreen = () => mount(<TripDisruptions />, {id: 't1'});
const detailScreen = () => mount(<Disruption />, {tripId: 't1', id: 'x1'});
const byLabel = (tree: Tree, label: string) =>
  tree.root.findAll(n => n.type === TouchableOpacity && n.props.accessibilityLabel === label)[0];
const input = (tree: Tree, label: string) => tree.root.findAllByType(TextInput).find(n => n.props.accessibilityLabel === label)!;
const write = (tree: Tree, label: string, value: string) => act(() => input(tree, label).props.onChangeText(value));
const tap = async (tree: Tree, label: string) => {
  press(byLabel(tree, label));
  await flush();
};
const byId = (tree: Tree, testID: string) => tree.root.findAll(n => n.props.testID === testID && typeof n.type === 'string');
const confirm = async (tree: Tree) => {
  act(() => tree.root.findByType(ConfirmModal).props.onConfirm());
  await flush();
};

describe('TripDisruptions: report', () => {
  it('sends the chosen category, day, activities, description, delay and photo, then opens the report', async () => {
    (launchImageLibrary as jest.Mock).mockResolvedValue({assets: [{uri: 'file://a.jpg'}]});
    (uploadImage as jest.Mock).mockResolvedValue('http://x/files/1');
    const tree = await listScreen();
    const [category, day] = tree.root.findAllByType(DropdownInput);
    act(() => category.props.onToggle());
    act(() => category.props.onPick(t('disruption.categories.other')));
    act(() => day.props.onToggle());
    act(() => tree.root.findAllByType(DropdownInput)[1].props.onPick(tree.root.findAllByType(DropdownInput)[1].props.options[1]));
    write(tree, t('disruption.customCategory'), 'Đau chân');
    await tap(tree, 'Chợ đêm');
    await tap(tree, 'Hồ Xuân Hương');
    await tap(tree, 'Hồ Xuân Hương');
    write(tree, t('disruption.description'), 'Đi lại khó');
    write(tree, t('disruption.delay'), '90');
    await tap(tree, t('disruption.addPhoto'));
    await tap(tree, t('disruption.submit'));

    expect(api.report).toHaveBeenCalledWith('t1', {
      category: 'other',
      customCategory: 'Đau chân',
      description: 'Đi lại khó',
      affectedActivityIds: ['a2'],
      date: '2026-12-20',
      expectedDelayMinutes: 90,
      attachments: ['http://x/files/1'],
    });
    expect(nav.navigate).toHaveBeenCalledWith('Disruption', {tripId: 't1', id: 'x1'});
  });

  it('checks the description and delay, removes a photo and reports upload and server errors', async () => {
    (launchImageLibrary as jest.Mock).mockResolvedValue({assets: [{uri: 'file://a.jpg'}]});
    (uploadImage as jest.Mock).mockResolvedValueOnce('http://x/files/1').mockRejectedValueOnce(new Error('no'));
    const tree = await listScreen();
    write(tree, t('disruption.delay'), 'abc');
    await tap(tree, t('disruption.submit'));
    expect(allText(tree)).toContain(t('disruption.errors.description'));
    expect(allText(tree)).toContain(t('disruption.errors.delay'));
    expect(api.report).not.toHaveBeenCalled();

    await tap(tree, t('disruption.addPhoto'));
    await tap(tree, t('disruption.removePhoto', {number: 1}));
    expect(byLabel(tree, t('disruption.removePhoto', {number: 1}))).toBeUndefined();
    await tap(tree, t('disruption.addPhoto'));
    expect(alerts.at(-1).title).toBe(t('disruption.errors.generic'));

    (launchImageLibrary as jest.Mock).mockResolvedValue({});
    await tap(tree, t('disruption.addPhoto'));
    expect(uploadImage).toHaveBeenCalledTimes(2);

    api.report.mockRejectedValue(httpError(403, {code: 'VIEW_ONLY'}));
    write(tree, t('disruption.delay'), '');
    write(tree, t('disruption.description'), 'Trễ');
    await tap(tree, t('disruption.submit'));
    expect(alerts.at(-1).title).toBe(t('disruption.errors.viewOnly'));
  });

  it('lists the history and gives a view member no form', async () => {
    api.list.mockResolvedValue({disruptions: [detail({}, {status: 'applied'}).disruption], canEdit: false});
    const tree = await listScreen();
    const text = allText(tree);
    expect(text).toContain(t('disruption.viewOnly'));
    expect(text).toContain(t('disruption.status.applied'));
    expect(text).not.toContain(t('disruption.reportTitle'));
    const card = tree.root.findAll(n => n.type === TouchableOpacity && n.props.accessibilityRole === 'button').at(-1)!;
    press(card);
    expect(nav.navigate).toHaveBeenCalledWith('Disruption', {tripId: 't1', id: 'x1'});
  });

  it('offers only days that have a date and sends no custom category by default', async () => {
    (tripsApi.get as jest.Mock).mockResolvedValue({dataTripDays: [{title: 'Ngày 1', date: '', challenges: []}]});
    const tree = await listScreen();
    const day = tree.root.findAllByType(DropdownInput)[1];
    expect(day.props.options).toEqual([t('disruption.noDay')]);
    act(() => day.props.onToggle());
    act(() => tree.root.findAllByType(DropdownInput)[1].props.onToggle());
    write(tree, t('disruption.description'), 'Trễ');
    await tap(tree, t('disruption.submit'));
    expect(api.report).toHaveBeenCalledWith('t1', {category: 'flight', description: 'Trễ', affectedActivityIds: [], date: null, expectedDelayMinutes: null, attachments: []});
  });

  it('can retry a failed load', async () => {
    api.list.mockRejectedValueOnce(httpError(500));
    const tree = await listScreen();
    expect(allText(tree)).toContain(t('disruption.errors.loadFailed'));
    await tap(tree, t('copilot.retry'));
    expect(allText(tree)).toContain(t('disruption.empty'));
  });
});

describe('Disruption', () => {
  const ready = () =>
    detail(
      {
        suggestions: [
          suggestion(),
          suggestion({id: 's2', scenario: 'move', timeImpactMinutes: 30, preview: [dayPreview([{id: 'a9', name: 'Thác', change: 'moved_in'}, {id: 'a8', name: 'Quảng trường', change: 'replaced'}])]}),
          suggestion({id: 's3', scenario: 'minor_adjust', timeImpactMinutes: 0, preview: []}),
          suggestion({id: 's4', scenario: 'replace', stale: true, applicable: false, preview: null, timeImpactMinutes: null, status: 'undone'}),
        ],
      },
      {status: 'options_ready', analysis, attachments: ['http://x/files/1']},
    );
  const previewOf = async (tree: Tree, scenario: string) => {
    press(byId(tree, `scenario-${scenario}`)[0].findAll(n => n.props.accessibilityLabel === t('disruption.options.preview'))[0] as any);
    await flush();
  };

  it('analyses, asks for options and shows the impact', async () => {
    api.analyze.mockResolvedValue(detail({}, {status: 'analyzed', analysis}));
    api.recoveryOptions.mockResolvedValue(ready());
    const tree = await detailScreen();
    expect(allText(tree)).toContain(t('disruption.unverified'));
    await tap(tree, t('disruption.analysis.run'));
    const text = allText(tree);
    for (const value of ['Chợ đêm', 'Đến muộn', 'Cà phê khuya', 'Lịch dày', 'Giờ bay', t('disruption.analysis.completed')]) {
      expect(text).toContain(value);
    }
    await tap(tree, t('disruption.options.run'));
    expect(byId(tree, 'scenario-skip')).toHaveLength(1);
    expect(allText(tree)).toContain(t('disruption.options.costUnknown'));
    expect(allText(tree)).toContain(t('disruption.options.stale'));
  });

  it('applies only after the confirmation', async () => {
    api.get.mockResolvedValue(ready());
    api.apply.mockResolvedValue(detail({}, {status: 'applied', analysis}));
    const tree = await detailScreen();
    await previewOf(tree, 'minor_adjust');
    expect(allText(tree)).toContain(t('disruption.options.noChanges'));
    await previewOf(tree, 'move');
    expect(allText(tree)).toContain(t('disruption.options.movedIn'));
    expect(allText(tree)).toContain(t('disruption.options.replaced'));

    await tap(tree, t('disruption.apply.button'));
    expect(api.apply).not.toHaveBeenCalled();
    act(() => tree.root.findByType(ConfirmModal).props.onCancel());
    expect(tree.root.findByType(ConfirmModal).props.visible).toBe(false);
    await tap(tree, t('disruption.apply.button'));
    await confirm(tree);
    expect(api.apply).toHaveBeenCalledWith('x1', 's2');
    expect(alerts.at(-1).title).toBe(t('disruption.apply.done'));
  });

  it('shows the history and undoes after the confirmation', async () => {
    const entry = {id: 'h1', suggestionId: 's1', appliedBy: 'An', appliedAt: '2026-12-20T09:00:00.000Z', undoneAt: null, undoneBy: null, days: [dayPreview([])]};
    api.get.mockResolvedValue(detail({history: [entry]}, {status: 'applied', analysis: {...analysis, affected: [], dependencies: [{from: 'A', to: 'B', reason: ''}]}}));
    api.undo.mockResolvedValue(detail({history: [{...entry, undoneAt: '2026-12-20T10:00:00.000Z', undoneBy: 'Bình'}]}, {status: 'undone', analysis}));
    const tree = await detailScreen();
    expect(allText(tree)).toContain(t('disruption.analysis.none'));
    await tap(tree, t('disruption.undo.button'));
    expect(api.undo).not.toHaveBeenCalled();
    await confirm(tree);
    expect(api.undo).toHaveBeenCalledWith('x1');
    expect(allText(tree)).toContain('Bình');
  });

  it('says why a step failed, and lets a view member change nothing', async () => {
    api.analyze.mockRejectedValue(httpError(429, {code: 'DISRUPTION_RATE_LIMITED', retryAfterSeconds: 120}));
    const tree = await detailScreen();
    await tap(tree, t('disruption.analysis.run'));
    expect(alerts.at(-1).title).toBe(t('disruption.errors.rateLimited', {minutes: 2}));

    api.get.mockResolvedValue({...ready(), canEdit: false});
    const viewer = await detailScreen();
    expect(byLabel(viewer, t('disruption.analysis.again'))).toBeUndefined();
    expect(byLabel(viewer, t('disruption.options.again'))).toBeUndefined();
  });

  it('shows the other shapes: a custom category, no delay or day, and an empty analysis', async () => {
    api.get.mockResolvedValue(
      detail(
        {suggestions: [suggestion({preview: [{...dayPreview([]), date: null}]})], canEdit: false},
        {customCategory: 'Đau chân', expectedDelayMinutes: null, date: null, reportedBy: '', status: 'options_ready', analysis: {...analysis, affected: [{...analysis.affected[0], explanation: '', completed: false}], remainingTime: ''}},
      ),
    );
    const tree = await detailScreen();
    expect(allText(tree)).toContain('Đau chân');
    await previewOf(tree, 'skip');
    expect(allText(tree)).toContain(t('disruption.options.emptyDay'));
    expect(byLabel(tree, t('disruption.apply.button'))).toBeUndefined();
  });

  it('can retry when the disruption cannot be opened', async () => {
    api.get.mockRejectedValueOnce(httpError(404));
    const tree = await detailScreen();
    expect(allText(tree)).toContain(t('disruption.errors.notFound'));
    await tap(tree, t('copilot.retry'));
    expect(allText(tree)).toContain('Chuyến bay trễ');
  });
});

describe('disruptionError', () => {
  it.each([
    [httpError(429, {code: 'DISRUPTION_RATE_LIMITED'}), 'disruption.errors.rateLimited'],
    [httpError(503, {code: 'DISRUPTION_DISABLED'}), 'disruption.errors.disabled'],
    [httpError(503, {code: 'AI_BUSY'}), 'disruption.errors.provider'],
    [httpError(409, {code: 'ITINERARY_CHANGED'}), 'disruption.errors.changed'],
    [Object.assign(new Error('x'), {isAxiosError: true}), 'common.networkError'],
    [httpError(500), 'disruption.errors.generic'],
  ])('%#', (error, key) => expect(disruptionError(error).key).toBe(key));
});

describe('Disruption: proposed changes', () => {
  it('says each change in words on the card, before any preview', async () => {
    api.get.mockResolvedValue(
      detail(
        {
          suggestions: [
            suggestion({
              proposedChanges: [
                {type: 'move', name: 'Chợ đêm', day: 1, toDay: 2},
                {type: 'replace', name: 'Hồ', day: 1, replacement: {name: 'Bảo tàng'}},
                {type: 'reorder', day: 2},
              ],
            }),
            suggestion({id: 's2', scenario: 'minor_adjust', proposedChanges: []}),
          ],
        },
        {status: 'options_ready', analysis},
      ),
    );
    const tree = await detailScreen();

    const text = allText(tree);
    expect(text).toContain(t('disruption.options.change.move', {name: 'Chợ đêm', day: 1, toDay: 2}));
    expect(text).toContain(t('disruption.options.change.replace', {name: 'Hồ', to: 'Bảo tàng', day: 1}));
    expect(text).toContain(t('disruption.options.change.reorder', {day: 2}));
    expect(text).toContain(t('disruption.options.noChanges'));
  });
});
