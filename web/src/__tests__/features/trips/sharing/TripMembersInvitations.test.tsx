// TRIP-002: the owner's view of the invitations of a trip (status, revoke) and of who created the trip.
import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {tripsApi} from '@/features/trips/api/tripsApi';
import TripMembersDialog from '@/features/trips/components/TripMembersDialog';
import type {InvitationStatus, TripInvitation, TripRole} from '@/features/trips/types';
import {httpError, renderWithProviders, t} from '../../../utils/render';

vi.mock('@/features/trips/api/tripsApi');

const person = (id: string, name: string) => ({id, fullname: name, username: name.toLowerCase().replace(/\s/g, ''), image: ''});
const inv = (id: string, name: string, status: InvitationStatus, role: 'view' | 'edit' = 'view'): TripInvitation => ({
  id,
  tripId: 't1',
  role,
  status,
  invitee: person(`u-${id}`, name),
  inviter: person('o1', 'Chủ Nhà'),
  expiresAt: '2026-12-20T00:00:00.000Z',
  createdAt: '2026-12-13T00:00:00.000Z',
  respondedAt: null,
});
const show = (role: TripRole = 'owner') => {
  vi.mocked(tripsApi.members).mockResolvedValue({
    role,
    me: role === 'owner' ? null : 'm1',
    owner: {...person('o1', 'Chủ Nhà'), role: 'owner'},
    maxMembers: 20,
    members: [{...person('m1', 'Lan Anh'), role: 'edit', addedAt: '2026-12-02T00:00:00.000Z'}],
  });
  return renderWithProviders(<TripMembersDialog tripId="t1" role={role} onClose={vi.fn()} />);
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(tripsApi.history).mockResolvedValue({items: [], page: 1, limit: 20, total: 0});
  vi.mocked(tripsApi.invitations).mockResolvedValue([
    inv('i1', 'Minh Khoa', 'pending', 'edit'),
    inv('i2', 'Hoa Binh', 'accepted'),
    inv('i3', 'Tuan Anh', 'declined'),
    inv('i4', 'Bao Chau', 'revoked'),
    inv('i5', 'Cam Tu', 'expired'),
  ]);
});

describe('members and invitations (owner)', () => {
  it('shows the trip creator and when a member joined', async () => {
    show();

    const list = await screen.findByRole('list', {name: t('trips.members.list')});
    expect(within(list).getAllByRole('listitem')[0]).toHaveTextContent(t('trips.members.creator'));
    expect(within(list).getByText(/Lan Anh/).closest('li')).toHaveTextContent(t('trips.members.joined', {date: new Date('2026-12-02T00:00:00.000Z').toLocaleDateString('vi')}).slice(0, 6));
  });

  it('shows every invitation with its status, and a revoke button only for the pending one', async () => {
    show();

    const section = await screen.findByRole('region', {name: t('trips.members.invitations.title')});
    for (const [name, status] of [['Minh Khoa', 'pending'], ['Hoa Binh', 'accepted'], ['Tuan Anh', 'declined'], ['Bao Chau', 'revoked'], ['Cam Tu', 'expired']]) {
      const row = (await within(section).findByText(name)).closest('li') as HTMLElement;
      expect(row.querySelector(`[data-status="${status}"]`)).toHaveTextContent(t(`trips.members.invitations.status.${status}`));
    }
    expect(within(section).getAllByRole('button')).toHaveLength(1);
    expect(within(section).getByRole('button', {name: t('trips.members.invitations.revokeLabel', {name: 'Minh Khoa'})})).toBeInTheDocument();
    expect(within(section).getByText(/@minhkhoa/)).toHaveTextContent(t('trips.members.invitations.expires', {date: ''}).split('{{')[0].trim());
  });

  it('revokes only after confirming (no window.confirm), then reloads', async () => {
    vi.mocked(tripsApi.revokeInvitation).mockResolvedValue({});
    const user = userEvent.setup();
    show();

    await user.click(await screen.findByRole('button', {name: t('trips.members.invitations.revokeLabel', {name: 'Minh Khoa'})}));
    expect(tripsApi.revokeInvitation).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', {name: t('trips.members.invitations.revoke')}));

    await waitFor(() => expect(tripsApi.revokeInvitation).toHaveBeenCalledWith('t1', 'i1'));
    expect(await screen.findByText(t('trips.members.invitations.revoked'))).toBeInTheDocument();
    await waitFor(() => expect(vi.mocked(tripsApi.invitations).mock.calls.length).toBeGreaterThan(1));
  });

  it('cancelling the confirmation revokes nothing', async () => {
    const user = userEvent.setup();
    show();

    await user.click(await screen.findByRole('button', {name: t('trips.members.invitations.revokeLabel', {name: 'Minh Khoa'})}));
    await user.click(screen.getByRole('button', {name: t('common.cancel')}));

    expect(tripsApi.revokeInvitation).not.toHaveBeenCalled();
  });

  it('reports a failed revoke and reloads (it may have been answered meanwhile)', async () => {
    vi.mocked(tripsApi.revokeInvitation).mockRejectedValue(httpError(409, {code: 'INVITATION_NOT_PENDING'}));
    const user = userEvent.setup();
    show();

    await user.click(await screen.findByRole('button', {name: t('trips.members.invitations.revokeLabel', {name: 'Minh Khoa'})}));
    await user.click(screen.getByRole('button', {name: t('trips.members.invitations.revoke')}));

    expect(await screen.findByText(t('trips.members.errors.revoke'))).toBeInTheDocument();
    await waitFor(() => expect(vi.mocked(tripsApi.invitations).mock.calls.length).toBeGreaterThan(1));
  });

  it('says so when nothing was sent, and can retry a failed load', async () => {
    vi.mocked(tripsApi.invitations).mockRejectedValueOnce(httpError(500));
    const user = userEvent.setup();
    show();

    expect(await screen.findByText(t('trips.members.invitations.loadFailed'))).toBeInTheDocument();
    vi.mocked(tripsApi.invitations).mockResolvedValue([]);
    const section = screen.getByRole('region', {name: t('trips.members.invitations.title')});
    await user.click(within(section).getByRole('button', {name: t('common.retry')}));
    expect(await screen.findByText(t('trips.members.invitations.empty'))).toBeInTheDocument();
  });

  it('a member never loads or sees the invitations', async () => {
    show('edit');

    await screen.findByText('Lan Anh');
    expect(tripsApi.invitations).not.toHaveBeenCalled();
    expect(screen.queryByRole('region', {name: t('trips.members.invitations.title')})).toBeNull();
  });
});
