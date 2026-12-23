import {apiBody, apiStatus} from './apiClient';

// AI-008 Live Travel Copilot: helpers shared by the screen, its components and the hook.

export interface CopilotErrorInfo {
  // i18n key of the text shown to the person
  key: string;
  // values of the text ({{minutes}})
  params?: Record<string, number>;
  // sending the same message again may work (nothing was saved)
  retryable: boolean;
}

interface ErrorBody {
  code?: string;
  retryable?: boolean;
  retryAfterSeconds?: number;
}

const KNOWN: Record<string, string> = {
  CONVERSATION_FULL: 'copilot.errors.full',
  CONVERSATION_LIMIT: 'copilot.errors.limit',
  MESSAGE_TOO_LONG: 'copilot.errors.tooLong',
  INVALID_MESSAGE: 'copilot.errors.empty',
  DATE_NOT_IN_TRIP: 'copilot.errors.context',
  INVALID_REFERENCE: 'copilot.errors.context',
};

// What went wrong with a Copilot request, in words the person can act on. The AI codes are looked at BEFORE the
// connection errors: the backend answers 503 when an admin switched the assistant off, which is not a database problem.
export const copilotError = (error: unknown): CopilotErrorInfo => {
  const body = apiBody<ErrorBody>(error) ?? {};
  const code = body.code ?? '';
  const status = apiStatus(error);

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
  if (code.startsWith('AI_')) {
    return {key: 'copilot.errors.provider', retryable: true};
  }
  if (KNOWN[code]) {
    return {key: KNOWN[code], retryable: false};
  }
  // no answer at all (the network is down)
  if ((error as {isAxiosError?: boolean})?.isAxiosError && status === undefined) {
    return {key: 'common.networkError', retryable: true};
  }
  if (status === 503) {
    return {key: 'common.databaseError', retryable: true};
  }
  if (status === 404) {
    return {key: 'copilot.errors.notFound', retryable: false};
  }
  return {key: 'copilot.errors.generic', retryable: body.retryable === true || status === undefined || status >= 500};
};

const pad = (n: number) => String(n).padStart(2, '0');

// "YYYY-MM-DD" of a moment at the traveler's place (the backend reads "today" and "tomorrow" from it)
export const ymd = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

// What a question points at, as the composer keeps it
export interface PickedReference {
  type: 'day' | 'activity';
  id: string;
  // text of the chip
  label: string;
}

