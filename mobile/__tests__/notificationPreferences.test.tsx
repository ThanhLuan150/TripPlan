import {Switch, TouchableOpacity} from 'react-native';
import i18n from '../src/i18n';
import {profileApi} from '../src/api';
import NotificationPreferences from '../src/screens/NotificationPreferences';
import {subscribeAlert} from '../src/lib/alert';
import {nav, resetNav} from './helpers/nav';
import {act, allText, flush, press, renderApp} from './helpers/render';

jest.mock('@react-navigation/native', () => require('./helpers/nav').navModule);
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  profileApi: {
    notificationPreferences: jest.fn(),
    saveNotificationPreferences: jest.fn(),
  },
}));

const t = (key: string) => (i18n.t as any)(key) as string;
const typeTitle = (type: string) => t(`profile.notificationPreferences.types.${type}.title`);
const TYPES = ['updates', 'tips', 'promotions', 'likes', 'comments', 'replies', 'follows', 'mentions', 'interactions'];
const allOn = {updates: true, tips: true, promotions: true, likes: true, comments: true, replies: true, follows: true, mentions: true, interactions: true};
const state = (preferences = allOn) => ({preferences, mandatory: ['system']});

const mount = async (data: any = state()) => {
  (profileApi.notificationPreferences as jest.Mock).mockResolvedValue(data);
  const tree = renderApp(<NotificationPreferences />);
  await flush();
  return tree;
};
type Tree = Awaited<ReturnType<typeof mount>>;
const switchOf = (tree: Tree, type: string) =>
  tree.root.findAllByType(Switch).find(s => s.props.accessibilityLabel === typeTitle(type))!;

let alerts: any[] = [];
let off: () => void;
beforeEach(() => {
  jest.clearAllMocks();
  resetNav();
  alerts = [];
  off = subscribeAlert(a => alerts.push(a));
});
afterEach(() => off());

describe('NotificationPreferences screen', () => {
  it('shows every optional type on for a new account, and the required notices as always on', async () => {
    const tree = await mount();
    for (const type of TYPES) {
      expect(switchOf(tree, type).props.value).toBe(true);
    }
    expect(tree.root.findAllByType(Switch)).toHaveLength(TYPES.length);
    expect(allText(tree)).toContain(typeTitle('system'));
    expect(allText(tree)).toContain(t('profile.notificationPreferences.alwaysOn'));
  });

  it('shows the saved choices', async () => {
    const tree = await mount(state({...allOn, tips: false, promotions: false, mentions: false}));
    expect(switchOf(tree, 'tips').props.value).toBe(false);
    expect(switchOf(tree, 'promotions').props.value).toBe(false);
    expect(switchOf(tree, 'updates').props.value).toBe(true);
  });

  it.each(TYPES)('turns %s off and back on, saving only that type', async type => {
    (profileApi.saveNotificationPreferences as jest.Mock)
      .mockResolvedValueOnce({message: 'ok', ...state({...allOn, [type]: false})})
      .mockResolvedValueOnce({message: 'ok', ...state()});
    const tree = await mount();

    await act(async () => switchOf(tree, type).props.onValueChange(false));
    await flush();
    expect(profileApi.saveNotificationPreferences).toHaveBeenLastCalledWith({[type]: false});
    expect(switchOf(tree, type).props.value).toBe(false);
    expect(alerts.at(-1)).toMatchObject({type: 'success', message: t('profile.notificationPreferences.saved')});

    await act(async () => switchOf(tree, type).props.onValueChange(true));
    await flush();
    expect(profileApi.saveNotificationPreferences).toHaveBeenLastCalledWith({[type]: true});
    expect(switchOf(tree, type).props.value).toBe(true);
  });

  it('puts the switch back and shows an error when saving fails', async () => {
    (profileApi.saveNotificationPreferences as jest.Mock).mockRejectedValue(new Error('boom'));
    const tree = await mount();

    await act(async () => switchOf(tree, 'tips').props.onValueChange(false));
    await flush();

    expect(switchOf(tree, 'tips').props.value).toBe(true);
    expect(alerts.at(-1)).toMatchObject({type: 'error'});
  });

  it('says when the settings cannot be loaded', async () => {
    (profileApi.notificationPreferences as jest.Mock).mockRejectedValue(new Error('x'));
    const tree = renderApp(<NotificationPreferences />);
    await flush(10);

    expect(allText(tree)).toContain(t('profile.notificationPreferences.loadFailed'));
    expect(tree.root.findAllByType(Switch)).toHaveLength(0);
  });

  it('goes back from the header', async () => {
    const tree = await mount();
    press(tree.root.findAllByType(TouchableOpacity)[0]);
    expect(nav.goBack).toHaveBeenCalled();
  });
});
