import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {languageApi} from './api';
import type {Session, StartInput} from './types';

export const languageKeys = {
  catalogue: ['language', 'catalogue'] as const,
  session: (id: string | undefined) => ['language', 'session', id] as const,
  sessions: (page: number) => ['language', 'sessions', page] as const,
  progress: ['language', 'progress'] as const,
};

export const useCatalogue = () => useQuery({queryKey: languageKeys.catalogue, queryFn: languageApi.catalogue, retry: false});

export const useSession = (id: string | undefined) =>
  useQuery({queryKey: languageKeys.session(id), enabled: !!id, queryFn: () => languageApi.session(id!), retry: false});

export const useSessions = (page: number) =>
  useQuery({queryKey: languageKeys.sessions(page), queryFn: () => languageApi.sessions(page), retry: false});

export const useProgress = () => useQuery({queryKey: languageKeys.progress, queryFn: languageApi.progress, retry: false});

// history and progress are read again after anything that changes them
const useStale = () => {
  const client = useQueryClient();
  return () =>
    Promise.all([
      client.invalidateQueries({queryKey: ['language', 'sessions']}),
      client.invalidateQueries({queryKey: languageKeys.progress}),
    ]);
};

export const useStartSession = () => {
  const client = useQueryClient();
  const stale = useStale();
  return useMutation({
    mutationFn: (input: StartInput) => languageApi.start(input),
    onSuccess: session => {
      client.setQueryData(languageKeys.session(session.id), session);
      return stale();
    },
  });
};

export const useSendMessage = (id: string) => {
  const client = useQueryClient();
  const stale = useStale();
  return useMutation({
    mutationFn: (content: string) => languageApi.send(id, content),
    onSuccess: ({session, messages}) => {
      client.setQueryData<Session>(languageKeys.session(id), current => ({
        ...session,
        messages: [...(current?.messages ?? []), ...messages],
      }));
      return stale();
    },
  });
};

export const useCompleteSession = () => {
  const client = useQueryClient();
  const stale = useStale();
  return useMutation({
    mutationFn: (id: string) => languageApi.complete(id),
    onSuccess: session => {
      client.setQueryData(languageKeys.session(session.id), session);
      return stale();
    },
  });
};

export const useRemoveSession = () => {
  const stale = useStale();
  return useMutation({mutationFn: (id: string) => languageApi.remove(id), onSuccess: stale});
};
