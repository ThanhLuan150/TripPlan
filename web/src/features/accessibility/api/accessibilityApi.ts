import {api} from '@/lib/apiClient';
import type {AssessInput, Assessment, Category, Comparison, PlaceDetail, PlaceSummary, Preferences} from '../types';

const BASE = '/accessibility';

export const accessibilityApi = {
  categories: async () => (await api.get<{categories: Category[]}>(`${BASE}/categories`)).data.categories,
  preferences: async () => (await api.get<Preferences>(`${BASE}/preferences`)).data,
  savePreferences: async (input: Pick<Preferences, 'requirements' | 'customRequirements'>) =>
    (await api.put<Preferences>(`${BASE}/preferences`, input)).data,
  places: async (params: {q?: string; province?: string; features?: string}) =>
    (await api.get<{destinations: PlaceSummary[]}>(`${BASE}/destinations`, {params})).data.destinations,
  place: async (id: string) => (await api.get<PlaceDetail>(`${BASE}/destinations/${id}`)).data,
  assess: async (input: AssessInput) => (await api.post<Assessment>(`${BASE}/assessments`, input)).data,
  assessment: async (id: string) => (await api.get<Assessment>(`${BASE}/assessments/${id}`)).data,
  compare: async (destinationIds: string[]) => (await api.post<Comparison>(`${BASE}/compare`, {destinationIds})).data,
};
