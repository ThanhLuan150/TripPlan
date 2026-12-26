// AI-012 test data, shared by the unit tests and the Cypress runs.
import type {AdminContent, AdminGuide, ApprovedSource, CulturalOverview} from '@/features/admin/cultural/types';
import type {Answer, CulturalItem, Guide, GuideHead, Options, TripContext} from '@/features/cultural/types';

export const options: Options = {
  categories: ['greetings', 'dress'],
  scenarios: ['market'],
  countries: [
    {code: 'TH', name: 'Thailand'},
    {code: 'VN', name: 'Vietnam'},
  ],
  languages: [
    {code: 'en', name: 'English'},
    {code: 'ja', name: '日本語'},
    {code: 'vi', name: 'Tiếng Việt'},
  ],
};

export const tripContext: TripContext = {
  tripPlanId: 't1',
  destination: 'Đà Nẵng',
  startDate: '2027-01-05',
  endDate: '2027-01-08',
  pointsOfInterest: ['Linh Ung Pagoda', 'Han Market'],
};

const law: CulturalItem = {text: 'Cover shoulders in temples.', type: 'law', basis: 'official', sourceIds: ['s1'], verifyLocally: false};
const tip: CulturalItem = {text: 'Bargain politely.', type: 'recommendation', basis: 'ai', sourceIds: [], verifyLocally: true};

export const source = {id: 's1', name: 'Tourism office', publisher: 'City', url: 'https://example.org', kind: 'official' as const};

export const guideHead: GuideHead = {
  id: 'g1',
  destinationName: 'Hue',
  countryCode: 'VN',
  language: 'en',
  startDate: '',
  endDate: '',
  saved: true,
  generatedAt: '2026-12-20T10:00:00.000Z',
  stale: false,
};

export const guide: Guide = {
  ...guideHead,
  saved: false,
  activities: [],
  pointsOfInterest: [],
  content: {
    overview: 'Calm and polite.',
    categories: [{key: 'dress', items: [law]}],
    scenarios: [{key: 'market', items: [tip]}],
    mistakes: [{...tip, text: 'Shouting.'}],
    personal: [{...tip, text: 'Pack a scarf.'}],
  },
  sourceReferences: [source, {...source, id: 's2', name: 'Guidebook', publisher: '', url: '', kind: 'reputable' as 'official'}],
};

export const answer: Answer = {
  id: 'q1',
  question: 'Is tipping expected here?',
  answer: 'Tipping is optional.',
  items: [tip],
  verifyLocally: true,
  sourceReferences: [],
  destinationName: 'Hue',
  createdAt: '2026-12-20T10:00:00.000Z',
};

export const adminOverview: CulturalOverview = {
  settings: {
    enabled: true, showUnsourced: true, blockedTerms: ['bad word'], preferredModel: '', hourlyLimit: 20, dailyLimit: 60,
    timeoutSeconds: 60, cacheDays: 30, updatedAt: null, updatedBy: '',
  },
  bounds: {hourlyLimit: [1, 1000], dailyLimit: [1, 10000], timeoutSeconds: [10, 120], cacheDays: [1, 365]},
  defaults: {hourlyLimit: 20, dailyLimit: 60, timeoutSeconds: 60, cacheDays: 30},
  provider: {name: 'Google Gemini', configured: true, models: ['model-a']},
  period: {days: 14, retentionDays: 90},
  stats: {
    activeUsers: 2, guides: 3, savedGuides: 1, hiddenGuides: 0, flaggedGuides: 1, questions: 4, flaggedAnswers: 1,
    requests: {total: 8, ok: 6, failed: 1, rateLimited: 1, guides: 3, questions: 5},
    failureRate: 0.14, avgLatencyMs: 2100,
  },
  daily: [{date: '2026-12-20T00:00:00.000Z', total: 8, ok: 6, failed: 1, rateLimited: 1}],
  failures: [{code: 'AI_BUSY', count: 1}],
};

export const adminSource: ApprovedSource = {...source, countryCode: 'VN', categories: ['dress'], information: 'Cover shoulders.', status: 'active'};

export const adminContent: AdminContent = {
  guides: [
    {id: 'g1', destinationName: 'Hue', countryCode: 'VN', language: 'en', status: 'visible', flags: ['law_downgraded'], saved: true, generatedAt: '2026-12-20T10:00:00.000Z'},
    {id: 'g2', destinationName: 'Sapa', countryCode: 'VN', language: 'vi', status: 'hidden', flags: [], saved: false, generatedAt: '2026-12-20T10:00:00.000Z'},
  ],
  answers: [{id: 'q1', destinationName: 'Hoi An', flags: ['stereotype_removed'], createdAt: '2026-12-20T10:00:00.000Z', answer: 'Be kind.'}],
};

export const adminGuide: AdminGuide = {...adminContent.guides[0], content: guide.content};
