import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {fetchFoodOverview, putFoodSettings} from './api';
import type {FoodSettingsInput} from './types';

export const useAdminFood = (days: number) =>
  useQuery({queryKey: ['admin', 'food', days], queryFn: () => fetchFoodOverview(days)});

export const useSaveFoodSettings = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (settings: FoodSettingsInput) => putFoodSettings(settings),
    onSuccess: () => Promise.all(['food', 'logs'].map(key => client.invalidateQueries({queryKey: ['admin', key]}))),
  });
};
