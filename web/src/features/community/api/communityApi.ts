import {api} from '@/lib/apiClient';
import type {CommunityUser, FollowKind, FollowState, PeoplePage} from '../types';

// results per page of the people search
export const PEOPLE_PAGE_SIZE = 10;

export const communityApi = {
  // one page of who follows an account / whom it follows (:id or "me")
  follows: async (id: string, kind: FollowKind, page = 1) =>
    (await api.get<PeoplePage>(`/user/${id}/${kind}`, {params: {page, limit: PEOPLE_PAGE_SIZE}})).data,

  searchPeople: async (q: string, page = 1) =>
    (await api.get<PeoplePage>('/user/search', {params: {q, page, limit: PEOPLE_PAGE_SIZE}})).data,

  profile: async (id: string) => (await api.get<{user: CommunityUser}>(`/user/${id}/profile`)).data.user,

  follow: async (id: string) => (await api.post<FollowState>(`/user/${id}/follow`)).data,

  unfollow: async (id: string) => (await api.delete<FollowState>(`/user/${id}/follow`)).data,
};
