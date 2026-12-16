// TRIP-001: what the trip page offers to the owner, an EDIT member and a VIEW member.
import {screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {tripsApi} from '@/features/trips/api/tripsApi';
import TripDetailPage from '@/features/trips/pages/TripDetailPage';
import type {TripRole} from '@/features/trips/types';
import {renderWithProviders, t} from '../../../utils/render';

vi.mock('@/features/trips/api/tripsApi');
// each editing / private block is replaced by a marker: this test is only about WHO gets it
const marker = vi.hoisted(() => (name: string) => () => <div data-testid={name} />);
vi.mock('@/features/trips/components/AiEditPanel', () => ({default: marker('ai-edit')}));
vi.mock('@/features/trips/components/DayRegeneratePanel', () => ({default: marker('day-regenerate')}));
vi.mock('@/features/trips/components/RouteOptimizePanel', () => ({default: marker('route-optimize')}));
vi.mock('@/features/trips/components/BudgetEstimatePanel', () => ({default: marker('budget')}));
vi.mock('@/features/trips/components/TripExpenses', () => ({default: marker('expenses')}));
vi.mock('@/features/trips/components/TripNotes', () => ({default: marker('notes')}));
vi.mock('@/features/trips/components/TripVisibilityButton', () => ({default: marker('visibility')}));
// the weather block is for every reader; only the AI suggestion inside it needs edit rights (it gets canEdit)
vi.mock('@/features/trips/components/WeatherWidget', () => ({
  default: ({canEdit}: {canEdit: boolean}) => <div data-testid="weather" data-can-edit={String(canEdit)} />,
}));

const trip = (role?: TripRole) => ({
  role,
  location: 'Lâm Đồng',
  startDate: '2026-03-02T09:00:00',
  endDate: '2026-03-03T09:00:00',
  dataTripDays: [
    {
      title: 'Trung tâm Đà Lạt',
      date: '2026-03-02T09:00:00',
      transportCost: 100000,
      foodCost: 200000,
      otherCost: 0,
      challenges: [{_id: 'c2', challengeSummary: 'Ăn bánh tráng nướng', points: 10}],
    },
  ],
});

const open = async (role?: TripRole) => {
  vi.mocked(tripsApi.get).mockResolvedValue(trip(role) as never);
  const view = renderWithProviders(<TripDetailPage />, {route: '/assistant/trips/t1', path: '/assistant/trips/:idTrip'});
  await screen.findByText('Lâm Đồng');
  return view;
};
const has = (id: string) => screen.queryByTestId(id) !== null;
const button = (key: string) => screen.queryByRole('button', {name: t(key)});

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(tripsApi.favorites).mockResolvedValue([]);
  vi.mocked(tripsApi.members).mockResolvedValue({
    role: 'owner',
    me: 'o1',
    owner: {id: 'o1', fullname: 'Chủ', username: 'chu', image: '', role: 'owner'},
    members: [],
    maxMembers: 20,
  });
  vi.mocked(tripsApi.history).mockResolvedValue({items: [], page: 1, limit: 20, total: 0});
});

describe('trip page by role', () => {
  it.each([[undefined], ['owner' as const]])('the owner (role %s) gets everything', async role => {
    await open(role);

    for (const id of ['ai-edit', 'day-regenerate', 'route-optimize', 'budget', 'expenses', 'notes', 'visibility']) {
      expect(has(id), id).toBe(true);
    }
    expect(button('trips.share.open')).toBeInTheDocument();
    expect(button('trips.post.openLabel')).toBeInTheDocument();
    expect(button('trips.list.favorite')).toBeInTheDocument();
    expect(button('trips.members.open')).toBeInTheDocument();
    expect(screen.queryByText(t('trips.members.sharedWithYou'))).toBeNull();
  });

  it('an EDIT member can use the editing tools but not the owner-only blocks', async () => {
    await open('edit');

    expect(['ai-edit', 'day-regenerate', 'route-optimize'].map(has)).toEqual([true, true, true]);
    expect(['budget', 'expenses', 'notes', 'visibility'].map(has)).toEqual([false, false, false, false]);
    expect(button('trips.share.open')).toBeNull();
    expect(button('trips.post.openLabel')).toBeNull();
    expect(button('trips.list.favorite')).toBeNull();
    // they can see who is on the trip, and their role is shown
    expect(button('trips.members.open')).toBeInTheDocument();
    expect(screen.getByText(t('trips.members.sharedWithYou')).parentElement).toHaveTextContent(t('trips.members.role.edit'));
    // check-in photos belong to the owner's own progress
    expect(screen.queryByRole('button', {name: new RegExp(t('trips.detail.addPhoto'))})).toBeNull();
  });

  it('a VIEW member only reads: no editing tool at all', async () => {
    await open('view');

    for (const id of ['ai-edit', 'day-regenerate', 'route-optimize', 'budget', 'expenses', 'notes', 'visibility']) {
      expect(has(id), id).toBe(false);
    }
    expect(button('trips.share.open')).toBeNull();
    expect(button('trips.post.openLabel')).toBeNull();
    expect(screen.getByText('Ăn bánh tráng nướng')).toBeInTheDocument();
    expect(screen.getByText(t('trips.members.sharedWithYou')).parentElement).toHaveTextContent(t('trips.members.role.view'));
    // PDF and map stay available to every reader
    expect(button('trips.detail.exportPdf')).toBeInTheDocument();
    expect(button('trips.detail.viewMap')).toBeInTheDocument();
  });

  it.each([
    [undefined, 'true'],
    ['owner' as const, 'true'],
    ['edit' as const, 'true'],
    ['view' as const, 'false'],
  ])('everybody sees the weather (role %s), and only editors may use its AI suggestion', async (role, canEdit) => {
    await open(role);

    expect(screen.getByTestId('weather')).toHaveAttribute('data-can-edit', canEdit);
  });

  it('opens the people dialog with the caller role', async () => {
    const user = userEvent.setup();
    await open('view');

    await user.click(button('trips.members.open')!);

    expect(await screen.findByRole('dialog', {name: t('trips.members.title')})).toBeInTheDocument();
    expect(tripsApi.members).toHaveBeenCalledWith('t1');
    // a VIEW member never gets the invitation form
    expect(screen.queryByLabelText(t('trips.members.identifier'))).toBeNull();
  });
});
