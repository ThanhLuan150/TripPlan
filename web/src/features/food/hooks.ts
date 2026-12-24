import {useEffect, useState} from 'react';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {foodApi} from './api/foodApi';
import type {FoodPreferences} from './types';

export const foodKeys = {
  all: ['food'] as const,
  list: (page: number) => ['food', 'analyses', page] as const,
  detail: (id: string | undefined) => ['food', 'analysis', id] as const,
  dish: (id: string | undefined) => ['food', 'dish', id] as const,
  saved: ['food', 'saved'] as const,
  preferences: ['food', 'preferences'] as const,
};

export const useAnalyses = (page: number) =>
  useQuery({queryKey: foodKeys.list(page), queryFn: () => foodApi.list(page), retry: false});

export const useAnalysis = (id: string | undefined) =>
  useQuery({queryKey: foodKeys.detail(id), enabled: !!id, queryFn: () => foodApi.get(id!), retry: false});

export const useDish = (id: string | undefined) =>
  useQuery({queryKey: foodKeys.dish(id), enabled: !!id, queryFn: () => foodApi.dish(id!), retry: false});

export const useSavedDishes = () => useQuery({queryKey: foodKeys.saved, queryFn: foodApi.saved, retry: false});

export const useFoodPreferences = () =>
  useQuery({queryKey: foodKeys.preferences, queryFn: foodApi.preferences, retry: false});

// Every change can move a compatibility result or a saved mark, so all food data is read again.
export const useFoodChange = <TInput, TResult>(change: (input: TInput) => Promise<TResult>) => {
  const client = useQueryClient();
  return useMutation({mutationFn: change, onSettled: () => client.invalidateQueries({queryKey: foodKeys.all})});
};

export const useSavePreferences = () =>
  useFoodChange((input: Pick<FoodPreferences, 'preferenceType' | 'excludedIngredients'>) => foodApi.savePreferences(input));

// An object URL of the private photo, released when the page is left.
export const useMenuImage = (id: string | undefined, enabled: boolean) => {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!id || !enabled) {
      return;
    }
    let made: string | undefined;
    let cancelled = false;
    foodApi.image(id).then(
      blob => {
        if (!cancelled) {
          made = URL.createObjectURL(blob);
          setUrl(made);
        }
      },
      // the page works without the photo
      () => undefined,
    );
    return () => {
      cancelled = true;
      if (made) {
        URL.revokeObjectURL(made);
      }
      setUrl(undefined);
    };
  }, [id, enabled]);
  return url;
};
