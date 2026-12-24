import {apiBody, apiStatus} from './apiClient';
import {API_URL} from './config';
import {getAccessToken} from '../store/session';

// AI-010: what went wrong, as an i18n key the person can act on.
export interface FoodError {
  key: string;
  params?: Record<string, number>;
}

const KNOWN: Record<string, string> = {
  FOOD_DISABLED: 'food.errors.disabled',
  MENU_UNREADABLE: 'food.errors.unreadable',
  IMAGE_TYPE: 'food.errors.imageType',
  IMAGE_MISSING: 'food.errors.imageMissing',
  AI_TIMEOUT: 'food.errors.timeout',
  COLLECTION_FULL: 'food.errors.collectionFull',
};

export const foodError = (error: unknown): FoodError => {
  const body = apiBody<{code?: string; retryAfterSeconds?: number; maxImageMb?: number}>(error) ?? {};
  if (body.code === 'FOOD_RATE_LIMITED') {
    return {key: 'food.errors.rateLimited', params: {minutes: Math.max(1, Math.ceil((body.retryAfterSeconds ?? 60) / 60))}};
  }
  if (body.code === 'IMAGE_TOO_LARGE') {
    return {key: 'food.errors.imageTooLarge', params: {max: body.maxImageMb ?? 5}};
  }
  if (body.code && KNOWN[body.code]) {
    return {key: KNOWN[body.code]};
  }
  if (body.code?.startsWith('AI_')) {
    return {key: 'food.errors.provider'};
  }
  if ((error as {isAxiosError?: boolean})?.isAxiosError && !apiStatus(error)) {
    return {key: 'common.networkError'};
  }
  return {key: apiStatus(error) === 404 ? 'food.errors.notFound' : 'food.errors.generic'};
};

// The menu photo is private: the request for it carries the token.
export const menuImageSource = (analysisId: string) => ({
  uri: `${API_URL}/food-intelligence/analyses/${analysisId}/image`,
  headers: {Authorization: `Bearer ${getAccessToken()}`, 'ngrok-skip-browser-warning': '1'},
});
