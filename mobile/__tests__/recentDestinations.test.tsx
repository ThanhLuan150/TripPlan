import {TouchableOpacity} from 'react-native';
import i18n from '../src/i18n';
import {recentApi} from '../src/api';
import {subscribeAlert} from '../src/lib/alert';
import RecentDestinations from '../src/screens/RecentDestinations';
import {nav, resetNav} from './helpers/nav';
import {allText, flush, press, pressText, renderApp} from './helpers/render';

jest.mock('@react-navigation/native', () => require('./helpers/nav').navModule);
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  recentApi: {record: jest.fn(), list: jest.fn(), remove: jest.fn(), clear: jest.fn()},
}));

const t = (key: string, opts?: object) => (i18n.t as any)(key, opts) as string;
const api = recentApi as unknown as Record<string, jest.Mock>;
type Tree = ReturnType<typeof renderApp>;

const entry = (id: string, destination: string) => ({id, destination, viewedAt: '2026-03-01T09:00:00.000Z'});
const buttons = (tree: Tree, label: string) =>
  tree.root.findAllByType(TouchableOpacity).filter(n => n.props.accessibilityLabel === label);

let alerts: any[] = [];
let off: () => void;
beforeEach(() => {
  jest.clearAllMocks();
  resetNav();
  alerts = [];
  off = subscribeAlert(a => alerts.push(a));
});
afterEach(() => off());

describe('RecentDestinations', () => {
  it('lists the destinations in the order the server sends and opens one', async () => {
    api.list.mockResolvedValue({limit: 20, items: [entry('1', 'Đà Nẵng'), entry('2', 'Hà Giang')]});
    const tree = renderApp(<RecentDestinations />);
    await flush();

    const text = allText(tree);
    expect(text.indexOf('Đà Nẵng')).toBeLessThan(text.indexOf('Hà Giang'));
    pressText(tree, 'Hà Giang');
    expect(nav.navigate).toHaveBeenCalledWith('DestinationReviews', {destination: 'Hà Giang'});
  });

  it('shows an empty state with a way to explore and no clear button', async () => {
    api.list.mockResolvedValue({limit: 20, items: []});
    const tree = renderApp(<RecentDestinations />);
    await flush();

    expect(allText(tree)).toContain(t('recent.empty'));
    expect(allText(tree)).not.toContain(t('recent.clearAll'));
    pressText(tree, t('recent.goExplore'));
    expect(nav.navigate).toHaveBeenCalledWith('Tabs', {screen: 'Explore'});
  });

  it('shows an error when loading fails', async () => {
    api.list.mockRejectedValue(new Error('500'));
    const tree = renderApp(<RecentDestinations />);
    await flush(8);

    expect(allText(tree)).toContain(t('recent.error'));
  });

  it('removes one entry and reloads the list', async () => {
    api.list
      .mockResolvedValueOnce({limit: 20, items: [entry('1', 'Đà Nẵng'), entry('2', 'Huế')]})
      .mockResolvedValue({limit: 20, items: [entry('2', 'Huế')]});
    api.remove.mockResolvedValue({message: 'ok'});
    const tree = renderApp(<RecentDestinations />);
    await flush();

    press(buttons(tree, t('recent.remove', {place: 'Đà Nẵng'}))[0]);
    await flush();

    expect(api.remove).toHaveBeenCalledWith('1');
    expect(allText(tree)).not.toContain('Đà Nẵng');
    expect(allText(tree)).toContain('Huế');
  });

  it('reports a failed removal and reloads', async () => {
    api.list.mockResolvedValue({limit: 20, items: [entry('1', 'Huế')]});
    api.remove.mockRejectedValue(new Error('404'));
    const tree = renderApp(<RecentDestinations />);
    await flush();

    press(buttons(tree, t('recent.remove', {place: 'Huế'}))[0]);
    await flush();

    expect(alerts.length).toBeGreaterThan(0);
    expect(api.list.mock.calls.length).toBeGreaterThan(1);
  });

  it('asks before clearing everything, then clears', async () => {
    api.list
      .mockResolvedValueOnce({limit: 20, items: [entry('1', 'Huế')]})
      .mockResolvedValue({limit: 20, items: []});
    api.clear.mockResolvedValue({message: 'ok'});
    const tree = renderApp(<RecentDestinations />);
    await flush();

    pressText(tree, t('recent.clearAll'));
    expect(api.clear).not.toHaveBeenCalled();
    pressText(tree, t('recent.clearAction'), 'last');
    await flush();

    expect(api.clear).toHaveBeenCalled();
    expect(allText(tree)).toContain(t('recent.empty'));
  });

  it('keeps the history when the confirmation is cancelled', async () => {
    api.list.mockResolvedValue({limit: 20, items: [entry('1', 'Huế')]});
    const tree = renderApp(<RecentDestinations />);
    await flush();

    pressText(tree, t('recent.clearAll'));
    pressText(tree, t('common.cancel'), 'last');
    await flush();

    expect(api.clear).not.toHaveBeenCalled();
    expect(allText(tree)).toContain('Huế');
  });

  it('reports a failed clear', async () => {
    api.list.mockResolvedValue({limit: 20, items: [entry('1', 'Huế')]});
    api.clear.mockRejectedValue(new Error('500'));
    const tree = renderApp(<RecentDestinations />);
    await flush();

    pressText(tree, t('recent.clearAll'));
    pressText(tree, t('recent.clearAction'), 'last');
    await flush();

    expect(alerts.length).toBeGreaterThan(0);
    expect(allText(tree)).toContain('Huế');
  });

  it('goes back with the back pill', async () => {
    api.list.mockResolvedValue({limit: 20, items: []});
    const tree = renderApp(<RecentDestinations />);
    await flush();

    press(tree.root.findAllByType(TouchableOpacity)[0]);
    expect(nav.goBack).toHaveBeenCalled();
  });
});
