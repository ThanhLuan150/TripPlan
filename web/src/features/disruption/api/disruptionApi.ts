import {api} from '@/lib/apiClient';
import type {Disruption, DisruptionDetail, DisruptionReport} from '../types';

// AI-009: report, analyse, compare, apply and undo. Only apply and undo change the trip, and both send `confirm`.
export const disruptionApi = {
  list: async (tripId: string) =>
    (await api.get<{disruptions: Disruption[]; canEdit: boolean}>(`/trips/${tripId}/disruptions`)).data,
  report: async (tripId: string, input: DisruptionReport) =>
    (await api.post<{disruption: Disruption}>(`/trips/${tripId}/disruptions`, input)).data.disruption,
  get: async (id: string) => (await api.get<DisruptionDetail>(`/disruptions/${id}`)).data,
  analyze: async (id: string) => (await api.post<DisruptionDetail>(`/disruptions/${id}/analyze`)).data,
  recoveryOptions: async (id: string) => (await api.post<DisruptionDetail>(`/disruptions/${id}/recovery-options`)).data,
  apply: async (id: string, suggestionId: string) =>
    (await api.post<DisruptionDetail>(`/disruptions/${id}/apply`, {suggestionId, confirm: true})).data,
  undo: async (id: string) => (await api.post<DisruptionDetail>(`/disruptions/${id}/undo`, {confirm: true})).data,
};
