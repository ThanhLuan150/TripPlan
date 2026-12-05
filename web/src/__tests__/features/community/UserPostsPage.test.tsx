import {screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {communityApi} from '@/features/community/api/communityApi';
import UserPostsPage from '@/features/community/pages/UserPostsPage';
import {tripsApi} from '@/features/trips/api/tripsApi';
import type {PublicTripCard} from '@/features/trips/types';
import {currentPath, httpError, renderWithProviders, t} from '../../utils/render';

vi.mock('@/features/community/api/communityApi', () => ({
  PEOPLE_PAGE_SIZE: 10,
  communityApi: {profile: vi.fn(), follow: vi.fn(), unfollow: vi.fn()},
}));
vi.mock('@/features/trips/api/tripsApi');

const card = (id: string, name: string): PublicTripCard => ({
  _id: id,
  nameTrip: name,
  location: 'Lâm Đồng',
  startDate: '2026-03-02T09:00:00',
  endDate: '2026-03-04T09:00:00',
  transportCostTotal: 100000,
  foodCostTotal: 200000,
  otherCostTotal: 50000,
  likesCount: 0,
  liked: false,
  saved: false,
  postContent: `Giới thiệu ${name}`,
  postedAt: new Date().toISOString(),
  author: {id: 'u2', fullname: 'Lan Anh', image: ''},
});
const profile = (extra: Record<string, unknown> = {}) =>
  ({id: 'u2', fullname: 'Lan Anh', experience: 1, isSelf: false, following: false, followersCount: 0, followingCount: 0, ...extra}) as never;
const page = (items: PublicTripCard[], extra: Record<string, unknown> = {}) => ({page: 1, limit: 12, total: items.length, items, ...extra}) as never;
const open = (id = 'u2', history: string[] = []) =>
  renderWithProviders(<UserPostsPage />, {route: `/user/${id}/posts`, path: '/user/:id/posts', history});

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(communityApi.profile).mockResolvedValue(profile());
});

describe('UserPostsPage', () => {
  it('lists the posts of the account, titled with its name', async () => {
    vi.mocked(tripsApi.listUserPosts).mockResolvedValue(page([card('a1', 'Đà Lạt 3 ngày'), card('b2', 'Huế 2 ngày')]));
    open();

    expect(await screen.findByRole('link', {name: 'Đà Lạt 3 ngày'})).toHaveAttribute('href', '/trip/a1');
    expect(screen.getByRole('link', {name: 'Huế 2 ngày'})).toBeInTheDocument();
    expect(tripsApi.listUserPosts).toHaveBeenCalledWith('u2', 1);
    expect(await screen.findByRole('heading', {name: t('community.posts.titleOf', {name: 'Lan Anh'})})).toBeInTheDocument();
  });

  it('titles your own posts "Your posts" and asks for "me"', async () => {
    vi.mocked(communityApi.profile).mockResolvedValue(profile({isSelf: true}));
    vi.mocked(tripsApi.listUserPosts).mockResolvedValue(page([]));
    open('me');

    expect(await screen.findByRole('heading', {name: t('community.posts.title')})).toBeInTheDocument();
    expect(tripsApi.listUserPosts).toHaveBeenCalledWith('me', 1);
  });

  it('says there is no public post', async () => {
    vi.mocked(tripsApi.listUserPosts).mockResolvedValue(page([]));
    open();

    expect(await screen.findByText(t('community.posts.empty'))).toBeInTheDocument();
  });

  it('pages the posts', async () => {
    vi.mocked(tripsApi.listUserPosts).mockImplementation(async (_id, p) => page([card(`p${p}`, `Post ${p}`)], {page: p, limit: 1, total: 3}));
    open();

    expect(await screen.findByRole('link', {name: 'Post 1'})).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', {name: t('community.people.next')}));

    expect(await screen.findByRole('link', {name: 'Post 2'})).toBeInTheDocument();
    expect(tripsApi.listUserPosts).toHaveBeenLastCalledWith('u2', 2);
  });

  it('says the account does not exist (404) without a retry', async () => {
    vi.mocked(tripsApi.listUserPosts).mockRejectedValue(httpError(404));
    open();

    expect(await screen.findByText(t('community.notFound'))).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: t('common.retry')})).not.toBeInTheDocument();
  });

  it('shows an error with a retry button', async () => {
    vi.mocked(tripsApi.listUserPosts).mockRejectedValueOnce(httpError(500)).mockResolvedValue(page([card('a1', 'Đà Lạt 3 ngày')]));
    open();

    await userEvent.click(await screen.findByRole('button', {name: t('common.retry')}));

    expect(await screen.findByRole('link', {name: 'Đà Lạt 3 ngày'})).toBeInTheDocument();
  });

  it('goes back', async () => {
    vi.mocked(tripsApi.listUserPosts).mockResolvedValue(page([]));
    open('u2', ['/user/u2']);

    await userEvent.click(await screen.findByRole('button', {name: t('common.back')}));

    expect(await currentPath()).toBe('/user/u2');
  });
});
