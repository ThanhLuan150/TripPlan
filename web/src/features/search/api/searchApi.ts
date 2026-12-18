import {api} from '@/lib/apiClient';
import type {SearchResponse, SearchType, Suggestion} from '../types';

// the backend refuses a shorter or a longer keyword
export const MIN_SEARCH = 2;
export const MAX_SEARCH = 100;
// results per page of one type (the "all" tab shows a few of each)
export const SEARCH_PAGE_SIZE = 10;

export const searchApi = {
  search: async (q: string, type: SearchType = 'all', page = 1) =>
    (await api.get<SearchResponse>('/search', {params: {q, type, page, limit: SEARCH_PAGE_SIZE}})).data,

  suggest: async (q: string) => (await api.get<{items: Suggestion[]}>('/search/suggest', {params: {q}})).data.items,

  popular: async () => (await api.get<{items: {keyword: string}[]}>('/search/popular')).data.items,
};
