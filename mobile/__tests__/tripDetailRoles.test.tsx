import TripDetail from '../src/screens/TripDetail';
import TripMembersModal from '../src/components/TripMembersModal';
import ActivityRow from '../src/components/ActivityRow';
import TripExpenses from '../src/components/TripExpenses';
import {tripsApi} from '../src/api';
import {resetNav} from './helpers/nav';
import {act, flush, renderApp} from './helpers/render';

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

  it('opens the people modal with the role of the user', async () => {
    const tree = await mount('view');
    const modal = tree.root.findAllByType(TripMembersModal);
    expect(modal.length).toBeGreaterThan(0);
    expect(modal[0].props.role).toBe('view');
    expect(modal[0].props.tripId).toBe('trip1');
    act(() => modal[0].props.onLeft?.());
  });
});
