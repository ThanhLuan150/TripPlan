import React from 'react';
import i18n from '../src/i18n';
import type {CommunityUser} from '../src/api';
import ProfileStats from '../src/components/ProfileStats';
import {allText, renderApp} from './helpers/render';

const t = (key: string) => (i18n.t as any)(key) as string;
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
const find = (tree: ReturnType<typeof renderApp>, id: string) => tree.root.findAllByProps({testID: id});

describe('ProfileStats', () => {
  it('shows every number of the owner that has data', () => {
    const tree = renderApp(
      <ProfileStats
        user={user({followersCount: 5, followingCount: 6, stats: {trips: 9, posts: 3, favorites: 2, followers: 5, following: 6}})}
      />,
    );

    for (const id of ['stat-trips', 'stat-posts', 'stat-favorites', 'followers-count', 'following-count']) {
      expect(find(tree, id).length).toBeGreaterThan(0);
    }
    const text = allText(tree);
    expect(text).toContain('9');
    expect(text).toContain(t('community.stats.trips'));
    expect(text).toContain(t('community.stats.posts'));
    expect(text).toContain(t('community.stats.favorites'));
  });

  it('leaves out the numbers that are 0 or not sent', () => {
    const tree = renderApp(
      <ProfileStats user={user({followersCount: 2, stats: {trips: 0, posts: 4, followers: 2, following: 0}})} />,
    );

    expect(find(tree, 'stat-posts').length).toBeGreaterThan(0);
    expect(find(tree, 'followers-count').length).toBeGreaterThan(0);
    expect(find(tree, 'stat-trips')).toHaveLength(0);
    expect(find(tree, 'stat-favorites')).toHaveLength(0);
    expect(find(tree, 'following-count')).toHaveLength(0);
  });

  it("shows another account's public numbers only", () => {
    const tree = renderApp(
      <ProfileStats user={user({isSelf: false, followersCount: 1, stats: {posts: 2, followers: 1, following: 0}})} />,
    );

    expect(find(tree, 'stat-posts').length).toBeGreaterThan(0);
    expect(find(tree, 'stat-trips')).toHaveLength(0);
    expect(find(tree, 'stat-favorites')).toHaveLength(0);
  });

  it('follows the live followers count over the loaded stats', () => {
    const tree = renderApp(<ProfileStats user={user({isSelf: false, followersCount: 8, stats: {posts: 0, followers: 7, following: 0}})} />);

    expect(allText(tree)).toContain('8');
    expect(allText(tree)).not.toContain('7');
  });

  it('tells a new account there is no activity yet, without failing', () => {
    const tree = renderApp(<ProfileStats user={user({stats: {trips: 0, posts: 0, favorites: 0, followers: 0, following: 0}})} />);

    expect(find(tree, 'stats-empty').length).toBeGreaterThan(0);
    expect(allText(tree)).toContain(t('community.stats.empty'));
  });

  it('shows nothing for another account without activity or without stats', () => {
    const tree = renderApp(<ProfileStats user={user({isSelf: false})} />);

    expect(find(tree, 'stats-empty')).toHaveLength(0);
    expect(allText(tree)).toBe('');
  });
});
