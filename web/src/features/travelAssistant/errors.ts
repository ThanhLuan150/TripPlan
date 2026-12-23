import {apiBody, apiStatus, connectionErrorKey, isAiError} from '@/lib/apiClient';

export interface CopilotError {
  // i18n key of the text shown to the person
  key: string;
  // values of the text ({{minutes}})
  params?: Record<string, number>;
  // sending the same message again may work (nothing was saved)
  retryable: boolean;
}

interface Body {
  code?: string;
  retryable?: boolean;
  retryAfterSeconds?: number;
}

// What went wrong with a Copilot request, in words the person can act on. The AI errors are checked BEFORE the
// connection errors: the backend answers 503 when the assistant is switched off, which is not a database problem.
export const copilotError = (error: unknown): CopilotError => {
  const body = apiBody<Body>(error) ?? {};
  const code = body.code ?? '';
  const retryable = body.retryable === true;

  if (code === 'COPILOT_RATE_LIMITED') {
    return {
      key: 'copilot.errors.rateLimited',
      params: {minutes: Math.max(1, Math.ceil((body.retryAfterSeconds ?? 60) / 60))},
      retryable: true,
    };
  }
  if (code === 'COPILOT_DISABLED') {
    return {key: 'copilot.errors.disabled', retryable: false};
  }
  if (code === 'TRIP_ACCESS_LOST') {
    return {key: 'copilot.errors.accessLost', retryable: false};
  }
  if (code === 'AI_TIMEOUT') {
    return {key: 'copilot.errors.timeout', retryable: true};
  }
  if (isAiError(error)) {
    return {key: 'copilot.errors.provider', retryable: true};
  }
  const known: Record<string, string> = {
    CONVERSATION_FULL: 'copilot.errors.full',
    CONVERSATION_LIMIT: 'copilot.errors.limit',
    MESSAGE_TOO_LONG: 'copilot.errors.tooLong',
    INVALID_MESSAGE: 'copilot.errors.empty',
    DATE_NOT_IN_TRIP: 'copilot.errors.context',
    INVALID_REFERENCE: 'copilot.errors.context',
  };
  if (known[code]) {
    return {key: known[code], retryable: false};
  }
  const connection = connectionErrorKey(error);
  if (connection) {
    return {key: connection, retryable: true};
  }
  if (apiStatus(error) === 404) {
    return {key: 'copilot.errors.notFound', retryable: false};
  }
  const status = apiStatus(error);
  return {key: 'copilot.errors.generic', retryable: retryable || status === undefined || status >= 500};
};
