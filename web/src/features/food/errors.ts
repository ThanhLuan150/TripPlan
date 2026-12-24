import {apiBody, apiStatus, connectionErrorKey, isAiError} from '@/lib/apiClient';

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

// What went wrong, in words the person can act on. AI and "switched off" answers are 503 too, so they are checked
// before the database / network errors.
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
  if (isAiError(error)) {
    return {key: 'food.errors.provider'};
  }
  const connection = connectionErrorKey(error);
  if (connection) {
    return {key: connection};
  }
  return {key: apiStatus(error) === 404 ? 'food.errors.notFound' : 'food.errors.generic'};
};
