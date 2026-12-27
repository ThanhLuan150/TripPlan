import {apiBody, apiStatus} from './apiClient';
import {API_URL} from './config';
import {getAccessToken} from '../store/session';

// AI-014: what went wrong, as an i18n key the person can act on.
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
  if (body.code?.startsWith('AI_')) {
    return {key: 'landmarks.errors.provider'};
  }
  if ((error as {isAxiosError?: boolean})?.isAxiosError && !apiStatus(error)) {
    return {key: 'common.networkError'};
  }
  return {key: apiStatus(error) === 404 ? 'landmarks.errors.notFound' : 'landmarks.errors.generic'};
};

// The photo is private: the request for it carries the token.
export const landmarkImageSource = (recognitionId: string) => ({
  uri: `${API_URL}/landmark-recognition/${recognitionId}/image`,
  headers: {Authorization: `Bearer ${getAccessToken()}`, 'ngrok-skip-browser-warning': '1'},
});
