import {api} from '@/lib/apiClient';
import type {Answer, GenerateInput, Guide, GuideHead, History, Options, QuestionInput, TripContext} from '../types';

const BASE = '/cultural-intelligence';

export const culturalApi = {
  options: async () => (await api.get<Options>(`${BASE}/options`)).data,
  tripContext: async (id: string) => (await api.get<TripContext>(`${BASE}/trips/${id}/context`)).data,
  guides: async (saved: boolean) => (await api.get<{guides: GuideHead[]}>(`${BASE}/guides`, {params: {saved}})).data.guides,
  guide: async (id: string) => (await api.get<Guide>(`${BASE}/guides/${id}`)).data,
  generate: async (input: GenerateInput) => (await api.post<Guide>(`${BASE}/guides/generate`, input)).data,
  save: async (id: string, saved: boolean) => (await api.patch<Guide>(`${BASE}/guides/${id}`, {saved})).data,
  removeGuide: async (id: string) => {
    await api.delete(`${BASE}/guides/${id}`);
  },
  ask: async (input: QuestionInput) => (await api.post<Answer>(`${BASE}/questions`, input)).data,
  history: async (page: number) => (await api.get<History>(`${BASE}/history`, {params: {page}})).data,
  removeQuery: async (id: string) => {
    await api.delete(`${BASE}/history/${id}`);
  },
};
