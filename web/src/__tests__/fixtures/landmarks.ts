import type {LandmarkOverview, TrustedSource} from '@/features/admin/landmarks/types';
import type {Candidate, RecognitionDetail, RecognitionHistory, SavedLandmark, Turn} from '@/features/landmarks/types';

export const candidate: Candidate = {
  id: 'c1',
  savedId: null,
  landmarkName: 'Temple of Literature',
  location: 'Hanoi, Vietnam',
  confidence: 0.92,
  confidenceLevel: 'high',
  description: 'Khue Van pavilion',
  details: {
    historicalBackground: [{text: 'Built in 1070.', sourceIds: ['w1']}],
    culturalSignificance: [],
    architecture: [],
    interestingFacts: [],
    visitorInfo: [{text: 'Dress modestly.', sourceIds: ['s1']}],
  },
  hasDetails: true,
  nearby: [{name: 'Fine Arts Museum', distanceM: 250, url: 'https://en.wikipedia.org/?curid=8'}],
  sourceReferences: [
    {id: 'w1', type: 'wikipedia', name: 'Temple article', publisher: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/T'},
    {id: 's1', type: 'curated', name: 'Heritage office', publisher: '', url: ''},
  ],
};

export const other: Candidate = {
  ...candidate,
  id: 'c2',
  landmarkName: 'One Pillar Pagoda',
  location: '',
  confidence: 0.4,
  confidenceLevel: 'low',
  description: '',
  details: {historicalBackground: [], culturalSignificance: [], architecture: [], interestingFacts: [], visitorInfo: []},
  hasDetails: false,
  nearby: [],
  sourceReferences: [],
};

export const turn: Turn = {
  id: 'q1', candidateId: 'c1', question: 'When?', answer: 'In 1070.', grounded: true, sourceIds: ['w1'], createdAt: '2026-12-20T00:00:00Z',
};

export const detail: RecognitionDetail = {
  recognition: {
    id: 'r1', tripPlanId: null, status: 'completed', errorCode: null, language: 'en',
    createdAt: '2026-12-20T00:00:00Z', hasImage: true, imageExpiresAt: '2027-01-19T00:00:00Z',
  },
  certain: true,
  candidates: [candidate, other],
  conversation: [turn, {...turn, id: 'q2', question: 'Price?', answer: '', grounded: false, sourceIds: []}],
};

export const history: RecognitionHistory = {
  recognitions: [
    {...detail.recognition, top: {landmarkName: 'Temple of Literature', location: 'Hanoi', confidence: 0.92, certain: true}},
    {...detail.recognition, id: 'r2', top: {landmarkName: 'Some Tower', location: '', confidence: 0.3, certain: false}},
    {...detail.recognition, id: 'r3', status: 'unknown', top: null},
  ],
  page: 1,
  pages: 2,
  total: 23,
  limits: {enabled: true, maxImageMb: 5, retentionDays: 30},
};

export const saved: SavedLandmark = {...candidate, id: 'v1', candidateId: 'c1', createdAt: '2026-12-20T00:00:00Z'};

const settings = {
  enabled: true, wikipediaEnabled: true, hourlyLimit: 15, dailyLimit: 50, timeoutSeconds: 60, maxImageMb: 5,
  retentionDays: 30, maxCandidates: 3, preferredModel: '', updatedAt: null, updatedBy: '',
};

export const adminOverview: LandmarkOverview = {
  settings,
  bounds: {hourlyLimit: [1, 1000], dailyLimit: [1, 10000], timeoutSeconds: [10, 120], maxImageMb: [1, 10], retentionDays: [1, 365], maxCandidates: [1, 5]},
  defaults: settings,
  provider: {name: 'Google Gemini', configured: true, models: ['model-a']},
  period: {days: 14, retentionDays: 90},
  stats: {
    activeUsers: 2, storedImages: 1,
    requests: {total: 4, ok: 2, unknown: 1, failed: 1, rateLimited: 0, analyses: 3, questions: 1},
    failureRate: 0.25, avgLatencyMs: 1500,
  },
  daily: [{date: '2026-12-20T00:00:00Z', total: 4}],
  failures: [{code: 'AI_BUSY', count: 1}],
  recentFailures: [{kind: 'analyze', status: 'failed', code: 'AI_BUSY', latencyMs: 900, createdAt: '2026-12-20T01:00:00Z'}],
};

export const adminSource: TrustedSource = {
  id: 's1', name: 'Heritage office', publisher: 'City', url: 'https://heritage.example', landmarks: ['Temple of Literature'],
  information: 'First national university.', status: 'active',
};
