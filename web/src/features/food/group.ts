import type {Dish} from './types';

// Dishes in the order of the menu, under their category.
export const groupByCategory = (dishes: Dish[], other: string) => {
  const groups = new Map<string, Dish[]>();
  for (const dish of dishes) {
    const name = dish.category || other;
    groups.set(name, [...(groups.get(name) ?? []), dish]);
  }
  return [...groups];
};
