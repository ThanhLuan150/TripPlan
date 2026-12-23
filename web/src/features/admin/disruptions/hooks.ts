import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {fetchDisruptionOverview, putDisruptionSettings} from './api';
import type {DisruptionSettingsInput} from './types';

export const useAdminDisruptions = (days: number) =>
  useQuery({queryKey: ['admin', 'disruptions', days], queryFn: () => fetchDisruptionOverview(days)});

export const useSaveDisruptionSettings = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (settings: DisruptionSettingsInput) => putDisruptionSettings(settings),
    onSuccess: () => Promise.all(['disruptions', 'logs'].map(key => client.invalidateQueries({queryKey: ['admin', key]}))),
  });
};
