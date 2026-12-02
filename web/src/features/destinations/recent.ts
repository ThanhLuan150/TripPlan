import {api} from '@/lib/apiClient';

// Recent destinations: the places the signed-in user opened lately (private, newest visit first,
// one entry per place, at most RECENT_LIMIT kept by the server).
export const RECENT_KEY = ['recentDestinations'];

export interface RecentDestination {
  id: string;
  destination: string;
  viewedAt: string;
}

export interface RecentDestinations {
  limit: number;
  items: RecentDestination[];
}

export const recentApi = {
  // records a visit (a repeat visit only moves the place to the top); 404 for an unknown place
  record: async (destination: string) => (await api.post<{message: string}>('/recent-destinations', {destination})).data,

  list: async () => (await api.get<RecentDestinations>('/recent-destinations')).data,

  remove: async (id: string) => (await api.delete<{message: string}>(`/recent-destinations/${id}`)).data,

  clear: async () => (await api.delete<{message: string}>('/recent-destinations')).data,
};
