import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {fetchCulturalContent, fetchCulturalGuide, fetchCulturalOverview, fetchCulturalSources} from './api';
import type {ContentFilter} from './types';

export const useAdminCultural = (days: number) =>
  useQuery({queryKey: ['admin', 'cultural', 'overview', days], queryFn: () => fetchCulturalOverview(days)});
export const useCulturalSources = () => useQuery({queryKey: ['admin', 'cultural', 'sources'], queryFn: fetchCulturalSources});
export const useCulturalContent = (filter: ContentFilter) =>
  useQuery({queryKey: ['admin', 'cultural', 'content', filter], queryFn: () => fetchCulturalContent(filter)});
export const useCulturalAdminGuide = (id: string | undefined) =>
  useQuery({queryKey: ['admin', 'cultural', 'guide', id], enabled: !!id, queryFn: () => fetchCulturalGuide(id!)});

// Every change is logged and can move another list, so all of them are read again.
export const useCulturalChange = <TInput,>(change: (input: TInput) => Promise<unknown>) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: () => Promise.all(['cultural', 'logs'].map(key => client.invalidateQueries({queryKey: ['admin', key]}))),
  });
};
