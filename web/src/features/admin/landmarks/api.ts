import {api} from '@/lib/apiClient';
import type {LandmarkOverview, LandmarkSettings, LandmarkSettingsInput, TrustedSource, TrustedSourceInput} from './types';

const BASE = '/admin/landmarks';

export const fetchLandmarkOverview = async (days: number) => (await api.get<LandmarkOverview>(BASE, {params: {days}})).data;
export const putLandmarkSettings = async (settings: LandmarkSettingsInput) =>
  (await api.put<{message: string; settings: LandmarkSettings}>(`${BASE}/settings`, settings)).data;

export const fetchLandmarkSources = async () => (await api.get<{sources: TrustedSource[]}>(`${BASE}/sources`)).data.sources;
export const createLandmarkSource = async (input: TrustedSourceInput) => {
  await api.post(`${BASE}/sources`, input);
};
export const updateLandmarkSource = async (id: string, input: Partial<TrustedSourceInput> & {status?: TrustedSource['status']}) => {
  await api.patch(`${BASE}/sources/${id}`, input);
};
export const deleteLandmarkSource = async (id: string) => {
  await api.delete(`${BASE}/sources/${id}`);
};
