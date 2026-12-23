import {api} from '@/lib/apiClient';
import type {DisruptionOverview, DisruptionSettings, DisruptionSettingsInput} from './types';

export const fetchDisruptionOverview = async (days: number) =>
  (await api.get<DisruptionOverview>('/admin/disruptions', {params: {days}})).data;

export const putDisruptionSettings = async (settings: DisruptionSettingsInput) =>
  (await api.put<{message: string; settings: DisruptionSettings}>('/admin/disruptions/settings', settings)).data;
