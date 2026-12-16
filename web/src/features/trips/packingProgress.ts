import type {PackingList, PackingProgress} from './types';
import {PACKING_CATEGORIES} from './types';

// The same arithmetic as the backend (tripPackingService.progressOf): overall and per category (the standard ones that
// have items, and every own category). Used to update the screen at once when an item is ticked, before the answer
// of the server (which has the final say) comes back.
export const progressOf = (items: PackingList['items'], customIds: string[]): PackingProgress => {
  const total = items.length;
  const packed = items.filter(item => item.packed).length;
  const byCategory = [...PACKING_CATEGORIES, ...customIds]
    .map(category => {
      const inside = items.filter(item => item.category === category);
      return {category, total: inside.length, packed: inside.filter(item => item.packed).length};
    })
    .filter(row => row.total > 0 || customIds.includes(row.category));
  return {total, packed, percent: total ? Math.round((packed * 100) / total) : 0, complete: total > 0 && packed === total, byCategory};
};

// The list with one item marked / unmarked and the progress recounted.
export const withPacked = (list: PackingList, itemId: string, packed: boolean): PackingList => {
  const items = list.items.map(item =>
    item.id === itemId ? {...item, packed, packedAt: packed ? new Date().toISOString() : null} : item,
  );
  return {...list, items, progress: progressOf(items, list.customCategories.map(category => category.id))};
};
