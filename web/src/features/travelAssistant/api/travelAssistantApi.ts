import {api} from '@/lib/apiClient';
import type {
  CopilotConversation,
  CopilotExchange,
  CopilotMessage,
  CopilotSendInput,
  CopilotTripContext,
} from '../types';

const base = '/travel-assistant';

// Live Travel Copilot (AI-008). Every call is about the signed-in person's own conversations.
export const travelAssistantApi = {
  // the trip and the days / places a message can point at (404 when the trip cannot be opened)
  tripContext: async (tripPlanId: string) =>
    (await api.get<CopilotTripContext>(`${base}/trips/${tripPlanId}/context`)).data,

  // own conversations, latest first; `tripPlanId` keeps those of one trip
  list: async (tripPlanId?: string) =>
    (
      await api.get<{conversations: CopilotConversation[]}>(`${base}/conversations`, {
        params: tripPlanId ? {tripPlanId} : undefined,
      })
    ).data.conversations ?? [],

  create: async (input: {tripPlanId: string; title?: string; date?: string}) =>
    (await api.post<{conversation: CopilotConversation}>(`${base}/conversations`, input)).data.conversation,

  get: async (id: string) =>
    (await api.get<{conversation: CopilotConversation; messages: CopilotMessage[]}>(`${base}/conversations/${id}`))
      .data,

  rename: async (id: string, title: string) =>
    (await api.patch<{conversation: CopilotConversation}>(`${base}/conversations/${id}`, {title})).data.conversation,

  remove: async (id: string) => (await api.delete(`${base}/conversations/${id}`)).data,

  send: async (id: string, input: CopilotSendInput) =>
    (await api.post<CopilotExchange>(`${base}/conversations/${id}/messages`, input)).data,
};
