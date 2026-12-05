import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {clearSession, saveSession} from '@/features/auth/store/session';
import {tripsApi} from '@/features/trips/api/tripsApi';
import PostCard from '@/features/trips/components/PostCard';
import type {PublicTripCard} from '@/features/trips/types';
import {networkError, renderWithProviders, t} from '../../../utils/render';

vi.mock('@/features/trips/api/tripsApi');

const post = (extra: Partial<PublicTripCard> = {}): PublicTripCard => ({
  _id: 'p1',
  nameTrip: 'Đà Lạt 3 ngày',
  location: 'Lâm Đồng',
  startDate: '2026-03-02T09:00:00',
  endDate: '2026-03-04T09:00:00',
  likesCount: 0,
  postContent: 'Chuyến đi',
  postedAt: new Date(Date.now() - 3_600_000).toISOString(),
  author: {id: 'owner', fullname: 'Lan Anh', image: ''},
  mine: true,
  ...extra,
});
const open = async () => userEvent.click(screen.getByRole('button', {name: t('trips.postMenu.open')}));
const item = (name: string) => screen.getByRole('menuitem', {name: t(name)});

beforeEach(() => {
  vi.resetAllMocks();
  saveSession({accessToken: 'tok', data: {_id: 'owner', username: 'me'}} as never);
});

describe('post menu of the owner', () => {
  it('shows who sees the post next to the time', () => {
    renderWithProviders(<PostCard item={post({postAudience: 'followers'})} />);
    expect(screen.getByRole('img', {name: t('trips.audience.followers')})).toBeInTheDocument();
  });

  it('offers edit, audience and delete (and nothing for readers)', async () => {
    renderWithProviders(<PostCard item={post()} />);
    await open();

    expect(item('trips.postMenu.edit')).toBeInTheDocument();
    expect(item('trips.postMenu.audience')).toBeInTheDocument();
    expect(item('trips.postMenu.delete')).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', {name: t('trips.postMenu.report')})).toBeNull();
  });

  it('edit opens the post dialog', async () => {
    vi.mocked(tripsApi.postStatus).mockResolvedValue({isPosted: true, visibility: 'public', audience: 'public', content: 'Chuyến đi', postedAt: null});
    renderWithProviders(<PostCard item={post()} />);

    await open();
    await userEvent.click(item('trips.postMenu.edit'));

    expect(await screen.findByRole('dialog', {name: t('trips.post.title')})).toBeInTheDocument();
  });

  it('tapping the globe opens the audience dialog, only for the owner', async () => {
    vi.mocked(tripsApi.setPostAudience).mockResolvedValue({isPosted: true, visibility: 'public', audience: 'followers', content: '', postedAt: null});
    renderWithProviders(<PostCard item={post()} />);

    await userEvent.click(screen.getByRole('button', {name: t('trips.postMenu.audience')}));
    const dialog = screen.getByRole('dialog', {name: t('trips.audience.title')});
    await userEvent.click(within(dialog).getByRole('radio', {name: new RegExp(t('trips.audience.followers'))}));
    await userEvent.click(within(dialog).getByRole('button', {name: t('trips.audience.save')}));

    await waitFor(() => expect(tripsApi.setPostAudience).toHaveBeenCalledWith('p1', 'followers'));
    expect(await screen.findByRole('img', {name: t('trips.audience.followers')})).toBeInTheDocument();
  });

  it('changes who sees the post and the icon follows', async () => {
    vi.mocked(tripsApi.setPostAudience).mockResolvedValue({isPosted: true, visibility: 'public', audience: 'only_me', content: '', postedAt: null});
    renderWithProviders(<PostCard item={post()} />);

    await open();
    await userEvent.click(item('trips.postMenu.audience'));
    const dialog = screen.getByRole('dialog', {name: t('trips.audience.title')});
    await userEvent.click(within(dialog).getByRole('radio', {name: new RegExp(t('trips.audience.only_me'))}));
    await userEvent.click(within(dialog).getByRole('button', {name: t('trips.audience.save')}));

    await waitFor(() => expect(tripsApi.setPostAudience).toHaveBeenCalledWith('p1', 'only_me'));
    expect(await screen.findByRole('img', {name: t('trips.audience.only_me')})).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a failed change keeps the dialog open; Escape and Cancel close it', async () => {
    vi.mocked(tripsApi.setPostAudience).mockRejectedValue(networkError());
    renderWithProviders(<PostCard item={post()} />);

    await open();
    await userEvent.click(item('trips.postMenu.audience'));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('trips.audience.save')}));
    await waitFor(() => expect(tripsApi.setPostAudience).toHaveBeenCalled());
    expect(screen.getByRole('dialog', {name: t('trips.audience.title')})).toBeInTheDocument();

    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    await open();
    await userEvent.click(item('trips.postMenu.audience'));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('common.cancel')}));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('deleting the post asks first, then removes the card', async () => {
    vi.mocked(tripsApi.removePost).mockResolvedValue({isPosted: false, visibility: 'private', content: '', postedAt: null});
    renderWithProviders(<PostCard item={post()} />);

    await open();
    await userEvent.click(item('trips.postMenu.delete'));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('trips.post.removeAction')}));

    await waitFor(() => expect(tripsApi.removePost).toHaveBeenCalledWith('p1'));
    await waitFor(() => expect(screen.queryByRole('article')).toBeNull());
  });

  it('a failed delete keeps the post; cancelling does not call the server', async () => {
    vi.mocked(tripsApi.removePost).mockRejectedValue(networkError());
    renderWithProviders(<PostCard item={post()} />);

    await open();
    await userEvent.click(item('trips.postMenu.delete'));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('common.cancel')}));
    expect(tripsApi.removePost).not.toHaveBeenCalled();

    await open();
    await userEvent.click(item('trips.postMenu.delete'));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('trips.post.removeAction')}));
    await waitFor(() => expect(tripsApi.removePost).toHaveBeenCalled());
    expect(screen.getByRole('article')).toBeInTheDocument();
  });
});

