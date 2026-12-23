import {api} from '@/lib/apiClient';
import type {TravelAssistantOverview, TravelAssistantSettings, TravelAssistantSettingsInput} from './types';

// Admin API of the Live Travel Copilot (routes/adminRoutes.js): usage numbers and settings, never conversations.
export const fetchTravelAssistant = async (days: number) =>
  (await api.get<TravelAssistantOverview>('/admin/travel-assistant', {params: {days}})).data;

export const putTravelAssistantSettings = async (settings: TravelAssistantSettingsInput) =>
  (await api.put<{message: string; settings: TravelAssistantSettings}>('/admin/travel-assistant/settings', settings))
    .data;
