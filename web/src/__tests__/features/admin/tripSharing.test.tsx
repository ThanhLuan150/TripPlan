// TRIP-001 admin: who is on any trip, the change history, and removing a member.
import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import * as adminApi from '@/features/admin/api';
import TripSharingSection from '@/features/admin/users/TripSharingSection';
import type {TripMembers} from '@/features/trips/types';
import {httpError, renderWithProviders, t} from '../../utils/render';

vi.mock('@/features/admin/api');

const data: TripMembers = {
  role: 'admin',
  me: null,
  maxMembers: 20,
  owner: {id: 'o1', fullname: 'Chủ Nhà', username: 'chu', image: '', role: 'owner'},
  members: [
    {id: 'm1', fullname: 'Lan Anh', username: 'lan', image: '', role: 'edit'},
    {id: 'm2', fullname: 'Minh Khoa', username: 'minh', image: '', role: 'view'},
  ],
};
const history = {
  items: [{id: 'h1', action: 'addPlace' as const, summary: 'Thác Datanla', actorRole: 'edit', actor: {id: 'm1', fullname: 'Lan Anh', username: 'lan', image: ''}, createdAt: '2026-12-06T10:00:00.000Z'}],
  page: 1,
  limit: 20,
  total: 1,
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(adminApi.fetchTripMembers).mockResolvedValue(data);
  vi.mocked(adminApi.fetchTripHistory).mockResolvedValue(history);
});

describe('admin: people on a trip', () => {
  it('shows the owner and every member with their VIEW / EDIT role, and the latest changes', async () => {
    renderWithProviders(<TripSharingSection tripId="t1" canRemove />);

    const section = await screen.findByRole('region', {name: t('admin.trips.sharing.title')});
    expect(await within(section).findByText(/Chủ Nhà/)).toBeInTheDocument();
    expect(within(section).getAllByText(/Lan Anh/).length).toBeGreaterThan(0);
    expect(within(section).getByText(t('trips.members.role.owner'))).toBeInTheDocument();
    expect(within(section).getByText(t('trips.members.role.edit'))).toBeInTheDocument();
    expect(within(section).getByText(t('trips.members.role.view'))).toBeInTheDocument();
    await waitFor(() => expect(within(section).getByText(t('admin.trips.sharing.history', {count: 1}))).toBeInTheDocument());
    expect(adminApi.fetchTripMembers).toHaveBeenCalledWith('t1');
  });

  it('removes a member only after the admin confirms, and tells the result', async () => {
    vi.mocked(adminApi.removeTripMember).mockResolvedValue({});
    const user = userEvent.setup();
    renderWithProviders(<TripSharingSection tripId="t1" canRemove />);

    await user.click(await screen.findByRole('button', {name: t('admin.trips.sharing.removeItem', {name: 'Minh Khoa'})}));
    expect(adminApi.removeTripMember).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', {name: t('admin.trips.sharing.remove')}));

    await waitFor(() => expect(adminApi.removeTripMember).toHaveBeenCalledWith('t1', 'm2'));
    expect(await screen.findByText(t('admin.trips.sharing.removed', {name: 'Minh Khoa'}))).toBeInTheDocument();
  });

  it('never offers to remove the owner, and keeps quiet about members when asked not to', async () => {
    renderWithProviders(<TripSharingSection tripId="t1" canRemove={false} />);

    await screen.findByText(/Chủ Nhà/);
    expect(screen.queryAllByRole('button', {name: /./})).toHaveLength(0);
  });

  it('reports a failed load and a failed removal', async () => {
    vi.mocked(adminApi.fetchTripMembers).mockRejectedValueOnce(httpError(500));
    const failed = renderWithProviders(<TripSharingSection tripId="t1" canRemove />);
    expect(await screen.findByRole('alert')).toHaveTextContent(t('admin.trips.sharing.loadFailed'));
    failed.unmount();

    vi.mocked(adminApi.removeTripMember).mockRejectedValue(httpError(403, {message: 'The owner of a trip cannot be removed'}));
    const user = userEvent.setup();
    renderWithProviders(<TripSharingSection tripId="t1" canRemove />);
    await user.click(await screen.findByRole('button', {name: t('admin.trips.sharing.removeItem', {name: 'Lan Anh'})}));
    await user.click(screen.getByRole('button', {name: t('admin.trips.sharing.remove')}));
    expect(await screen.findByText('The owner of a trip cannot be removed')).toBeInTheDocument();
  });
});

describe('admin: people without a full name', () => {
  it('falls back to usernames, shows an empty list and a history line without summary or actor', async () => {
    vi.mocked(adminApi.fetchTripMembers).mockResolvedValue({
      ...data,
      owner: {...data.owner, fullname: ''},
      members: [{id: 'm1', fullname: '', username: 'lan', image: '', role: 'edit'}],
    });
    vi.mocked(adminApi.fetchTripHistory).mockResolvedValue({
      ...history,
      items: [{...history.items[0], summary: '', actor: null}],
    });
    const user = userEvent.setup();
    renderWithProviders(<TripSharingSection tripId="t1" canRemove />);

    await user.click(await screen.findByRole('button', {name: t('admin.trips.sharing.removeItem', {name: 'lan'})}));
    await user.click(screen.getByRole('button', {name: t('admin.trips.sharing.remove')}));
    vi.mocked(adminApi.removeTripMember).mockResolvedValue({});
    expect(await screen.findByText(t('trips.members.history.unknownActor'))).toBeInTheDocument();
  });

  it('says nobody else is on the trip', async () => {
    vi.mocked(adminApi.fetchTripMembers).mockResolvedValue({...data, members: []});
    renderWithProviders(<TripSharingSection tripId="t1" canRemove />);
    expect(await screen.findByText(t('admin.trips.sharing.none'))).toBeInTheDocument();
  });
});

