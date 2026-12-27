import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {fetchLandmarkOverview, fetchLandmarkSources} from './api';

export const useAdminLandmarks = (days: number) =>
  useQuery({queryKey: ['admin', 'landmarks', 'overview', days], queryFn: () => fetchLandmarkOverview(days)});
export const useLandmarkSources = () => useQuery({queryKey: ['admin', 'landmarks', 'sources'], queryFn: fetchLandmarkSources});

// Every change is logged and can move another list, so all of them are read again.
export const useLandmarkAdminChange = <TInput,>(change: (input: TInput) => Promise<unknown>) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: () => Promise.all(['landmarks', 'logs'].map(key => client.invalidateQueries({queryKey: ['admin', key]}))),
  });
};
