import {useQuery} from '@tanstack/react-query';
import {useTranslation} from 'react-i18next';
import {accessibilityApi, ACCESSIBILITY_CATEGORIES} from '../api';
import {queryKeys} from '../hooks/queries';
import {apiBody, apiStatus} from './apiClient';

// AI-011: what went wrong, as an i18n key the person can act on.
export interface AccessibilityError {
  key: string;
  params?: Record<string, number>;
}

const KNOWN: Record<string, string> = {
  ACCESSIBILITY_DISABLED: 'accessibility.errors.disabled',
  NO_REQUIREMENTS: 'accessibility.errors.noRequirements',
  INVALID_PLACE: 'accessibility.errors.invalidPlace',
  INVALID_COMPARISON: 'accessibility.errors.invalidComparison',
  INVALID_PREFERENCES: 'accessibility.errors.invalidPreferences',
};

export const accessibilityError = (error: unknown): AccessibilityError => {
  const body = apiBody<{code?: string; retryAfterSeconds?: number}>(error) ?? {};
  if (body.code === 'ACCESSIBILITY_RATE_LIMITED') {
    return {key: 'accessibility.errors.rateLimited', params: {minutes: Math.max(1, Math.ceil((body.retryAfterSeconds ?? 60) / 60))}};
  }
  if (body.code && KNOWN[body.code]) {
    return {key: KNOWN[body.code]};
  }
  if (body.code?.startsWith('AI_')) {
    return {key: 'accessibility.errors.provider'};
  }
  if ((error as {isAxiosError?: boolean})?.isAxiosError && !apiStatus(error)) {
    return {key: 'common.networkError'};
  }
  return {key: apiStatus(error) === 404 ? 'accessibility.errors.notFound' : 'accessibility.errors.generic'};
};

export const useCategories = () => useQuery({queryKey: queryKeys.accessibilityCategories, queryFn: accessibilityApi.categories});

// The name of a requirement: built-in ones are translated here, the ones an admin added carry their own.
export const useCategoryLabel = () => {
  const {t, i18n} = useTranslation();
  const {data} = useCategories();
  return (key: string, label?: string): string => {
    if ((ACCESSIBILITY_CATEGORIES as readonly string[]).includes(key)) {
      return t(`accessibility.categories.${key}`);
    }
    const category = data?.find(item => item.key === key);
    return label ?? (i18n.language.startsWith('vi') ? category?.labelVi : category?.labelEn) ?? key;
  };
};
