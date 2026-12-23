import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {travelAssistantApi} from '../api/travelAssistantApi';
import type {CopilotSendInput} from '../types';

export const copilotKeys = {
  context: (tripId: string | undefined) => ['copilot', 'context', tripId] as const,
  list: (tripId: string | undefined) => ['copilot', 'conversations', tripId] as const,
  conversation: (id: string | null | undefined) => ['copilot', 'conversation', id] as const,
};

export const useCopilotContext = (tripId: string | undefined) =>
  useQuery({
    queryKey: copilotKeys.context(tripId),
    enabled: !!tripId,
    queryFn: () => travelAssistantApi.tripContext(tripId!),
    retry: false,
  });

export const useCopilotConversations = (tripId: string | undefined, enabled = true) =>
  useQuery({
    queryKey: copilotKeys.list(tripId),
    enabled: !!tripId && enabled,
    queryFn: () => travelAssistantApi.list(tripId),
    retry: false,
  });

// A conversation with its messages. The messages are kept by the page while it is open (a send adds to them),
// so this is read once per conversation.
export const useCopilotConversation = (id: string | null | undefined) =>
  useQuery({
    queryKey: copilotKeys.conversation(id),
    enabled: !!id,
    queryFn: () => travelAssistantApi.get(id!),
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  });

export const useCreateCopilotConversation = (tripId: string | undefined) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: travelAssistantApi.create,
    onSuccess: () => queryClient.invalidateQueries({queryKey: copilotKeys.list(tripId)}),
  });
};

export const useRenameCopilotConversation = (tripId: string | undefined) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({id, title}: {id: string; title: string}) => travelAssistantApi.rename(id, title),
    onSuccess: () => queryClient.invalidateQueries({queryKey: copilotKeys.list(tripId)}),
  });
};

export const useDeleteCopilotConversation = (tripId: string | undefined) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: travelAssistantApi.remove,
    onSuccess: () => queryClient.invalidateQueries({queryKey: copilotKeys.list(tripId)}),
  });
};

export const useSendCopilotMessage = (tripId: string | undefined) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({id, input}: {id: string; input: CopilotSendInput}) => travelAssistantApi.send(id, input),
    // the title and the time of the conversation changed
    onSuccess: () => queryClient.invalidateQueries({queryKey: copilotKeys.list(tripId)}),
  });
};