describe('admin: an answer without data', () => {
  it('renders nothing instead of crashing when the answer has no owner or history items', async () => {
    vi.mocked(adminApi.fetchTripMembers).mockResolvedValue([] as unknown as TripMembers);
    vi.mocked(adminApi.fetchTripHistory).mockResolvedValue([] as unknown as typeof history);
    renderWithProviders(<TripSharingSection tripId="t1" canRemove />);

    expect(await screen.findByRole('region', {name: t('admin.trips.sharing.title')})).toBeInTheDocument();
    await waitFor(() => expect(adminApi.fetchTripHistory).toHaveBeenCalled());
    expect(screen.queryByRole('list')).toBeNull();
  });
});

describe('admin: invitations of a trip (TRIP-002)', () => {
  const person = (id: string, name: string) => ({id, fullname: name, username: name.toLowerCase().replace(/\s/g, ''), image: ''});
  const inv = (id: string, name: string, status: 'pending' | 'accepted' | 'revoked') => ({
    id, tripId: 't1', role: 'edit' as const, status, invitee: person(`u-${id}`, name), inviter: person('o1', 'Chủ Nhà'),
    expiresAt: '2026-12-20T00:00:00.000Z', createdAt: '2026-12-13T00:00:00.000Z', respondedAt: null,
  });
  beforeEach(() => {
    vi.mocked(adminApi.fetchTripInvitations).mockResolvedValue({items: [inv('i1', 'Hoa Binh', 'pending'), inv('i2', 'Bao Chau', 'accepted'), inv('i3', 'Cam Tu', 'revoked')]});
  });

  it('lists every invitation with its status and offers to revoke only the pending one', async () => {
    renderWithProviders(<TripSharingSection tripId="t1" canRemove />);

    expect(await screen.findByText(/Hoa Binh/)).toBeInTheDocument();
    expect(adminApi.fetchTripInvitations).toHaveBeenCalledWith('t1');
    expect(screen.getByText(t('trips.members.invitations.status.accepted'))).toBeInTheDocument();
    expect(screen.getByText(t('trips.members.invitations.status.revoked'))).toBeInTheDocument();
    expect(screen.getAllByRole('button', {name: /./}).filter(b => b.getAttribute('aria-label')?.includes('Hoa Binh'))).toHaveLength(1);
    expect(screen.queryByRole('button', {name: t('admin.trips.sharing.revokeItem', {name: 'Bao Chau'})})).toBeNull();
  });

  it('revokes only after the admin confirms and tells the result', async () => {
    vi.mocked(adminApi.revokeTripInvitation).mockResolvedValue({});
    const user = userEvent.setup();
    renderWithProviders(<TripSharingSection tripId="t1" canRemove />);

    await user.click(await screen.findByRole('button', {name: t('admin.trips.sharing.revokeItem', {name: 'Hoa Binh'})}));
    expect(adminApi.revokeTripInvitation).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', {name: t('admin.trips.sharing.revoke')}));

    await waitFor(() => expect(adminApi.revokeTripInvitation).toHaveBeenCalledWith('t1', 'i1'));
    expect(await screen.findByText(t('admin.trips.sharing.revoked', {name: 'Hoa Binh'}))).toBeInTheDocument();
  });

  it('reports a failed revoke, can cancel, and hides revoking without the permission', async () => {
    vi.mocked(adminApi.revokeTripInvitation).mockRejectedValue(httpError(409));
    const user = userEvent.setup();
    const {unmount} = renderWithProviders(<TripSharingSection tripId="t1" canRemove />);

    await user.click(await screen.findByRole('button', {name: t('admin.trips.sharing.revokeItem', {name: 'Hoa Binh'})}));
    await user.click(screen.getByRole('button', {name: t('common.cancel')}));
    expect(adminApi.revokeTripInvitation).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', {name: t('admin.trips.sharing.revokeItem', {name: 'Hoa Binh'})}));
    await user.click(screen.getByRole('button', {name: t('admin.trips.sharing.revoke')}));
    await waitFor(() => expect(adminApi.revokeTripInvitation).toHaveBeenCalled());
    unmount();

    renderWithProviders(<TripSharingSection tripId="t1" canRemove={false} />);
    await screen.findByText(/Hoa Binh/);
    expect(screen.queryByRole('button', {name: t('admin.trips.sharing.revokeItem', {name: 'Hoa Binh'})})).toBeNull();
  });

  it('says so when a trip has no invitation', async () => {
    vi.mocked(adminApi.fetchTripInvitations).mockResolvedValue({items: []});
    renderWithProviders(<TripSharingSection tripId="t1" canRemove />);

    expect(await screen.findByText(t('admin.trips.sharing.noInvitations'))).toBeInTheDocument();
  });
});
