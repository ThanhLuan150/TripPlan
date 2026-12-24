import type {FoodOverview} from '@/features/admin/food/types';
import type {AnalysisDetail, AnalysisList, Dish, MenuAnalysis} from '@/features/food/types';

export const dish = (extra: Partial<Dish> = {}): Dish => ({
  id: 'p1',
  analysisId: 'm1',
  name: 'Phở bò',
  translatedName: 'Beef pho',
  description: 'tái, nạm',
  category: 'Main',
  cookingMethod: 'Simmered',
  listedIngredients: [{name: 'beef'}],
  inferredIngredients: [{name: 'fish sauce', certainty: 'possible'}],
  uncertainties: ['Is the broth made with pork bones?'],
  price: {text: '45.000đ', amount: 45000, currency: 'VND'},
  confidence: 0.92,
  compatibility: {
    status: 'conflict',
    reasons: [
      {preference: 'vegetarian', ingredient: 'beef', source: 'menu', certainty: null},
      {preference: 'excluded', term: 'fish', ingredient: 'fish sauce', source: 'inferred', certainty: 'possible'},
      {preference: 'halal', ingredient: 'beef', source: 'menu', certainty: null, needsCertification: true},
    ],
  },
  alternatives: [{id: 'p2', name: 'Đậu hũ', translatedName: 'Tofu'}],
  savedId: null,
  ...extra,
});

export const tofu = dish({
  id: 'p2',
  name: 'Đậu hũ',
  translatedName: '',
  description: '',
  category: '',
  cookingMethod: '',
  listedIngredients: [],
  inferredIngredients: [],
  uncertainties: [],
  price: null,
  confidence: 0.4,
  compatibility: {status: 'unknown', reasons: []},
  alternatives: [],
  savedId: 's2',
});

export const analysis: MenuAnalysis = {
  id: 'm1',
  tripPlanId: null,
  status: 'completed',
  errorCode: null,
  menuLanguage: 'vi',
  dishCount: 2,
  createdAt: '2026-12-20T10:00:00.000Z',
  hasImage: true,
  imageExpiresAt: '2027-01-19T10:00:00.000Z',
};

export const detail = (extra: Partial<AnalysisDetail> = {}): AnalysisDetail => ({
  analysis,
  extractedText: 'Phở bò 45.000đ',
  preferences: {preferenceType: ['vegetarian'], excludedIngredients: []},
  dishes: [dish(), tofu],
  ...extra,
});

export const list = (extra: Partial<AnalysisList> = {}): AnalysisList => ({
  analyses: [analysis, {...analysis, id: 'm2', status: 'failed', dishCount: 0, hasImage: false}],
  page: 1,
  pages: 2,
  total: 22,
  limits: {enabled: true, maxImageMb: 5, retentionDays: 30},
  ...extra,
});

export const foodOverview: FoodOverview = {
  settings: {enabled: true, preferredModel: '', hourlyLimit: 20, dailyLimit: 60, timeoutSeconds: 60, maxImageMb: 5, retentionDays: 30, updatedAt: null, updatedBy: ''},
  bounds: {hourlyLimit: [1, 1000], dailyLimit: [1, 10000], timeoutSeconds: [10, 120], maxImageMb: [1, 10], retentionDays: [1, 365]},
  defaults: {enabled: true, preferredModel: '', hourlyLimit: 20, dailyLimit: 60, timeoutSeconds: 60, maxImageMb: 5, retentionDays: 30},
  provider: {name: 'Google Gemini', configured: true, models: ['model-a', 'model-b']},
  period: {days: 14, from: '2026-12-07T00:00:00.000Z', to: '2026-12-21T00:00:00.000Z', retentionDays: 90},
  stats: {
    activeUsers: 3,
    storedImages: 4,
    requests: {total: 12, ok: 9, unreadable: 1, failed: 1, rateLimited: 1, analyses: 8, questions: 4},
    failureRate: 0.09,
    avgLatencyMs: 4200,
  },
  daily: [{date: '2026-12-20T00:00:00.000Z', total: 12, ok: 9, failed: 2, rateLimited: 1}],
  failures: [{code: 'MENU_UNREADABLE', count: 1}],
};
