// TRIP-002: the invitations page of its own (opened by the notification).
import {screen} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {tripsApi} from '@/features/trips/api/tripsApi';
import InvitationsPage from '@/features/trips/pages/InvitationsPage';
import {currentPath, renderWithProviders, t} from '../../../utils/render';
import userEvent from '@testing-library/user-event';

vi.mock('@/features/trips/api/tripsApi');

const waiting = {
  id: 'w1',
  role: 'edit' as const,
  status: 'pending' as const,
  inviter: {id: 'o1', fullname: 'Chủ Nhà', username: 'chunha', image: ''},
  expiresAt: '2026-12-20T00:00:00.000Z',
  createdAt: '2026-12-13T00:00:00.000Z',
  trip: {id: 't9', nameTrip: 'Đà Nẵng 3N', location: 'Đà Nẵng', startDate: '2026-03-02', endDate: '2026-03-04', imageUrl: ''},
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(tripsApi.myInvitations).mockResolvedValue([waiting]);
  vi.mocked(tripsApi.myInvitationCount).mockResolvedValue(1);
});

describe('InvitationsPage', () => {
  it('shows the title, the number waiting and the invitations to answer', async () => {
    renderWithProviders(<InvitationsPage />, {route: '/invitations'});

    expect(await screen.findByRole('heading', {name: new RegExp(t('trips.invitations.title'))})).toHaveTextContent('1');
    expect(await screen.findByText('Đà Nẵng 3N')).toBeInTheDocument();
    expect(screen.getByRole('button', {name: t('trips.invitations.accept')})).toBeInTheDocument();
  });

  it('has no number without invitations and goes back to the trips', async () => {
    vi.mocked(tripsApi.myInvitations).mockResolvedValue([]);
    vi.mocked(tripsApi.myInvitationCount).mockResolvedValue(0);
    renderWithProviders(<InvitationsPage />, {route: '/invitations'});

    expect(await screen.findByText(t('trips.invitations.emptyTitle'))).toBeInTheDocument();
    expect(screen.getByRole('heading', {name: t('trips.invitations.title')})).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', {name: t('common.back')}));
    expect(await currentPath()).toBe('/assistant/trips');
  });
});
