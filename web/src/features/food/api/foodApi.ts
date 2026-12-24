import {api} from '@/lib/apiClient';
import type {AnalysisDetail, AnalysisList, DishDetail, DishQuestion, FoodPreferences, SavedDish} from '../types';

const BASE = '/food-intelligence';

export const foodApi = {
  analyze: async (image: Blob, tripPlanId?: string, onProgress?: (percent: number) => void) => {
    const form = new FormData();
    form.append('image', image, 'menu.jpg');
    if (tripPlanId) {
      form.append('tripPlanId', tripPlanId);
    }
    return (
      await api.post<AnalysisDetail>(`${BASE}/analyze`, form, {
        onUploadProgress: event => event.total && onProgress?.(Math.round((event.loaded / event.total) * 100)),
      })
    ).data;
  },
  list: async (page = 1) => (await api.get<AnalysisList>(`${BASE}/analyses`, {params: {page}})).data,
  get: async (id: string) => (await api.get<AnalysisDetail>(`${BASE}/analyses/${id}`)).data,
  remove: async (id: string) => {
    await api.delete(`${BASE}/analyses/${id}`);
  },
  // the photo is private: it is fetched with the token, never linked to directly
  image: async (id: string) => (await api.get<Blob>(`${BASE}/analyses/${id}/image`, {responseType: 'blob'})).data,
  dish: async (id: string) => (await api.get<DishDetail>(`${BASE}/dishes/${id}`)).data,
  ask: async (id: string, question: string) =>
    (await api.post<{questions: DishQuestion[]}>(`${BASE}/dishes/${id}/questions`, {question})).data.questions,
  save: async (dishId: string) => {
    await api.post(`${BASE}/dishes/${dishId}/save`);
  },
  saved: async () => (await api.get<{dishes: SavedDish[]}>(`${BASE}/saved-dishes`)).data.dishes,
  unsave: async (savedId: string) => {
    await api.delete(`${BASE}/saved-dishes/${savedId}`);
  },
  preferences: async () => (await api.get<FoodPreferences>(`${BASE}/preferences`)).data,
  savePreferences: async (input: Pick<FoodPreferences, 'preferenceType' | 'excludedIngredients'>) =>
    (await api.put<FoodPreferences>(`${BASE}/preferences`, input)).data,
};
