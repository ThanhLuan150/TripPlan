import {fireEvent, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {tripsApi} from '@/features/trips/api/tripsApi';
import TripMembersDialog from '@/features/trips/components/TripMembersDialog';
import type {TripMembers, TripRole} from '@/features/trips/types';
import {httpError, networkError, renderWithProviders, t} from '../../../utils/render';

vi.mock('@/features/trips/api/tripsApi');

// People without a full name, with a picture, and the rarer answers of the server.
const nameless = (role: TripRole, me: string | null): TripMembers => ({
  role,
  me,
  owner: {id: 'o1', fullname: '', username: 'chu', image: 'http://img/o.png', role: 'owner'},
  maxMembers: 20,
  members: [{id: 'm1', fullname: '', username: 'lan', image: '', role: 'edit'}],
});
const show = (role: TripRole, me: string | null = null, onClose = vi.fn()) => {
  vi.mocked(tripsApi.members).mockResolvedValue(nameless(role, me));
  renderWithProviders(<TripMembersDialog tripId="t1" role={role} onClose={onClose} />);
  return onClose;
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(tripsApi.history).mockResolvedValue({items: [], page: 1, limit: 20, total: 0});
  vi.mocked(tripsApi.invitations).mockResolvedValue([]);
});

describe('TripMembersDialog edge cases', () => {
  it('falls back to the username and shows a picture when there is one', async () => {
    show('owner');
    expect((await screen.findAllByText('chu')).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', {name: t('trips.members.changeRole', {name: 'lan'})})).toBeInTheDocument();
    expect(screen.getByRole('button', {name: t('trips.members.removeLabel', {name: 'lan'})})).toBeInTheDocument();
    expect(document.querySelector('img[src="http://img/o.png"]')).not.toBeNull();
  });

  it('Escape closes the dialog, but not while a confirmation is open', async () => {
    const onClose = show('owner');
    const user = userEvent.setup();
    await screen.findByText('lan');
    await user.click(screen.getByRole('button', {name: t('trips.members.removeLabel', {name: 'lan'})}));
    fireEvent.keyDown(document, {key: 'Escape'});
    expect(onClose).not.toHaveBeenCalled();
    // the first Escape only closes the confirmation
    await waitFor(() => expect(screen.queryByRole('button', {name: t('trips.members.remove')})).toBeNull());
    fireEvent.keyDown(document, {key: 'Escape'});
    expect(onClose).toHaveBeenCalled();
  });

  it('asks again when the history cannot be loaded and pages through a long one', async () => {
    const user = userEvent.setup();
    show('owner');
    await screen.findByText('lan');
    vi.mocked(tripsApi.history).mockRejectedValueOnce(httpError(500));
    await user.click(screen.getByRole('tab', {name: t('trips.members.tab.history')}));
    expect(await screen.findByText(t('trips.members.history.loadFailed'))).toBeInTheDocument();

    vi.mocked(tripsApi.history).mockResolvedValue({
      items: [{id: 'h1', action: 'addPlace', summary: '', actorRole: 'edit', actor: {id: 'm1', fullname: '', username: 'lan', image: ''}, createdAt: '2026-12-06T10:00:00.000Z'}],
      page: 1,
      limit: 20,
      total: 45,
    });
    await user.click(screen.getByRole('button', {name: t('common.retry')}));
    await screen.findByRole('list', {name: t('trips.members.history.title')});
    await user.click(screen.getByRole('button', {name: t('trips.members.history.next')}));
    await waitFor(() => expect(tripsApi.history).toHaveBeenCalledWith('t1', 2));
  });

  it('reports a network failure when inviting, changing a role or removing', async () => {
    const user = userEvent.setup();
    show('owner');
    await screen.findByText('lan');
    vi.mocked(tripsApi.inviteMember).mockRejectedValue(networkError());
    await user.type(screen.getByLabelText(t('trips.members.identifier')), 'x');
    await user.click(screen.getByRole('button', {name: t('trips.members.invite')}));
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    vi.mocked(tripsApi.removeMember).mockRejectedValue(httpError(403));
    await user.click(screen.getByRole('button', {name: t('trips.members.removeLabel', {name: 'lan'})}));
    await user.click(screen.getByRole('button', {name: t('trips.members.remove')}));
    await waitFor(() => expect(tripsApi.removeMember).toHaveBeenCalled());
  });

  it('a member whose id is unknown cannot send a leave request', async () => {
    const user = userEvent.setup();
    show('view', null);
    await screen.findByText('lan');
    await user.click(screen.getByRole('button', {name: t('trips.members.leave')}));
    const buttons = screen.getAllByRole('button', {name: t('trips.members.leave')});
    await user.click(buttons[buttons.length - 1]);
    expect(tripsApi.removeMember).not.toHaveBeenCalled();
  });
});
