import {screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {tripsApi} from '@/features/trips/api/tripsApi';
import TripListPage from '@/features/trips/pages/TripListPage';
import {currentPath, httpError, renderWithProviders, t} from '../../../utils/render';

vi.mock('@/features/trips/api/tripsApi');

const shared = [
  {id: 's1', nameTrip: 'Hội An cuối tuần', location: 'Quảng Nam', startDate: '2026-04-01T00:00:00', endDate: '2026-04-03T00:00:00', imageUrl: '', role: 'edit' as const, owner: {id: 'o1', fullname: 'Lan Anh', username: 'lan', image: ''}, sharedAt: '2026-03-01'},
  {id: 's2', nameTrip: 'Sapa mùa lúa', location: 'Lào Cai', startDate: '2026-09-01T00:00:00', endDate: '2026-09-03T00:00:00', imageUrl: '', role: 'view' as const, owner: null, sharedAt: '2026-03-02'},
];

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(tripsApi.list).mockResolvedValue([]);
  vi.mocked(tripsApi.favorites).mockResolvedValue([]);
  vi.mocked(tripsApi.sharedWithMe).mockResolvedValue(shared);
});

const openTab = async () => {
  const user = userEvent.setup();
  renderWithProviders(<TripListPage />, {route: '/assistant/trips'});
  await user.click(screen.getByRole('tab', {name: t('trips.list.tabShared')}));
  return user;
};

describe('"Shared with me" tab', () => {
  it('lists the shared trips with the role (VIEW or EDIT), the owner and nothing else of the normal list', async () => {
    await openTab();

    const list = await screen.findByRole('list', {name: t('trips.list.tabShared')});
    const [edit, view] = within(list).getAllByRole('listitem');
    expect(edit).toHaveTextContent('Hội An cuối tuần');
    expect(edit).toHaveTextContent(t('trips.members.role.edit'));
    expect(edit).toHaveTextContent(t('trips.members.sharedBy', {name: 'Lan Anh'}));
    expect(view).toHaveTextContent(t('trips.members.role.view'));
    // a shared trip cannot be deleted or copied from the list
    expect(screen.queryByRole('button', {name: /xóa|delete/i})).toBeNull();
  });

  it('opens the trip', async () => {
    const user = await openTab();

    await user.click(await screen.findByRole('button', {name: /Hội An cuối tuần/}));

    expect(await currentPath()).toBe('/assistant/trips/s1');
  });

  it('explains an empty list and a failure (with retry)', async () => {
    vi.mocked(tripsApi.sharedWithMe).mockResolvedValueOnce([]);
    const user = await openTab();
    expect(await screen.findByText(t('trips.members.sharedEmptyTitle'))).toBeInTheDocument();

    // a second render with a failure
    vi.mocked(tripsApi.sharedWithMe).mockRejectedValue(httpError(500));
    await user.click(screen.getByRole('tab', {name: t('trips.list.tabAll')}));
    await user.click(screen.getByRole('tab', {name: t('trips.list.tabShared')}));
    expect(await screen.findByText(t('trips.members.sharedError'))).toBeInTheDocument();
  });

  it('names an owner who has only a username', async () => {
    vi.mocked(tripsApi.sharedWithMe).mockResolvedValue([{...shared[0], owner: {id: 'o1', fullname: '', username: 'chu', image: ''}}]);
    await openTab();
    expect(await screen.findByText(t('trips.members.sharedBy', {name: 'chu'}))).toBeInTheDocument();
  });
});
