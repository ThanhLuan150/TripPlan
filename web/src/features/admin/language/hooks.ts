import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {fetchCoachOverview, fetchScenarios} from './api';

export const useCoachOverview = (days: number) =>
  useQuery({queryKey: ['admin', 'languageCoach', 'overview', days], queryFn: () => fetchCoachOverview(days)});
export const useAdminScenarios = () => useQuery({queryKey: ['admin', 'languageCoach', 'scenarios'], queryFn: fetchScenarios});

// Every change is logged, so the log list is read again too.
export const useCoachChange = <TInput,>(change: (input: TInput) => Promise<unknown>) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: () => Promise.all(['languageCoach', 'logs'].map(key => client.invalidateQueries({queryKey: ['admin', key]}))),
  });
};
