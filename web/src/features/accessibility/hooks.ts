import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {useTranslation} from 'react-i18next';
import {accessibilityApi} from './api/accessibilityApi';
import {type AssessInput, BUILTIN_CATEGORIES, type Preferences} from './types';

export const accessibilityKeys = {
  categories: ['accessibility', 'categories'] as const,
  preferences: ['accessibility', 'preferences'] as const,
  places: (q: string, province: string, features: string) => ['accessibility', 'places', q, province, features] as const,
  place: (id: string | undefined) => ['accessibility', 'place', id] as const,
  assessment: (id: string | undefined) => ['accessibility', 'assessment', id] as const,
  compare: (ids: string) => ['accessibility', 'compare', ids] as const,
};

export const useCategories = () =>
  useQuery({queryKey: accessibilityKeys.categories, queryFn: accessibilityApi.categories, retry: false});

export const usePreferences = () =>
  useQuery({queryKey: accessibilityKeys.preferences, queryFn: accessibilityApi.preferences, retry: false});

export const usePlaces = (q: string, province: string, features: string[]) =>
  useQuery({
    queryKey: accessibilityKeys.places(q, province, features.join(',')),
    queryFn: () => accessibilityApi.places({q: q || undefined, province: province || undefined, features: features.join(',') || undefined}),
    retry: false,
  });

export const usePlace = (id: string | undefined) =>
  useQuery({queryKey: accessibilityKeys.place(id), enabled: !!id, queryFn: () => accessibilityApi.place(id!), retry: false});

export const useAssessment = (id: string | undefined) =>
  useQuery({queryKey: accessibilityKeys.assessment(id), enabled: !!id, queryFn: () => accessibilityApi.assessment(id!), retry: false});

// A comparison can cost quota: it is asked once for a set of places, not again on every focus.
export const useComparison = (ids: string[]) =>
  useQuery({
    queryKey: accessibilityKeys.compare(ids.join(',')),
    enabled: ids.length >= 2,
    queryFn: () => accessibilityApi.compare(ids),
    retry: false,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

export const useSavePreferences = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: Pick<Preferences, 'requirements' | 'customRequirements'>) => accessibilityApi.savePreferences(input),
    // every compatibility result depends on them
    onSuccess: () => client.invalidateQueries({queryKey: ['accessibility']}),
  });
};

export const useAssess = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: AssessInput) => accessibilityApi.assess(input),
    onSuccess: result => client.setQueryData(accessibilityKeys.assessment(result.id), result),
  });
};

// The name of a requirement: built-in ones are translated here, the ones an admin added carry their own.
export const useCategoryLabel = () => {
  const {t, i18n} = useTranslation();
  const {data} = useCategories();
  return (key: string, label?: string) => {
    if ((BUILTIN_CATEGORIES as readonly string[]).includes(key)) {
      return t(`accessibility.categories.${key}`);
    }
    const category = data?.find(item => item.key === key);
    return label ?? (i18n.language.startsWith('vi') ? category?.labelVi : category?.labelEn) ?? key;
  };
};
