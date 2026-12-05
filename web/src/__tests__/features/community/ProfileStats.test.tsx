import {screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import ProfileStats from '@/features/community/components/ProfileStats';
import type {CommunityUser} from '@/features/community/types';
import {renderWithProviders} from '../../utils/render';

const user = (extra: Partial<CommunityUser> = {}): CommunityUser => ({
  id: 'u1',
  fullname: 'Lan',
  experience: 0,
  isSelf: true,
  following: false,
  followersCount: 0,
  followingCount: 0,
  ...extra,
});

describe('ProfileStats', () => {
  it('shows every number of the owner that has data', () => {
    renderWithProviders(
      <ProfileStats
        user={user({
          followersCount: 5,
          followingCount: 6,
          stats: {trips: 9, posts: 3, favorites: 2, followers: 5, following: 6},
        })}
      />,
    );

    expect(screen.getByTestId('stat-trips')).toHaveTextContent('9');
    expect(screen.getByTestId('stat-posts')).toHaveTextContent('3');
    expect(screen.getByTestId('stat-favorites')).toHaveTextContent('2');
    expect(screen.getByTestId('followers-count')).toHaveTextContent('5');
    expect(screen.getByTestId('following-count')).toHaveTextContent('6');
  });

  it('leaves out the numbers that are 0 or not sent', () => {
    renderWithProviders(
      <ProfileStats user={user({followersCount: 2, stats: {trips: 0, posts: 4, followers: 2, following: 0}})} />,
    );

    expect(screen.getByTestId('stat-posts')).toHaveTextContent('4');
    expect(screen.getByTestId('followers-count')).toHaveTextContent('2');
    expect(screen.queryByTestId('stat-trips')).not.toBeInTheDocument();
    expect(screen.queryByTestId('stat-favorites')).not.toBeInTheDocument();
    expect(screen.queryByTestId('following-count')).not.toBeInTheDocument();
  });

  it("shows another account's public numbers only", () => {
    renderWithProviders(
      <ProfileStats user={user({isSelf: false, followersCount: 1, stats: {posts: 2, followers: 1, following: 0}})} />,
    );

    expect(screen.getByTestId('stat-posts')).toHaveTextContent('2');
    expect(screen.queryByTestId('stat-trips')).not.toBeInTheDocument();
    expect(screen.queryByTestId('stat-favorites')).not.toBeInTheDocument();
  });

  it('follows the live followers count (after a follow / unfollow) over the loaded stats', () => {
    renderWithProviders(<ProfileStats user={user({isSelf: false, followersCount: 8, stats: {posts: 0, followers: 7, following: 0}})} />);

    expect(screen.getByTestId('followers-count')).toHaveTextContent('8');
  });

  it('tells a new account that there is no activity yet, without failing', () => {
    renderWithProviders(<ProfileStats user={user({stats: {trips: 0, posts: 0, favorites: 0, followers: 0, following: 0}})} />);

    expect(screen.getByTestId('stats-empty')).toBeInTheDocument();
  });

  it('shows nothing for another account that has no activity, or when stats are missing', () => {
    const {container} = renderWithProviders(<ProfileStats user={user({isSelf: false})} />);

    expect(screen.queryByTestId('stats-empty')).not.toBeInTheDocument();
    expect(container.querySelector('p')).toBeNull();
  });

  it('links the followers and following numbers to their lists, and the posts to the posts list, and the trips of the owner to the trips page', () => {
    renderWithProviders(
      <ProfileStats user={user({id: 'u7', followersCount: 5, followingCount: 6, stats: {trips: 9, posts: 3, favorites: 2, followers: 5, following: 6}})} />,
    );

    expect(screen.getByTestId('followers-count')).toHaveAttribute('href', '/user/u7/followers');
    expect(screen.getByTestId('following-count')).toHaveAttribute('href', '/user/u7/following');
    expect(screen.getByTestId('stat-trips')).toHaveAttribute('href', '/assistant/trips');
    expect(screen.getByTestId('stat-posts')).toHaveAttribute('href', '/user/u7/posts');
  });

  it('does not link the trips number on another account (it is not even shown)', () => {
    renderWithProviders(<ProfileStats user={user({isSelf: false, followersCount: 1, stats: {posts: 2, followers: 1, following: 0}})} />);

    expect(screen.queryByTestId('stat-trips')).not.toBeInTheDocument();
    expect(screen.getByTestId('followers-count')).toHaveAttribute('href', '/user/u1/followers');
  });
});
