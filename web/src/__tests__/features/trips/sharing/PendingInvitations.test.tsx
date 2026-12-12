// TRIP-002: the invitations tab: pending invitations of the signed-in user, accept / decline, badge.
import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {tripsApi} from '@/features/trips/api/tripsApi';
import TripListPage from '@/features/trips/pages/TripListPage';
import type {MyInvitation} from '@/features/trips/types';
import {httpError, networkError, renderWithProviders, t} from '../../../utils/render';

vi.mock('@/features/trips/api/tripsApi');

const invitation = (id: string, extra: Partial<MyInvitation> = {}): MyInvitation => ({
  id,
  role: 'edit',
  status: 'pending',
  inviter: {id: 'o1', fullname: 'Lan Anh', username: 'lan', image: ''},
  expiresAt: '2026-12-20T00:00:00.000Z',
  createdAt: '2026-12-13T00:00:00.000Z',
  trip: {id: 't1', nameTrip: 'Hội An cuối tuần', location: 'Quảng Nam', startDate: '2026-04-01T00:00:00', endDate: '2026-04-03T00:00:00', imageUrl: ''},
  ...extra,
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(tripsApi.list).mockResolvedValue([]);
  vi.mocked(tripsApi.favorites).mockResolvedValue([]);
  vi.mocked(tripsApi.sharedWithMe).mockResolvedValue([]);
  vi.mocked(tripsApi.myInvitationCount).mockResolvedValue(2);
  vi.mocked(tripsApi.myInvitations).mockResolvedValue([invitation('i1'), invitation('i2', {role: 'view', inviter: null, trip: {...invitation('x').trip, id: 't2', nameTrip: 'Sapa mùa lúa'}})]);
});

const open = async (search: string | undefined = '?tab=invitations') => {
  const user = userEvent.setup();
  renderWithProviders(<TripListPage />, {route: '/assistant/trips', search});
  return user;
};
const card = async (name: string) => (await screen.findByText(name)).closest('li') as HTMLElement;

describe('invitations tab', () => {
  it('opens straight from a notification (?tab=invitations) and lists each invitation with its role, the inviter and the trip', async () => {
    await open();

    const list = await screen.findByRole('list', {name: t('trips.invitations.title')});
    const [first, second] = within(list).getAllByRole('listitem');
    expect(first).toHaveTextContent('Hội An cuối tuần');
    expect(first).toHaveTextContent('Quảng Nam');
    expect(first).toHaveTextContent(t('trips.invitations.from', {name: 'Lan Anh'}));
    expect(first).toHaveTextContent(t('trips.members.role.edit'));
    expect(second).toHaveTextContent(t('trips.invitations.from', {name: t('profile.activity.someone')}));
    expect(second).toHaveTextContent(t('trips.members.role.view'));
  });

  it('shows how many invitations wait on the tab itself', async () => {
    await open('');

    const tab = await screen.findByRole('tab', {name: new RegExp(t('trips.list.tabInvitations'))});
    await waitFor(() => expect(tab).toHaveTextContent('2'));
    expect(tab).toHaveAttribute('aria-selected', 'false');
  });

  it('has no badge without invitations and says so', async () => {
    vi.mocked(tripsApi.myInvitationCount).mockResolvedValue(0);
    vi.mocked(tripsApi.myInvitations).mockResolvedValue([]);
    const user = await open('');

    await user.click(await screen.findByRole('tab', {name: t('trips.list.tabInvitations')}));
    expect(await screen.findByText(t('trips.invitations.emptyTitle'))).toBeInTheDocument();
  });

  it('accepts: calls the server, tells the person and reloads the list and the shared trips', async () => {
    vi.mocked(tripsApi.acceptInvitation).mockResolvedValue({tripId: 't1', role: 'edit'});
    const user = await open();

    const first = await card('Hội An cuối tuần');
    await user.click(within(first).getByRole('button', {name: t('trips.invitations.accept')}));

    await waitFor(() => expect(tripsApi.acceptInvitation).toHaveBeenCalledWith('i1'));
    expect(await screen.findByText(t('trips.invitations.accepted', {trip: 'Hội An cuối tuần'}))).toBeInTheDocument();
    await waitFor(() => expect(vi.mocked(tripsApi.myInvitations).mock.calls.length).toBeGreaterThan(1));
  });

  it('declines without joining', async () => {
    vi.mocked(tripsApi.declineInvitation).mockResolvedValue({});
    const user = await open();

    const second = await card('Sapa mùa lúa');
    await user.click(within(second).getByRole('button', {name: t('trips.invitations.decline')}));

    await waitFor(() => expect(tripsApi.declineInvitation).toHaveBeenCalledWith('i2'));
    expect(tripsApi.acceptInvitation).not.toHaveBeenCalled();
    expect(await screen.findByText(t('trips.invitations.declined'))).toBeInTheDocument();
  });

  it.each([
    ['INVITATION_EXPIRED', 410, 'trips.invitations.errors.expired'],
    ['INVITATION_NOT_PENDING', 409, 'trips.invitations.errors.notPending'],
    ['INVITATION_NOT_FOUND', 404, 'trips.invitations.errors.notPending'],
    ['TRIP_NOT_FOUND', 404, 'trips.invitations.errors.tripGone'],
    ['MEMBER_LIMIT', 409, 'trips.invitations.errors.limit'],
    ['ALREADY_MEMBER', 409, 'trips.invitations.errors.notPending'],
    ['SOMETHING_ELSE', 500, 'trips.invitations.errors.generic'],
  ])('explains the server answer %s and reloads the list', async (code, status, key) => {
    vi.mocked(tripsApi.acceptInvitation).mockRejectedValue(httpError(status, {code}));
    const user = await open();

    await user.click(within(await card('Hội An cuối tuần')).getByRole('button', {name: t('trips.invitations.accept')}));

    expect(await screen.findByText(t(key))).toBeInTheDocument();
    await waitFor(() => expect(vi.mocked(tripsApi.myInvitations).mock.calls.length).toBeGreaterThan(1));
  });

  it('reports a connection failure when answering', async () => {
    vi.mocked(tripsApi.declineInvitation).mockRejectedValue(networkError());
    const user = await open();

    await user.click(within(await card('Hội An cuối tuần')).getByRole('button', {name: t('trips.invitations.decline')}));

    expect(await screen.findByText(t('common.failed'))).toBeInTheDocument();
  });

  it('reports a failed load with a retry', async () => {
    vi.mocked(tripsApi.myInvitations).mockRejectedValueOnce(httpError(500));
    const user = await open();

    expect(await screen.findByText(t('trips.invitations.error'))).toBeInTheDocument();
    await user.click(screen.getByRole('button', {name: t('common.retry')}));
    expect(await screen.findByText('Hội An cuối tuần')).toBeInTheDocument();
  });
});
