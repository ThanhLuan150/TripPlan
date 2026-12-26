import {api} from '@/lib/apiClient';
import type {AdminContent, AdminGuide, ApprovedSource, ContentFilter, CulturalOverview, CulturalSettings, CulturalSettingsInput, SourceInput} from './types';

const BASE = '/admin/cultural';

export const fetchCulturalOverview = async (days: number) => (await api.get<CulturalOverview>(BASE, {params: {days}})).data;
export const putCulturalSettings = async (settings: CulturalSettingsInput) =>
  (await api.put<{message: string; settings: CulturalSettings}>(`${BASE}/settings`, settings)).data;

export const fetchCulturalSources = async () => (await api.get<{sources: ApprovedSource[]}>(`${BASE}/sources`)).data.sources;
export const createCulturalSource = async (input: SourceInput) => {
  await api.post(`${BASE}/sources`, input);
};
export const updateCulturalSource = async (id: string, input: Partial<SourceInput> & {status?: ApprovedSource['status']}) => {
  await api.patch(`${BASE}/sources/${id}`, input);
};
export const deleteCulturalSource = async (id: string) => {
  await api.delete(`${BASE}/sources/${id}`);
};

export const fetchCulturalContent = async (filter: ContentFilter) => (await api.get<AdminContent>(`${BASE}/content`, {params: {filter}})).data;
export const fetchCulturalGuide = async (id: string) => (await api.get<{guide: AdminGuide}>(`${BASE}/guides/${id}`)).data.guide;
export const moderateGuide = async (id: string, status: 'visible' | 'hidden') => {
  await api.patch(`${BASE}/guides/${id}`, {status});
};
export const deleteCulturalGuide = async (id: string) => {
  await api.delete(`${BASE}/guides/${id}`);
};
export const deleteCulturalAnswer = async (id: string) => {
  await api.delete(`${BASE}/answers/${id}`);
};
