import {TextInput, TouchableOpacity} from 'react-native';
import i18n from '../src/i18n';
import {tripsApi} from '../src/api';
import TripDescription from '../src/components/TripDescription';
import SearchFab from '../src/components/SearchFab';
import {nav, resetNav} from './helpers/nav';
import {act, allText, flush, press, renderApp} from './helpers/render';

jest.mock('@react-navigation/native', () => require('./helpers/nav').navModule);
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  tripsApi: {setDescription: jest.fn()},
}));

const t = (key: string, opts?: object) => (i18n.t as any)(key, opts) as string;
const set = tripsApi.setDescription as jest.Mock;
const byLabel = (tree: ReturnType<typeof renderApp>, label: string) =>
  tree.root.findAllByType(TouchableOpacity).find(n => n.props.accessibilityLabel === label);

beforeEach(() => {
  jest.clearAllMocks();
  resetNav();
});

describe('TripDescription', () => {
  it('shows the text to a member without a way to change it, and nothing when there is none', () => {
    const tree = renderApp(<TripDescription tripId="t1" description="Slow days" canEdit={false} />);
    expect(allText(tree)).toContain('Slow days');
    expect(byLabel(tree, t('trips.description.edit'))).toBeUndefined();

    const none = renderApp(<TripDescription tripId="t1" canEdit={false} />);
    expect(none.toJSON()).toBeNull();
  });

  it('invites the owner to write one', () => {
    const tree = renderApp(<TripDescription tripId="t1" canEdit />);

    expect(allText(tree)).toContain(t('trips.description.empty'));
  });

  it('lets the owner edit and save', async () => {
    set.mockResolvedValue({description: 'New text'});
    const tree = renderApp(<TripDescription tripId="t1" description="Old" canEdit />);

    press(byLabel(tree, t('trips.description.edit'))!);
    act(() => tree.root.findByType(TextInput).props.onChangeText('New text'));
    expect(allText(tree)).toContain('8/500');
    await act(async () => press(tree.root.findAllByType(TouchableOpacity).find(n => allText({root: n} as any) === t('trips.description.save'))!));
    await flush();

    expect(set).toHaveBeenCalledWith('t1', 'New text');
  });

  it('cancel keeps the old text and a failure keeps the form open', async () => {
    set.mockRejectedValue(new Error('down'));
    const tree = renderApp(<TripDescription tripId="t1" description="Old" canEdit />);

    press(byLabel(tree, t('trips.description.edit'))!);
    const touchable = (label: string) =>
      tree.root.findAllByType(TouchableOpacity).find(n => allText({root: n} as any) === label)!;
    press(touchable(t('common.cancel')));
    expect(allText(tree)).toContain('Old');
    expect(set).not.toHaveBeenCalled();

    press(byLabel(tree, t('trips.description.edit'))!);
    await act(async () => press(touchable(t('trips.description.save'))));
    await flush();

    expect(tree.root.findAllByType(TextInput)).toHaveLength(1);
  });
});

describe('SearchFab', () => {
  it('opens the global search from every tab but Home', () => {
    const tree = renderApp(<SearchFab current="Explore" />);

    press(byLabel(tree, t('search.open'))!);

    expect(nav.navigate).toHaveBeenCalledWith('Search');
    expect(renderApp(<SearchFab current="Home" />).toJSON()).toBeNull();
  });
});
