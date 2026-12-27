import {apiBody, apiStatus, connectionErrorKey, isAiError} from '@/lib/apiClient';

const KNOWN: Record<string, string> = {
  LANGUAGE_COACH_DISABLED: 'languageCoach.errors.disabled',
  INVALID_MESSAGE: 'languageCoach.errors.invalidMessage',
  INVALID_TARGET_LANGUAGE: 'languageCoach.errors.invalidLanguage',
  SAME_LANGUAGE: 'languageCoach.errors.sameLanguage',
  INVALID_LEVEL: 'languageCoach.errors.invalidLevel',
  SESSION_COMPLETED: 'languageCoach.errors.completed',
  SESSION_FULL: 'languageCoach.errors.full',
  SESSION_BUSY: 'languageCoach.errors.busy',
  SCENARIO_UNAVAILABLE: 'languageCoach.errors.scenarioUnavailable',
  NOTHING_TO_COMPLETE: 'languageCoach.errors.nothingToComplete',
};

export const languageError = (error: unknown): {key: string; params?: Record<string, number>} => {
  const body = apiBody<{code?: string; retryAfterSeconds?: number}>(error) ?? {};
  if (body.code === 'LANGUAGE_RATE_LIMITED') {
    return {key: 'languageCoach.errors.rateLimited', params: {minutes: Math.max(1, Math.ceil((body.retryAfterSeconds ?? 60) / 60))}};
  }
  if (body.code && KNOWN[body.code]) {
    return {key: KNOWN[body.code]};
  }
  if (isAiError(error)) {
    return {key: 'languageCoach.errors.provider'};
  }
  const connection = connectionErrorKey(error);
  if (connection) {
    return {key: connection};
  }
  return {key: apiStatus(error) === 404 ? 'languageCoach.errors.notFound' : 'languageCoach.errors.generic'};
};
