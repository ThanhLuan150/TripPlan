import {apiBody, apiStatus, connectionErrorKey, isAiError} from '@/lib/apiClient';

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
  if (isAiError(error)) {
    return {key: 'accessibility.errors.provider'};
  }
  const connection = connectionErrorKey(error);
  if (connection) {
    return {key: connection};
  }
  return {key: apiStatus(error) === 404 ? 'accessibility.errors.notFound' : 'accessibility.errors.generic'};
};
