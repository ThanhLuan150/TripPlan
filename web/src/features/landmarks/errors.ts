import {apiBody, apiStatus, connectionErrorKey, isAiError} from '@/lib/apiClient';

export interface LandmarkError {
  key: string;
  params?: Record<string, number>;
}

const KNOWN: Record<string, string> = {
  LANDMARK_DISABLED: 'landmarks.errors.disabled',
  IMAGE_TYPE: 'landmarks.errors.imageType',
  IMAGE_MISSING: 'landmarks.errors.imageMissing',
  AI_TIMEOUT: 'landmarks.errors.timeout',
  COLLECTION_FULL: 'landmarks.errors.collectionFull',
};

// What went wrong, in words the person can act on. AI and "switched off" answers are 503 too, so they are checked
// before the database / network errors.
export const landmarkError = (error: unknown): LandmarkError => {
  const body = apiBody<{code?: string; retryAfterSeconds?: number; maxImageMb?: number}>(error) ?? {};
  if (body.code === 'LANDMARK_RATE_LIMITED') {
    return {key: 'landmarks.errors.rateLimited', params: {minutes: Math.max(1, Math.ceil((body.retryAfterSeconds ?? 60) / 60))}};
  }
  if (body.code === 'IMAGE_TOO_LARGE') {
    return {key: 'landmarks.errors.imageTooLarge', params: {max: body.maxImageMb ?? 5}};
  }
  if (body.code && KNOWN[body.code]) {
    return {key: KNOWN[body.code]};
  }
  if (isAiError(error)) {
    return {key: 'landmarks.errors.provider'};
  }
  const connection = connectionErrorKey(error);
  if (connection) {
    return {key: connection};
  }
  return {key: apiStatus(error) === 404 ? 'landmarks.errors.notFound' : 'landmarks.errors.generic'};
};
