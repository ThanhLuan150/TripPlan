import {apiBody, apiStatus} from './apiClient';

// AI-012: what went wrong, as an i18n key the person can act on.
const KNOWN: Record<string, string> = {
  CULTURAL_DISABLED: 'cultural.errors.disabled',
  INVALID_DESTINATION: 'cultural.errors.invalidDestination',
  INVALID_QUESTION: 'cultural.errors.invalidQuestion',
  INVALID_DATES: 'cultural.errors.invalidDates',
  INVALID_LIST: 'cultural.errors.invalidList',
};

export const culturalError = (error: unknown): {key: string; params?: Record<string, number>} => {
  const body = apiBody<{code?: string; retryAfterSeconds?: number}>(error) ?? {};
  if (body.code === 'CULTURAL_RATE_LIMITED') {
    return {key: 'cultural.errors.rateLimited', params: {minutes: Math.max(1, Math.ceil((body.retryAfterSeconds ?? 60) / 60))}};
  }
  if (body.code && KNOWN[body.code]) {
    return {key: KNOWN[body.code]};
  }
  if (body.code?.startsWith('AI_')) {
    return {key: 'cultural.errors.provider'};
  }
  if ((error as {isAxiosError?: boolean})?.isAxiosError && !apiStatus(error)) {
    return {key: 'common.networkError'};
  }
  return {key: apiStatus(error) === 404 ? 'cultural.errors.notFound' : 'cultural.errors.generic'};
};

export const toList = (value: string) =>
  value
    .split(',')
    .map(item => item.trim())
    .filter(Boolean);

// local calendar day, yyyy-mm-dd
export const dayOf = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
