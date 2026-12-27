import TripDetail from '../src/screens/TripDetail';
import TripMembersModal from '../src/components/TripMembersModal';
import ActivityRow from '../src/components/ActivityRow';
import TripExpenses from '../src/components/TripExpenses';
import WeatherWidget from '../src/components/WeatherWidget';
import {tripsApi} from '../src/api';
import {nav, resetNav} from './helpers/nav';
import Trips from '../src/screens/Trips';
import SharedWithMeList from '../src/components/SharedWithMeList';
import i18n from '../src/i18n';
import {act, allText, flush, press, pressText, renderApp} from './helpers/render';

const t = (key: string) => (i18n.t as any)(key) as string;

// TRIP-001: what a VIEW / EDIT member sees on the trip screen.
jest.mock('@react-navigation/native', () => require('./helpers/nav').navModule);
jest.mock('../src/lib/location', () => ({getCurrentPosition: jest.fn()}));
jest.mock('../src/lib/exportPdf', () => ({exportTripPdf: jest.fn()}));
jest.mock('../src/lib/checkIn', () => ({
  ...jest.requireActual('../src/lib/checkIn'),
  checkIn: jest.fn(),
}));
jest.mock('../src/components/TripMembersModal', () => ({
  __esModule: true,
  default: jest.fn(() => null),
  RoleBadge: () => null,
}));
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  profileApi: {notifications: jest.fn(), update: jest.fn(), preferences: jest.fn()},
  reminderApi: {unread: jest.fn().mockResolvedValue(0)},
  tripsApi: {
    list: jest.fn().mockResolvedValue([]),
    listPublic: jest.fn().mockResolvedValue({page: 1, limit: 10, total: 0, items: []}),
    sharedWithMe: jest.fn().mockResolvedValue([]),
    get: jest.fn(),
    visibility: jest.fn().mockResolvedValue({visibility: 'private'}),
    notes: jest.fn().mockResolvedValue([]),
    budgetEstimate: jest.fn().mockResolvedValue(null),
    shareStatus: jest.fn().mockResolvedValue({enabled: false}),
    postStatus: jest.fn().mockResolvedValue({posted: false}),
    favorites: jest.fn().mockResolvedValue([]),
  },
}));

const detail = (role?: string) => ({
  location: 'Huế',
  startDate: '2026-03-05',
  endDate: '2026-03-06',
  ...(role ? {role} : {}),
  dataTripDays: [
    {
      title: 'Day one',
      date: '2026-03-05',
      challenges: [{_id: 'c1', challengeSummary: 'Citadel', points: 40, completed: false}],
    },
  ],
});

const mount = async (role?: string) => {
  resetNav({id: 'trip1'});
  (tripsApi.get as jest.Mock).mockResolvedValue(detail(role));
  const tree = renderApp(<TripDetail />);
  await flush();
  return tree;
};

describe('TripDetail by role', () => {
  it('the owner gets the full screen (role missing = owner)', async () => {
    const tree = await mount();
    expect(tree.root.findAllByType(TripExpenses).length).toBe(1);
    expect(tree.root.findAllByType(ActivityRow).every(r => !r.props.readOnly)).toBe(true);
  });

  it.each(['edit', 'view'])('a %s member has no expenses and read-only check-ins', async role => {
    const tree = await mount(role);
    expect(tree.root.findAllByType(TripExpenses).length).toBe(0);
    expect(tree.root.findAllByType(ActivityRow).every(r => r.props.readOnly)).toBe(true);
  });

  it.each([[undefined, true], ['owner', true], ['edit', true], ['view', false]])(
    'everybody sees the weather (role %s), and only editors may use its AI suggestion',
    async (role, canEdit) => {
      const tree = await mount(role);
      const widget = tree.root.findAllByType(WeatherWidget);
      expect(widget).toHaveLength(1);
      expect(widget[0].props.canEdit).toBe(canEdit);
      expect(widget[0].props.tripId).toBe('trip1');
    },
  );

  it('opens the people modal with the role of the user', async () => {
    const tree = await mount('view');
    const modal = tree.root.findAllByType(TripMembersModal);
    expect(modal.length).toBeGreaterThan(0);
    expect(modal[0].props.role).toBe('view');
    expect(modal[0].props.tripId).toBe('trip1');
    act(() => modal[0].props.onLeft?.());
    expect(nav.goBack).toHaveBeenCalled();
  });
});

