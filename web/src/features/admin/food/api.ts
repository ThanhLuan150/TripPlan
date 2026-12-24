import {api} from '@/lib/apiClient';
import type {FoodOverview, FoodSettings, FoodSettingsInput} from './types';

export const fetchFoodOverview = async (days: number) =>
  (await api.get<FoodOverview>('/admin/food-intelligence', {params: {days}})).data;

export const putFoodSettings = async (settings: FoodSettingsInput) =>
  (await api.put<{message: string; settings: FoodSettings}>('/admin/food-intelligence/settings', settings)).data;
