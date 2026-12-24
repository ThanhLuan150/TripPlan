import {api} from '@/lib/apiClient';
import type {
  AccessibilityOverview,
  AccessibilitySettings,
  AccessibilitySettingsInput,
  AdminPlace,
  Category,
  VerifiedFact,
  VerifiedSource,
} from './types';

const BASE = '/admin/accessibility';

export const fetchAccessibilityOverview = async (days: number) =>
  (await api.get<AccessibilityOverview>(BASE, {params: {days}})).data;
export const putAccessibilitySettings = async (settings: AccessibilitySettingsInput) =>
  (await api.put<{message: string; settings: AccessibilitySettings}>(`${BASE}/settings`, settings)).data;

export const fetchCategories = async () => (await api.get<{categories: Category[]}>(`${BASE}/categories`)).data.categories;
export const createCategory = async (input: {labelEn: string; labelVi: string}) => {
  await api.post(`${BASE}/categories`, input);
};
export const updateCategory = async (key: string, input: {enabled: boolean}) => {
  await api.patch(`${BASE}/categories/${key}`, input);
};
export const deleteCategory = async (key: string) => {
  await api.delete(`${BASE}/categories/${key}`);
};

export const fetchSources = async () => (await api.get<{sources: VerifiedSource[]}>(`${BASE}/sources`)).data.sources;
export const createSource = async (input: Pick<VerifiedSource, 'name' | 'publisher' | 'url' | 'validForDays'>) => {
  await api.post(`${BASE}/sources`, input);
};
export const updateSource = async (id: string, input: {status: VerifiedSource['status']}) => {
  await api.patch(`${BASE}/sources/${id}`, input);
};
export const deleteSource = async (id: string) => {
  await api.delete(`${BASE}/sources/${id}`);
};

export const fetchPlaces = async (q: string) =>
  (await api.get<{destinations: AdminPlace[]}>(`${BASE}/destinations`, {params: {q: q || undefined}})).data.destinations;
export const createPlace = async (input: {name: string; province: string}) => {
  await api.post(`${BASE}/destinations`, input);
};
export const saveFacts = async (id: string, facts: VerifiedFact[]) => {
  await api.put(`${BASE}/destinations/${id}/facts`, {facts});
};
export const deletePlace = async (id: string) => {
  await api.delete(`${BASE}/destinations/${id}`);
};