describe('ActivityRow read only', () => {
  const challenge = {_id: 'c1', challengeSummary: 'Citadel', points: 40, completed: false};
  it('shows no photo button for a member and a pending check-in for the owner', () => {
    const {Text} = require('react-native');
    const member = renderApp(<ActivityRow challenge={challenge as any} readOnly onAddPhoto={jest.fn()} />);
    const owner = renderApp(<ActivityRow challenge={challenge as any} onAddPhoto={jest.fn()} />);
    const texts = (tree: any) => tree.root.findAllByType(Text).map((n: any) => [n.props.children].flat(Infinity).join(''));
    expect(texts(owner)).toContain('Thêm ảnh');
    expect(texts(member)).not.toContain('Thêm ảnh');
  });
});

describe('Trips shared tab', () => {
  it('switches to the shared trips and back', async () => {
    resetNav();
    const tree = renderApp(<Trips />);
    await flush();
    const tab = (key: string) => tree.root.findAll((n: any) => n.props.accessibilityRole === 'tab' && !!n.props.onPress).find((n: any) => n.findAllByType(require('react-native').Text)[0]?.props.children === key)!;
    act(() => tab(t('trips.tabShared')).props.onPress());
    await flush();
    expect(tree.root.findAllByType(SharedWithMeList).length).toBe(1);
    act(() => tab(t('trips.tabAll')).props.onPress());
    await flush();
    expect(tree.root.findAllByType(SharedWithMeList).length).toBe(0);
  });
});

// AI-008: the Live Travel Copilot of the trip, for everybody who can open it
describe('TripDetail: Live Travel Copilot', () => {
  const open = (tree: any) =>
    tree.root.find((n: any) => n.props.accessibilityLabel === t('copilot.open') && !!n.props.onPress);

  it.each([[undefined], ['edit'], ['view']])('opens the Copilot of the trip (role %s)', async role => {
    const tree = await mount(role);

    press(open(tree));

    expect(nav.navigate).toHaveBeenCalledWith('TripCopilot', {id: 'trip1'});
  });

  it.each([[undefined], ['view']])('opens menu intelligence for the trip (AI-010, role %s)', async role => {
    const tree = await mount(role);

    press(tree.root.find((n: any) => n.props.accessibilityLabel === t('food.openFromTrip') && !!n.props.onPress));

    expect(nav.navigate).toHaveBeenCalledWith('FoodMenu', {tripId: 'trip1'});
  });

  it.each([[undefined], ['view']])('opens landmark recognition for the trip (AI-014, role %s)', async role => {
    const tree = await mount(role);

    press(tree.root.find((n: any) => n.props.accessibilityLabel === t('landmarks.openFromTrip') && !!n.props.onPress));

    expect(nav.navigate).toHaveBeenCalledWith('Landmarks', {tripId: 'trip1'});
  });

  it.each([[undefined], ['view']])('opens the culture guide for the trip (AI-012, role %s)', async role => {
    const tree = await mount(role);

    press(tree.root.find((n: any) => n.props.accessibilityLabel === t('cultural.openFromTrip') && !!n.props.onPress));

    expect(nav.navigate).toHaveBeenCalledWith('Culture', {tripId: 'trip1'});
  });

  it.each([[undefined], ['view']])('opens the accessibility assistant for the trip (AI-011, role %s)', async role => {
    const tree = await mount(role);

    press(tree.root.find((n: any) => n.props.accessibilityLabel === t('accessibility.openFromTrip') && !!n.props.onPress));

    expect(nav.navigate).toHaveBeenCalledWith('Accessibility', expect.objectContaining({}));
  });

  it.each([[undefined], ['view']])('opens the disruption recovery of the trip (AI-009, role %s)', async role => {
    const tree = await mount(role);

    press(tree.root.find((n: any) => n.props.accessibilityLabel === t('disruption.open') && !!n.props.onPress));

    expect(nav.navigate).toHaveBeenCalledWith('TripDisruptions', {id: 'trip1'});
  });

  it('asks about a day that is saved (the day opens from a reminder), and only then', async () => {
    resetNav({id: 'trip1', dayId: 'd1'});
    (tripsApi.get as jest.Mock).mockResolvedValue({
      ...detail(),
      dataTripDays: [
        {_id: 'd1', title: 'Day one', date: '2026-03-05', challenges: []},
        {title: 'Day without id', date: '2026-03-06', challenges: []},
      ],
    });
    const tree = renderApp(<TripDetail />);
    await flush();

    // open the day that has no id too: it has nothing to point at, so it has no such button
    pressText(tree, 'Day without id');
    expect(allText(tree).split(t('copilot.askAboutDay')).length - 1).toBe(1);
    pressText(tree, t('copilot.askAboutDay'));

    expect(nav.navigate).toHaveBeenCalledWith('TripCopilot', {id: 'trip1', dayId: 'd1'});
  });
});
