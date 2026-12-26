import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {culturalApi} from './api/culturalApi';
import type {GenerateInput, QuestionInput} from './types';

export const culturalKeys = {
  options: ['cultural', 'options'] as const,
  trip: (id: string | null) => ['cultural', 'trip', id] as const,
  guides: (saved: boolean) => ['cultural', 'guides', saved] as const,
  guide: (id: string | undefined) => ['cultural', 'guide', id] as const,
  history: (page: number) => ['cultural', 'history', page] as const,
};

export const useCulturalOptions = () => useQuery({queryKey: culturalKeys.options, queryFn: culturalApi.options, retry: false});

export const useTripContext = (id: string | null) =>
  useQuery({queryKey: culturalKeys.trip(id), enabled: !!id, queryFn: () => culturalApi.tripContext(id!), retry: false});

export const useGuides = (saved: boolean) =>
  useQuery({queryKey: culturalKeys.guides(saved), queryFn: () => culturalApi.guides(saved), retry: false});

export const useGuide = (id: string | undefined) =>
  useQuery({queryKey: culturalKeys.guide(id), enabled: !!id, queryFn: () => culturalApi.guide(id!), retry: false});

export const useHistory = (page: number) =>
  useQuery({queryKey: culturalKeys.history(page), queryFn: () => culturalApi.history(page), retry: false});

export const useGenerateGuide = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: GenerateInput) => culturalApi.generate(input),
    onSuccess: guide => {
      client.setQueryData(culturalKeys.guide(guide.id), guide);
      return client.invalidateQueries({queryKey: ['cultural', 'guides']});
    },
  });
};

export const useSaveGuide = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({id, saved}: {id: string; saved: boolean}) => culturalApi.save(id, saved),
    onSuccess: guide => {
      client.setQueryData(culturalKeys.guide(guide.id), guide);
      return client.invalidateQueries({queryKey: ['cultural', 'guides']});
    },
  });
};

export const useRemoveGuide = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => culturalApi.removeGuide(id),
    onSuccess: () => client.invalidateQueries({queryKey: ['cultural', 'guides']}),
  });
};

export const useAsk = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: QuestionInput) => culturalApi.ask(input),
    onSuccess: () => client.invalidateQueries({queryKey: ['cultural', 'history']}),
  });
};

export const useRemoveQuery = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => culturalApi.removeQuery(id),
    onSuccess: () => client.invalidateQueries({queryKey: ['cultural', 'history']}),
  });
};