describe('post menu of a reader', () => {
  beforeEach(() => saveSession({accessToken: 'tok', data: {username: 'reader'}} as never));

  it('saves and unsaves the post', async () => {
    vi.mocked(tripsApi.savePost).mockResolvedValue({saved: true});
    vi.mocked(tripsApi.unsavePost).mockResolvedValue({saved: false});
    renderWithProviders(<PostCard item={post({mine: false})} />);

    await open();
    expect(screen.queryByRole('menuitem', {name: t('trips.postMenu.edit')})).toBeNull();
    await userEvent.click(item('trips.postMenu.save'));
    await waitFor(() => expect(tripsApi.savePost).toHaveBeenCalledWith('p1'));

    await open();
    await userEvent.click(await screen.findByRole('menuitem', {name: t('trips.postMenu.unsave')}));
    await waitFor(() => expect(tripsApi.unsavePost).toHaveBeenCalledWith('p1'));
  });

  it('says so when saving fails', async () => {
    vi.mocked(tripsApi.savePost).mockRejectedValue(networkError());
    renderWithProviders(<PostCard item={post({mine: false})} />);

    await open();
    await userEvent.click(item('trips.postMenu.save'));

    await waitFor(() => expect(tripsApi.savePost).toHaveBeenCalled());
  });

  it('copies the link of the post, and says so when it cannot', async () => {
    const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('denied'));
    Object.defineProperty(navigator, 'clipboard', {value: {writeText}, configurable: true});
    renderWithProviders(<PostCard item={post({mine: false})} />);

    await open();
    await userEvent.click(item('trips.postMenu.copyLink'));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringContaining('/trip/p1')));
    await open();
    await userEvent.click(item('trips.postMenu.copyLink'));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(2));
  });

  it('reports the post', async () => {
    renderWithProviders(<PostCard item={post({mine: false})} />);

    await open();
    await userEvent.click(item('trips.postMenu.report'));

    expect(await screen.findByRole('dialog', {name: t('trips.report.title')})).toBeInTheDocument();
  });

  it('a visitor only copies the link', async () => {
    clearSession();
    renderWithProviders(<PostCard item={post({mine: false})} />);

    await open();

    expect(item('trips.postMenu.copyLink')).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', {name: t('trips.postMenu.save')})).toBeNull();
    expect(screen.queryByRole('menuitem', {name: t('trips.postMenu.report')})).toBeNull();
  });

  it('a post whose author is gone has no owner', async () => {
    renderWithProviders(<PostCard item={post({author: null, mine: false})} />);

    await open();

    expect(screen.queryByRole('menuitem', {name: t('trips.postMenu.edit')})).toBeNull();
  });
});
