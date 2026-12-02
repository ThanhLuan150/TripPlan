import {api} from '@/lib/apiClient';

// Search history of the Explore search: the keywords the signed-in user searched lately (private,
// newest first, one entry per keyword, at most 20 kept by the server).
export const SEARCH_HISTORY_KEY = ['searchHistory'];

export interface SearchHistoryEntry {
  id: string;
  keyword: string;
  searchedAt: string;
}

export interface SearchHistoryList {
  limit: number;
  items: SearchHistoryEntry[];
}

export const searchHistoryApi = {
  // records a search (a repeat only moves the keyword to the top); 400 for an empty / invalid keyword
  record: async (keyword: string) => (await api.post<{message: string}>('/search-history', {keyword})).data,

  list: async () => (await api.get<SearchHistoryList>('/search-history')).data,

  remove: async (id: string) => (await api.delete<{message: string}>(`/search-history/${id}`)).data,

  clear: async () => (await api.delete<{message: string}>('/search-history')).data,
};
