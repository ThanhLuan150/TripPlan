import type {AccessibilityOverview, AdminPlace, VerifiedSource} from '@/features/admin/accessibility/types';
import type {Assessment, Category, Comparison, PlaceDetail, PlaceSummary} from '@/features/accessibility/types';
import {BUILTIN_CATEGORIES} from '@/features/accessibility/types';

export const categories: Category[] = [
  ...BUILTIN_CATEGORIES.map((key, i) => ({key, builtin: true, labelEn: '', labelVi: '', enabled: true, order: i + 1})),
  {key: 'custom_braille', builtin: false, labelEn: 'Braille signs', labelVi: 'Biển chữ nổi', enabled: true, order: 100},
];

const ref = {id: 'd1', name: 'Cham Museum', province: 'Đà Nẵng', address: '2 Street', latitude: 16, longitude: 108};

export const places: PlaceSummary[] = [
  {...ref, features: ['wheelchair'], barriers: ['quiet'], verified: true, unverified: ['quiet']},
  {...ref, id: 'd2', name: 'Dragon Bridge', features: [], barriers: [], verified: false, unverified: []},
];

export const detail: PlaceDetail = {
  destination: ref,
  analysis: {
    features: [{key: 'wheelchair', status: 'partial', basis: 'open_data', conflict: true, evidence: ['f1', 'f9']}],
    barriers: [{key: 'custom_braille', status: 'not_met', basis: 'verified', conflict: false, evidence: ['f2']}],
    missing: [{key: 'quiet', outdated: true}],
    unverified: ['wheelchair'],
    facts: [
      {id: 'f1', category: 'wheelchair', status: 'limited', kind: 'open_data', tag: 'wheelchair=limited', distanceM: 40, date: '2026-12-01T00:00:00Z'},
      {id: 'f2', category: 'custom_braille', status: 'no', kind: 'verified', note: 'No signs', date: '2026-12-01T00:00:00Z'},
    ],
    observations: [
      {type: 'nearest_stop', value: '', distanceM: 90},
      {type: 'place_steps', value: '12'},
    ],
    openDataStatus: 'no_match',
  },
  sourceReferences: [
    {id: 'openstreetmap', kind: 'open_data', name: 'OpenStreetMap', url: 'https://www.openstreetmap.org/way/1', date: '2026-12-01T00:00:00Z'},
    {id: 's1', kind: 'verified', name: 'City office', url: '', date: '2026-12-01T00:00:00Z'},
  ],
};

export const assessment: Assessment = {
  ...detail,
  id: 'a1',
  overall: 'partial',
  confidence: 0.3,
  confidenceLevel: 'low',
  summary: 'Partly recorded.',
  requirements: [{key: 'wheelchair', status: 'partial', basis: 'open_data', conflict: false, evidence: ['f1'], explanation: 'Mapped as limited.', difficulty: 'Some areas.'}],
  custom: [{text: 'Benches', status: 'unknown', basis: null, evidence: [], explanation: ''}],
  difficulties: ['Steps at the entrance'],
  alternatives: [{...ref, id: 'd2', name: 'Dragon Bridge', met: 1, total: 1, overall: 'compatible'}],
  aiStatus: 'used',
  assessedAt: '2026-12-20T00:00:00Z',
  expiresAt: '2026-12-27T00:00:00Z',
  stale: false,
  cached: false,
};

export const emptyAssessment: Assessment = {
  ...assessment,
  id: 'a2',
  destination: {...ref, id: 'd2', name: 'Dragon Bridge'},
  overall: 'unknown',
  summary: '',
  requirements: [{key: 'wheelchair', status: 'unknown', basis: null, conflict: false, evidence: [], explanation: '', difficulty: ''}],
  custom: [],
  difficulties: [],
  alternatives: [],
  aiStatus: 'failed',
  stale: true,
  analysis: {features: [], barriers: [], missing: [], unverified: [], facts: [], observations: [], openDataStatus: 'unavailable'},
  sourceReferences: [],
};

export const comparison: Comparison = {
  assessments: [assessment, emptyAssessment],
  criteria: [
    {key: 'wheelchair', results: ['partial', 'unknown'], bases: ['open_data', null]},
    {key: 'custom:0', label: 'Benches', results: ['unknown', 'met'], bases: [null, 'ai']},
  ],
  best: 'd1',
};

export const adminOverview: AccessibilityOverview = {
  settings: {enabled: true, openDataEnabled: true, hourlyLimit: 20, dailyLimit: 60, timeoutSeconds: 60, cacheDays: 7, preferredModel: '', updatedAt: null, updatedBy: ''},
  bounds: {hourlyLimit: [1, 1000], dailyLimit: [1, 10000], timeoutSeconds: [10, 120], cacheDays: [1, 90]},
  defaults: {enabled: true, openDataEnabled: true, hourlyLimit: 20, dailyLimit: 60, timeoutSeconds: 60, cacheDays: 7, preferredModel: ''},
  provider: {name: 'Google Gemini', configured: true, models: ['model-a']},
  period: {days: 14, from: '2026-12-10T00:00:00Z', to: '2026-12-24T00:00:00Z', retentionDays: 90},
  stats: {activeUsers: 2, destinations: 3, requests: {total: 8, ok: 6, failed: 1, rateLimited: 1, openDataFailures: 1}, failureRate: 0.14, avgLatencyMs: 1500},
  daily: [{date: '2026-12-23T00:00:00Z', total: 8, ok: 6, failed: 1, rateLimited: 1}],
  failures: [{code: 'OPEN_DATA_UNAVAILABLE', count: 1}],
};

export const adminSource: VerifiedSource = {id: 's1', name: 'City office', publisher: 'City', url: 'https://example.org', validForDays: 180, status: 'active', createdAt: '2026-12-01T00:00:00Z'};

export const adminPlace: AdminPlace = {
  id: 'd1',
  name: 'Cham Museum',
  province: 'Đà Nẵng',
  address: '',
  facts: [{category: 'wheelchair', status: 'yes', note: '', sourceId: 's1', verifiedAt: '2026-12-01T00:00:00Z'}],
  openData: null,
  updatedAt: '2026-12-01T00:00:00Z',
};
