import {screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {communityApi} from '@/features/community/api/communityApi';
import FollowListPage from '@/features/community/pages/FollowListPage';
import type {CommunityUser, FollowKind, PeoplePage, PersonCard} from '@/features/community/types';
import {currentPath, httpError, renderWithProviders, t} from '../../utils/render';

vi.mock('@/features/community/api/communityApi', () => ({
  PEOPLE_PAGE_SIZE: 10,
  communityApi: {follows: vi.fn(), profile: vi.fn(), follow: vi.fn(), unfollow: vi.fn(), searchPeople: vi.fn()},
}));

const person = (id: string, fullname: string, extra: Partial<PersonCard> = {}): PersonCard => ({
  id,
  fullname,
  image: undefined,
  experience: 120,
  followersCount: 4,
  following: false,
  ...extra,
});
const result = (items: PersonCard[], extra: Partial<PeoplePage> = {}): PeoplePage => ({items, page: 1, limit: 10, total: items.length, ...extra});
const owner = (extra: Partial<CommunityUser> = {}): CommunityUser => ({
  id: 'u2',
  fullname: 'Lan Anh',
  experience: 5,
  isSelf: false,
  following: false,
  followersCount: 12,
  followingCount: 3,
  ...extra,
});
const open = (kind: FollowKind, id = 'u2') =>
  renderWithProviders(<FollowListPage kind={kind} />, {route: `/user/${id}/${kind}`, path: `/user/:id/${kind}`});

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(communityApi.profile).mockResolvedValue(owner());
});

describe('FollowListPage', () => {
  it('lists the followers of an account with the counts in the tabs', async () => {
    vi.mocked(communityApi.follows).mockResolvedValue(result([person('a1', 'Bình'), person('a2', 'Cúc', {following: true})]));
    open('followers');

    expect(await screen.findByText('Bình')).toBeInTheDocument();
    expect(communityApi.follows).toHaveBeenCalledWith('u2', 'followers', 1);
    expect(screen.getByRole('link', {name: /Bình/})).toHaveAttribute('href', '/user/a1');
    expect(screen.getByRole('button', {name: `${t('community.unfollow')} Cúc`})).toBeInTheDocument();
    expect(await screen.findByRole('link', {name: `${t('community.followers')} (12)`})).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', {name: `${t('community.following')} (3)`})).toHaveAttribute('href', '/user/u2/following');
    expect(await screen.findByRole('heading', {name: 'Lan Anh'})).toBeInTheDocument();
  });

  it('shows the Following list and calls the right endpoint', async () => {
    vi.mocked(communityApi.follows).mockResolvedValue(result([person('b1', 'Dũng')]));
    open('following');

    expect(await screen.findByText('Dũng')).toBeInTheDocument();
    expect(communityApi.follows).toHaveBeenCalledWith('u2', 'following', 1);
  });

  it('titles your own lists "Yours"', async () => {
    vi.mocked(communityApi.profile).mockResolvedValue(owner({isSelf: true}));
    vi.mocked(communityApi.follows).mockResolvedValue(result([]));
    open('followers', 'me');

    expect(await screen.findByRole('heading', {name: t('community.mine')})).toBeInTheDocument();
    expect(communityApi.follows).toHaveBeenCalledWith('me', 'followers', 1);
  });

  it('follows from a row', async () => {
    vi.mocked(communityApi.follows).mockResolvedValue(result([person('a1', 'Bình')]));
    vi.mocked(communityApi.follow).mockResolvedValue({message: 'ok', following: true, followersCount: 5, followingCount: 1});
    open('followers');

    await userEvent.click(await screen.findByRole('button', {name: `${t('community.follow')} Bình`}));

    expect(communityApi.follow).toHaveBeenCalledWith('a1');
    expect(await screen.findByRole('button', {name: `${t('community.unfollow')} Bình`})).toBeInTheDocument();
  });

  it.each([
    ['followers', 'community.follows.empty_followers'],
    ['following', 'community.follows.empty_following'],
  ] as const)('says the %s list is empty', async (kind, key) => {
    vi.mocked(communityApi.follows).mockResolvedValue(result([]));
    open(kind);

    expect(await screen.findByText(t(key))).toBeInTheDocument();
  });

  it('pages the list', async () => {
    vi.mocked(communityApi.follows).mockImplementation(async (_id, _kind, page = 1) =>
      result([person(`p${page}`, `Person ${page}`)], {page, total: 25}),
    );
    open('followers');

    expect(await screen.findByText('Person 1')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', {name: t('community.people.next')}));

    expect(await screen.findByText('Person 2')).toBeInTheDocument();
    expect(communityApi.follows).toHaveBeenLastCalledWith('u2', 'followers', 2);
  });

  it('says the account does not exist (404) and offers no retry', async () => {
    vi.mocked(communityApi.follows).mockRejectedValue(httpError(404));
    open('followers');

    expect(await screen.findByText(t('community.notFound'))).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: t('common.retry')})).not.toBeInTheDocument();
  });

  it('shows an error with a retry button', async () => {
    vi.mocked(communityApi.follows).mockRejectedValueOnce(httpError(500)).mockResolvedValue(result([person('a1', 'Bình')]));
    open('followers');

    await userEvent.click(await screen.findByRole('button', {name: t('common.retry')}));

    expect(await screen.findByText('Bình')).toBeInTheDocument();
  });

  it('goes back', async () => {
    vi.mocked(communityApi.follows).mockResolvedValue(result([]));
    renderWithProviders(<FollowListPage kind="followers" />, {
      route: '/user/u2/followers',
      path: '/user/:id/followers',
      history: ['/user/u2'],
    });

    await userEvent.click(await screen.findByRole('button', {name: t('common.back')}));

    expect(await currentPath()).toBe('/user/u2');
  });
});
