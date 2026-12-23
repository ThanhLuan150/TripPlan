import type {DisruptionDetail, RecoverySuggestion} from '@/features/disruption/types';
import type {DisruptionOverview} from '@/features/admin/disruptions/types';

export const day = (after: {id: string; name: string; change: 'moved_in' | 'replaced' | null}[]) => ({
  dayId: 'd1',
  number: 1,
  date: '2026-12-20',
  title: 'Ngày 1',
  before: [{id: 'a1', name: 'Hồ Xuân Hương'}, {id: 'a2', name: 'Chợ đêm'}],
  after,
});

export const suggestion = (over: Partial<RecoverySuggestion> = {}): RecoverySuggestion => ({
  id: 's1',
  scenario: 'skip',
  title: 'Bỏ chợ đêm',
  impactSummary: 'Buổi tối nhẹ hơn',
  proposedChanges: [{type: 'skip', name: 'Chợ đêm', day: 1}],
  timeImpactMinutes: -60,
  additionalCost: null,
  pros: ['Đỡ vội'],
  cons: ['Không đi chợ'],
  verify: ['Giờ đóng cửa'],
  status: 'proposed',
  stale: false,
  applicable: true,
  preview: [day([{id: 'a1', name: 'Hồ Xuân Hương', change: null}])],
  ...over,
});

export const analysis = {
  summary: 'Chuyến bay trễ ảnh hưởng buổi tối.',
  affected: [{activityId: 'a2', day: 1, name: 'Chợ đêm', impact: 'blocked' as const, explanation: 'Đến muộn', completed: false}],
  subsequent: [{activityId: 'a3', day: 1, name: 'Cà phê khuya'}],
  dependencies: [{from: 'Hồ Xuân Hương', to: 'Chợ đêm', reason: 'đi bộ'}],
  conflicts: ['Lịch dày'],
  remainingTime: 'Còn 2 ngày',
  remainingDays: 3,
  verify: ['Giờ bay'],
};

export const detail = (over: Partial<DisruptionDetail> = {}, disruption: Partial<DisruptionDetail['disruption']> = {}): DisruptionDetail => ({
  disruption: {
    id: 'x1',
    tripPlanId: 't1',
    reportedBy: 'An',
    category: 'flight',
    customCategory: '',
    description: 'Chuyến bay trễ 4 tiếng',
    affectedActivityIds: ['a2'],
    date: '2026-12-20',
    expectedDelayMinutes: 240,
    attachments: [],
    status: 'reported',
    analysis: null,
    createdAt: '2026-12-20T08:00:00.000Z',
    ...disruption,
  },
  suggestions: [],
  history: [],
  canEdit: true,
  ...over,
});

export const disruptionOverview: DisruptionOverview = {
  settings: {enabled: true, hourlyLimit: 10, dailyLimit: 40, timeoutSeconds: 40, updatedAt: null, updatedBy: ''},
  bounds: {hourlyLimit: [1, 1000], dailyLimit: [1, 10000], timeoutSeconds: [5, 90]},
  defaults: {enabled: true, hourlyLimit: 10, dailyLimit: 40, timeoutSeconds: 40},
  provider: {name: 'Google Gemini', configured: true, models: ['model-a']},
  period: {days: 14, from: '2026-12-07T00:00:00.000Z', to: '2026-12-21T00:00:00.000Z', retentionDays: 90},
  stats: {
    disruptions: 12,
    activeUsers: 5,
    requests: {total: 30, ok: 24, failed: 4, rateLimited: 2, analysis: 18, options: 12},
    failureRate: 0.143,
    avgLatencyMs: 4200,
  },
  categories: [{category: 'flight', count: 7}, {category: 'personal', count: 5}],
  statuses: [{status: 'applied', count: 3}],
  daily: [{date: '2026-12-20T00:00:00.000Z', total: 30, ok: 24, failed: 4, rateLimited: 2}],
  failures: [{code: 'AI_TIMEOUT', count: 4}],
};
