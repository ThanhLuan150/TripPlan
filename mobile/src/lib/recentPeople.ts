import AsyncStorage from '@react-native-async-storage/async-storage';

// Keywords of the people search remembered on this phone (newest first), like the recent searches of Facebook.
const KEY = 'recentPeopleSearches';
export const MAX_RECENT_PEOPLE = 8;

export const recentPeople = {
  load: async (): Promise<string[]> => {
    try {
      const list = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]');
      return Array.isArray(list)
        ? list.filter((item): item is string => typeof item === 'string').slice(0, MAX_RECENT_PEOPLE)
        : [];
    } catch {
      return [];
    }
  },
  save: async (list: string[]) => {
    try {
      await AsyncStorage.setItem(KEY, JSON.stringify(list));
    } catch {
      // a bonus: the search works without it
    }
  },
};

// the list with this keyword moved to the top (no repeat, case aside, at most MAX_RECENT_PEOPLE)
export const withKeyword = (list: string[], keyword: string) => {
  const next = keyword.replace(/\s+/g, ' ').trim();
  return [next, ...list.filter(item => item.toLowerCase() !== next.toLowerCase())].slice(
    0,
    MAX_RECENT_PEOPLE,
  );
};
