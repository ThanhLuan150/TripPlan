import {apiBody, apiStatus} from './apiClient';

// AI-009: what went wrong with a disruption request, as an i18n key the person can act on.
export interface DisruptionError {
  key: string;
  params?: Record<string, number>;
}

const KNOWN: Record<string, string> = {
  DISRUPTION_DISABLED: 'disruption.errors.disabled',
  AI_TIMEOUT: 'disruption.errors.timeout',
  ITINERARY_CHANGED: 'disruption.errors.changed',
  ALREADY_APPLIED: 'disruption.errors.alreadyApplied',
  UNDO_CONFLICT: 'disruption.errors.undoConflict',
  VIEW_ONLY: 'disruption.errors.viewOnly',
};

export const disruptionError = (error: unknown): DisruptionError => {
  const body = apiBody<{code?: string; retryAfterSeconds?: number}>(error) ?? {};
  if (body.code === 'DISRUPTION_RATE_LIMITED') {
    return {key: 'disruption.errors.rateLimited', params: {minutes: Math.max(1, Math.ceil((body.retryAfterSeconds ?? 60) / 60))}};
  }
  if (body.code && KNOWN[body.code]) {
    return {key: KNOWN[body.code]};
  }
  if (body.code?.startsWith('AI_')) {
    return {key: 'disruption.errors.provider'};
  }
  if ((error as {isAxiosError?: boolean})?.isAxiosError && !apiStatus(error)) {
    return {key: 'common.networkError'};
  }
  return {key: apiStatus(error) === 404 ? 'disruption.errors.notFound' : 'disruption.errors.generic'};
};
