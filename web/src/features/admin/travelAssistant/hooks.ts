import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {fetchTravelAssistant, putTravelAssistantSettings} from './api';
import type {TravelAssistantSettingsInput} from './types';

export const useAdminTravelAssistant = (days: number) =>
  useQuery({
    queryKey: ['admin', 'travelAssistant', days],
    queryFn: () => fetchTravelAssistant(days),
  });

// A saved setting is effective at once on the server: refetch the numbers and the activity log (it records the change).
export const useSaveTravelAssistantSettings = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (settings: TravelAssistantSettingsInput) => putTravelAssistantSettings(settings),
    onSuccess: () =>
      Promise.all(['travelAssistant', 'logs'].map(key => client.invalidateQueries({queryKey: ['admin', key]}))),
  });
};
