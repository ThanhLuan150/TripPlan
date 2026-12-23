import {apiBody, apiStatus, connectionErrorKey, isAiError} from '@/lib/apiClient';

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

// What went wrong, in words the person can act on. AI and "switched off" answers are 503 too, so they are checked
// before the database / network errors.
export const disruptionError = (error: unknown): DisruptionError => {
  const body = apiBody<{code?: string; retryAfterSeconds?: number}>(error) ?? {};
  if (body.code === 'DISRUPTION_RATE_LIMITED') {
    return {key: 'disruption.errors.rateLimited', params: {minutes: Math.max(1, Math.ceil((body.retryAfterSeconds ?? 60) / 60))}};
  }
  if (body.code && KNOWN[body.code]) {
    return {key: KNOWN[body.code]};
  }
  if (isAiError(error)) {
    return {key: 'disruption.errors.provider'};
  }
  const connection = connectionErrorKey(error);
  if (connection) {
    return {key: connection};
  }
  return {key: apiStatus(error) === 404 ? 'disruption.errors.notFound' : 'disruption.errors.generic'};
};
