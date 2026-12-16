import {describe, expect, it} from 'vitest';
import {progressOf, withPacked} from '@/features/trips/packingProgress';
import type {PackingItem, PackingList} from '@/features/trips/types';

const item = (id: string, category: string, packed = false): PackingItem => ({
  id,
  name: id,
  category,
  quantity: 1,
  note: '',
  packed,
  packedAt: packed ? '2026-03-01T00:00:00.000Z' : null,
  source: 'manual',
  createdAt: '2026-03-01T00:00:00.000Z',
});

describe('progressOf', () => {
  it('is empty for no items', () => {
    expect(progressOf([], [])).toEqual({total: 0, packed: 0, percent: 0, complete: false, byCategory: []});
  });

  it('counts the packed items, the rounded percent and each category that has items', () => {
    const result = progressOf([item('a', 'clothing', true), item('b', 'clothing'), item('c', 'documents')], []);
    expect(result).toMatchObject({total: 3, packed: 1, percent: 33, complete: false});
    expect(result.byCategory).toEqual([
      {category: 'clothing', total: 2, packed: 1},
      {category: 'documents', total: 1, packed: 0},
    ]);
  });

  it('is complete when everything is packed', () => {
    expect(progressOf([item('a', 'other', true)], [])).toMatchObject({percent: 100, complete: true});
  });

  it('keeps the own categories even when they are empty', () => {
    const result = progressOf([item('a', 'c1', true)], ['c1', 'c2']);
    expect(result.byCategory).toEqual([
      {category: 'c1', total: 1, packed: 1},
      {category: 'c2', total: 0, packed: 0},
    ]);
  });
});

describe('withPacked', () => {
  const list = (items: PackingItem[]): PackingList => ({
    id: 'p1',
    tripId: 't1',
    customCategories: [{id: 'c1', name: 'Beach'}],
    aiNotes: [],
    aiGeneratedAt: null,
    items,
    progress: progressOf(items, ['c1']),
  });

  it('marks one item and recounts, without touching the original', () => {
    const before = list([item('a', 'clothing'), item('b', 'c1')]);
    const after = withPacked(before, 'a', true);

    expect(after.items[0]).toMatchObject({packed: true});
    expect(after.items[0].packedAt).toEqual(expect.any(String));
    expect(after.items[1].packed).toBe(false);
    expect(after.progress).toMatchObject({packed: 1, percent: 50});
    expect(before.items[0].packed).toBe(false);
  });

  it('unmarks an item and clears the time', () => {
    const after = withPacked(list([item('a', 'clothing', true)]), 'a', false);
    expect(after.items[0]).toMatchObject({packed: false, packedAt: null});
    expect(after.progress).toMatchObject({packed: 0, percent: 0, complete: false});
  });
});
