import {screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import TripDescription from '@/features/trips/components/TripDescription';
import {tripsApi} from '@/features/trips/api/tripsApi';
import {httpError, renderWithProviders, t} from '../../utils/render';

vi.mock('@/features/trips/api/tripsApi', () => ({tripsApi: {setDescription: vi.fn()}}));

beforeEach(() => vi.resetAllMocks());

describe('TripDescription', () => {
  it('shows the description to a member, without a way to change it', () => {
    renderWithProviders(<TripDescription tripId="t1" description="Slow days" canEdit={false} />);

    expect(screen.getByText('Slow days')).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: t('trips.description.edit')})).toBeNull();
  });

  it('shows nothing to a member when there is no description', () => {
    const {container} = renderWithProviders(<TripDescription tripId="t1" canEdit={false} />);

    expect(container.querySelector('section')).toBeNull();
  });

  it('invites the owner to write one', () => {
    renderWithProviders(<TripDescription tripId="t1" canEdit />);

    expect(screen.getByText(t('trips.description.empty'))).toBeInTheDocument();
  });

  it('lets the owner edit, shows the counter and saves the text', async () => {
    vi.mocked(tripsApi.setDescription).mockResolvedValue({description: 'New text'});
    renderWithProviders(<TripDescription tripId="t1" description="Old" canEdit />);

    await userEvent.click(screen.getByRole('button', {name: t('trips.description.edit')}));
    const box = screen.getByRole('textbox');
    await userEvent.clear(box);
    await userEvent.type(box, 'New text');
    expect(screen.getByText('8/500')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', {name: t('trips.description.save')}));

    await waitFor(() => expect(tripsApi.setDescription).toHaveBeenCalledWith('t1', 'New text'));
    await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
  });

  it('cancel keeps the old text, an error keeps the form open', async () => {
    vi.mocked(tripsApi.setDescription).mockRejectedValue(httpError(400, {message: 'too long'}));
    renderWithProviders(<TripDescription tripId="t1" description="Old" canEdit />);

    await userEvent.click(screen.getByRole('button', {name: t('trips.description.edit')}));
    await userEvent.click(screen.getByRole('button', {name: t('common.cancel')}));
    expect(screen.getByText('Old')).toBeInTheDocument();
    expect(tripsApi.setDescription).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', {name: t('trips.description.edit')}));
    await userEvent.click(screen.getByRole('button', {name: t('trips.description.save')}));

    expect(await screen.findByText(t('common.failed'))).toBeInTheDocument();
    expect(screen.getByRole('textbox')).toBeInTheDocument();
  });
});
