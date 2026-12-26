import {apiBody, apiStatus, connectionErrorKey, isAiError} from '@/lib/apiClient';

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
  if (isAiError(error)) {
    return {key: 'cultural.errors.provider'};
  }
  const connection = connectionErrorKey(error);
  if (connection) {
    return {key: connection};
  }
  return {key: apiStatus(error) === 404 ? 'cultural.errors.notFound' : 'cultural.errors.generic'};
};
