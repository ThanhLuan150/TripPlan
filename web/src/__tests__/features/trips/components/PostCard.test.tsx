import {screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {saveSession} from '@/features/auth/store/session';
import {tripsApi} from '@/features/trips/api/tripsApi';
import PostCard from '@/features/trips/components/PostCard';
import type {PublicTripCard} from '@/features/trips/types';
import {renderWithProviders, t} from '../../../utils/render';

vi.mock('@/features/trips/api/tripsApi');

const post = (extra: Partial<PublicTripCard> = {}): PublicTripCard => ({
  _id: 'p1',
  nameTrip: 'Đà Lạt 3 ngày',
  location: 'Lâm Đồng',
  startDate: '2026-03-02T09:00:00',
  endDate: '2026-03-04T09:00:00',
  transportCostTotal: 100000,
  foodCostTotal: 200000,
  otherCostTotal: 50000,
  likesCount: 3,
  liked: false,
  saved: false,
  postContent: 'Chuyến đi tuyệt vời',
  postedAt: new Date(Date.now() - 3 * 3_600_000).toISOString(),
  author: {id: 'u9', fullname: 'Lan Anh', image: ''},
  ...extra,
});

beforeEach(() => {
  vi.resetAllMocks();
  saveSession({accessToken: 'tok', data: {_id: 'me', username: 'me'}} as never);
});

describe('PostCard', () => {
  it('shows who posted it, when, the introduction, the trip and the likes', () => {
    renderWithProviders(<PostCard item={post()} />);

    const author = screen.getByRole('link', {name: /Lan Anh/});
    expect(author).toHaveAttribute('href', '/user/u9');
    expect(screen.getByText('L')).toBeInTheDocument();
    expect(screen.getByText('Chuyến đi tuyệt vời')).toBeInTheDocument();
    expect(screen.getByRole('link', {name: 'Đà Lạt 3 ngày'})).toHaveAttribute('href', '/trip/p1');
    expect(screen.getByText(t('trips.explore.cost', {amount: '350.000'}))).toBeInTheDocument();
    expect(screen.getByTestId('likes-count')).toHaveTextContent('3');
        expect(document.querySelector('time')).toBeInTheDocument();
  });

  it.each([1, 2, 4, 5, 7])('lays out %i photo(s) in a grid (at most five are shown)', count => {
    const images = Array.from({length: count}, (_, i) => `https://api/files/${i}`);
    const {container} = renderWithProviders(<PostCard item={post({postImages: images})} />);

    expect(container.querySelectorAll('img[src^="https://api/files/"]')).toHaveLength(Math.min(count, 5));
  });

  it('names the trip card after the place when the trip has no name', () => {
    renderWithProviders(<PostCard item={post({nameTrip: undefined, postImages: ['https://api/files/a']})} />);

    expect(screen.getByRole('link', {name: 'Lâm Đồng'})).toHaveAttribute('href', '/trip/p1');
  });

  it('shows the author photo, or a neutral name when the account is gone', () => {
    const {container, unmount} = renderWithProviders(<PostCard item={post({author: {id: 'u9', fullname: 'Lan Anh', image: 'https://img/a.png'}})} />);
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://img/a.png');
    unmount();

    renderWithProviders(<PostCard item={post({author: null})} />);
    expect(screen.getByText(t('trips.postCard.anonymous'))).toBeInTheDocument();
    expect(screen.queryByRole('link', {name: /Lan Anh/})).not.toBeInTheDocument();
  });

  it('cuts a long introduction and shows all of it on "See more"', async () => {
    const long = 'x'.repeat(300);
    renderWithProviders(<PostCard item={post({postContent: long})} />);

    expect(screen.queryByText(long)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', {name: t('trips.postCard.seeMore')}));

    expect(screen.getByText(long)).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: t('trips.postCard.seeMore')})).not.toBeInTheDocument();
  });

  it('liking updates the number of likes of the card', async () => {
    vi.mocked(tripsApi.likePublic).mockResolvedValue({liked: true, likesCount: 4});
    renderWithProviders(<PostCard item={post()} />);

    await userEvent.click(screen.getByRole('button', {name: t('trips.like.like')}));

    await waitFor(() => expect(screen.getByTestId('likes-count')).toHaveTextContent('4'));
  });

  it('saves the post from the action bar', async () => {
    vi.mocked(tripsApi.savePost).mockResolvedValue({saved: true});
    renderWithProviders(<PostCard item={post()} />);

    await userEvent.click(screen.getByRole('button', {name: new RegExp(t('trips.postCard.save'))}));

    await waitFor(() => expect(tripsApi.savePost).toHaveBeenCalledWith('p1'));
    expect(await screen.findByText(t('trips.postCard.saved'))).toBeInTheDocument();
  });

  it('share copies the link of the post', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {value: {writeText}, configurable: true});
    renderWithProviders(<PostCard item={post()} />);

    await userEvent.click(screen.getByRole('button', {name: t('trips.postCard.share')}));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/trip/p1`));
  });

  it('shows the photos of the post (each opens it) with the trip below, instead of the plain cover', () => {
    const {container} = renderWithProviders(<PostCard item={post({postImages: ['https://api/files/a', 'https://api/files/b', 'https://api/files/c']})} />);

    const photos = Array.from(container.querySelectorAll('img[src^="https://api/files/"]'));
    expect(photos).toHaveLength(3);
    expect(photos.every(img => img.closest('a')?.getAttribute('href') === '/trip/p1')).toBe(true);
    expect(screen.getByRole('link', {name: 'Đà Lạt 3 ngày'})).toBeInTheDocument();
  });

  it('opens the comments from the button and from the count, and the count follows new comments', async () => {
    vi.mocked(tripsApi.listComments).mockResolvedValue({page: 1, limit: 20, total: 0, items: []});
    vi.mocked(tripsApi.addComment).mockResolvedValue({item: {_id: 'c1', content: 'Hay', createdAt: new Date().toISOString(), author: null, canDelete: true}, commentsCount: 3});
    renderWithProviders(<PostCard item={post({commentsCount: 2})} />);

    expect(screen.getByRole('button', {name: t('trips.postCard.comments', {count: 2})})).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', {name: t('trips.postCard.comment')}));
    expect(await screen.findByRole('region', {name: t('trips.comments.title')})).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText(t('trips.comments.placeholder')), 'Hay');
    await userEvent.click(screen.getByRole('button', {name: t('trips.comments.send')}));

    expect(await screen.findByRole('button', {name: t('trips.postCard.comments', {count: 3})})).toBeInTheDocument();
  });

  it('shows the faces of the most given reactions next to the total', () => {
    renderWithProviders(<PostCard item={post({likesCount: 4, reactions: {love: 3, haha: 1}})} />);

    expect(screen.getByText('❤️')).toBeInTheDocument();
    expect(screen.getByText('😆')).toBeInTheDocument();
    expect(screen.getByTestId('likes-count')).toHaveTextContent('4');
  });
});
