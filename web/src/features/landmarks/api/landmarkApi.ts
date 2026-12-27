import {api} from '@/lib/apiClient';
import type {RecognitionDetail, RecognitionHistory, SavedLandmark, Turn} from '../types';

const BASE = '/landmark-recognition';

export const landmarkApi = {
  analyze: async (image: File, tripPlanId?: string, onProgress?: (percent: number) => void) => {
    const form = new FormData();
    form.append('image', image, image.name);
    if (tripPlanId) {
      form.append('tripPlanId', tripPlanId);
    }
    return (
      await api.post<RecognitionDetail>(`${BASE}/analyze`, form, {
        onUploadProgress: event => event.total && onProgress?.(Math.round((event.loaded / event.total) * 100)),
      })
    ).data;
  },
  history: async (page = 1) => (await api.get<RecognitionHistory>(`${BASE}/history`, {params: {page}})).data,
  get: async (id: string) => (await api.get<RecognitionDetail>(`${BASE}/${id}`)).data,
  remove: async (id: string) => {
    await api.delete(`${BASE}/${id}`);
  },
  // the photo is private: it is fetched with the token, never linked to directly
  image: async (id: string) => (await api.get<Blob>(`${BASE}/${id}/image`, {responseType: 'blob'})).data,
  ask: async (id: string, candidateId: string, question: string) =>
    (await api.post<{turn: Turn}>(`${BASE}/${id}/questions`, {candidateId, question})).data.turn,
  save: async (id: string, candidateId: string) => {
    await api.post(`${BASE}/${id}/save`, {candidateId});
  },
  saved: async () => (await api.get<{landmarks: SavedLandmark[]}>(`${BASE}/saved`)).data.landmarks,
  savedOne: async (id: string) => (await api.get<{saved: SavedLandmark}>(`${BASE}/saved/${id}`)).data.saved,
  unsave: async (id: string) => {
    await api.delete(`${BASE}/saved/${id}`);
  },
};
