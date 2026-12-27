import {apiBody, apiStatus} from './apiClient';

// AI-013: what went wrong, as an i18n key the person can act on.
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

export const languageCoachError = (error: unknown): {key: string; params?: Record<string, number>} => {
  const body = apiBody<{code?: string; retryAfterSeconds?: number}>(error) ?? {};
  if (body.code === 'LANGUAGE_RATE_LIMITED') {
    return {key: 'languageCoach.errors.rateLimited', params: {minutes: Math.max(1, Math.ceil((body.retryAfterSeconds ?? 60) / 60))}};
  }
  if (body.code && KNOWN[body.code]) {
    return {key: KNOWN[body.code]};
  }
  if (body.code?.startsWith('AI_')) {
    return {key: 'languageCoach.errors.provider'};
  }
  if ((error as {isAxiosError?: boolean})?.isAxiosError && !apiStatus(error)) {
    return {key: 'common.networkError'};
  }
  return {key: apiStatus(error) === 404 ? 'languageCoach.errors.notFound' : 'languageCoach.errors.generic'};
};
