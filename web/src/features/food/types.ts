// AI-010 AI Food & Menu Intelligence.
export const PREFERENCE_TYPES = ['vegetarian', 'vegan', 'halal', 'gluten_free', 'dairy_free'] as const;
export type PreferenceType = (typeof PREFERENCE_TYPES)[number];

export interface FoodPreferences {
  preferenceType: PreferenceType[];
  excludedIngredients: string[];
  updatedAt?: string | null;
}

// "no_conflict_found" is not a guarantee: the app never says a dish is safe.
export type CompatibilityStatus = 'conflict' | 'possible_conflict' | 'unknown' | 'no_conflict_found' | 'not_checked';

export interface CompatibilityReason {
  preference: PreferenceType | 'excluded';
  term?: string;
  ingredient: string;
  // "menu": printed on the menu; "inferred": the AI's estimate
  source: 'menu' | 'inferred';
  certainty: 'likely' | 'possible' | null;
  needsCertification?: boolean;
}

export interface Ingredient {
  name: string;
  certainty?: 'likely' | 'possible';
}

export interface DishInfo {
  name: string;
  translatedName: string;
  description: string;
  category: string;
  cookingMethod: string;
  listedIngredients: Ingredient[];
  inferredIngredients: Ingredient[];
  uncertainties: string[];
  price: {text: string; amount?: number; currency?: string} | null;
  confidence: number;
  compatibility: {status: CompatibilityStatus; reasons: CompatibilityReason[]};
}

export interface Dish extends DishInfo {
  id: string;
  analysisId: string;
  alternatives: {id: string; name: string; translatedName: string}[];
  savedId: string | null;
}

export interface SavedDish extends DishInfo {
  id: string;
  dishId: string;
  createdAt: string;
}

export interface MenuAnalysis {
  id: string;
  tripPlanId: string | null;
  status: 'processing' | 'completed' | 'failed';
  errorCode: string | null;
  menuLanguage: string;
  dishCount: number;
  createdAt: string;
  hasImage: boolean;
  imageExpiresAt: string | null;
}

export interface AnalysisList {
  analyses: MenuAnalysis[];
  page: number;
  pages: number;
  total: number;
  limits: {enabled: boolean; maxImageMb: number; retentionDays: number};
}

export interface AnalysisDetail {
  analysis: MenuAnalysis;
  extractedText: string;
  preferences: FoodPreferences;
  dishes: Dish[];
}

export interface DishQuestion {
  question: string;
  answer: string;
  createdAt: string;
}

export interface DishDetail {
  dish: Dish;
  questions: DishQuestion[];
}

// how far each side of the photo is cut off, in percent
export interface Crop {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
