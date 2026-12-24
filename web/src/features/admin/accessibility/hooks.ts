import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {fetchAccessibilityOverview, fetchCategories, fetchPlaces, fetchSources} from './api';

export const useAdminAccessibility = (days: number) =>
  useQuery({queryKey: ['admin', 'accessibility', 'overview', days], queryFn: () => fetchAccessibilityOverview(days)});
export const useAdminCategories = () => useQuery({queryKey: ['admin', 'accessibility', 'categories'], queryFn: fetchCategories});
export const useAdminSources = () => useQuery({queryKey: ['admin', 'accessibility', 'sources'], queryFn: fetchSources});
export const useAdminPlaces = (q: string) => useQuery({queryKey: ['admin', 'accessibility', 'places', q], queryFn: () => fetchPlaces(q)});

// Every change is logged and can move another list, so all of them are read again.
export const useAccessibilityChange = <TInput,>(change: (input: TInput) => Promise<unknown>) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: () => Promise.all(['accessibility', 'logs'].map(key => client.invalidateQueries({queryKey: ['admin', key]}))),
  });
};
