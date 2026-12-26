import type {AdminScenario, CoachOverview} from '@/features/admin/language/types';
import type {Catalogue, Progress, Session, SessionHead} from '@/features/language/types';

export const catalogue: Catalogue = {
  enabled: true,
  scenarios: [
    {id: 'sc1', name: 'Hotel check-in', description: 'Arrive at a hotel.', category: 'hotel', difficulty: 'beginner', supportedLanguages: ['en', 'ja']},
    {id: 'sc2', name: 'Emergency', description: 'Ask for help.', category: 'emergency', difficulty: 'intermediate', supportedLanguages: ['ja']},
  ],
  targetLanguages: [{code: 'en', name: 'English'}, {code: 'ja', name: '日本語'}],
  sourceLanguages: [{code: 'vi', name: 'Tiếng Việt'}, {code: 'en', name: 'English'}],
  levels: ['beginner', 'intermediate', 'advanced'],
  limits: {maxMessage: 500, maxTurns: 20},
};

export const head: SessionHead = {
  id: 's1', scenarioId: 'sc1', scenarioName: 'Hotel check-in', category: 'hotel', sourceLanguage: 'vi', targetLanguage: 'en',
  proficiencyLevel: 'beginner', status: 'active', turnCount: 1, startedAt: '2026-12-20T10:00:00.000Z', completedAt: null,
};

export const session: Session = {
  ...head,
  maxTurns: 20,
  vocabulary: [{term: 'booking', meaning: 'đặt phòng', example: 'I have a booking.'}],
  messages: [
    {id: 'm1', role: 'assistant', content: 'Welcome! Your name?', translation: 'Chào mừng!', hint: 'My name is An.', feedback: null, createdAt: ''},
    {
      id: 'm2', role: 'user', content: 'I has booking.', translation: '', hint: '', createdAt: '',
      feedback: {
        comment: 'Good try.',
        grammar: [{original: 'I has', correction: 'I have', explanation: 'Use have with I.'}],
        natural: ['I have a reservation.'],
        alternatives: ['There is a booking for An.'],
        vocabulary: [{term: 'reservation', meaning: 'đặt chỗ', example: ''}],
        pronunciation: [{term: 'reservation', guide: 're-zer-VAY-shun'}],
      },
    },
    {id: 'm3', role: 'assistant', content: 'How many nights?', translation: '', hint: 'Two nights.', feedback: null, createdAt: ''},
  ],
};

export const progress: Progress = {
  completedSessions: 2,
  practiceDays: 1,
  streak: 1,
  scenarios: [{scenarioId: 'sc1', name: 'Hotel check-in', category: 'hotel', count: 2, lastAt: '2026-12-20T10:00:00.000Z'}],
  calendar: [{date: '2026-12-19', answers: 0}, {date: '2026-12-20', answers: 3}],
  vocabulary: [{term: 'booking', meaning: 'đặt phòng', example: '', language: 'en'}],
};

export const coachOverview: CoachOverview = {
  settings: {
    enabled: true, hourlyLimit: 60, dailyLimit: 200, timeoutSeconds: 60, maxTurns: 20, preferredModel: '',
    targetLanguages: ['en', 'ja'],
    levels: [
      {key: 'beginner', enabled: true, instruction: 'Short sentences.'},
      {key: 'intermediate', enabled: true, instruction: 'Everyday sentences.'},
      {key: 'advanced', enabled: true, instruction: 'Native speed.'},
    ],
    updatedAt: null, updatedBy: '',
  },
  bounds: {hourlyLimit: [1, 1000], dailyLimit: [1, 10000], timeoutSeconds: [10, 120], maxTurns: [3, 50]},
  languages: [{code: 'en', name: 'English'}, {code: 'ja', name: 'Japanese'}, {code: 'fr', name: 'French'}],
  categories: ['hotel', 'social'],
  provider: {name: 'Google Gemini', configured: true, models: ['model-a']},
  period: {days: 14, retentionDays: 90},
  stats: {
    activeUsers: 2, sessions: 5, completedSessions: 3, answers: 12,
    requests: {total: 20, ok: 18, failed: 1, rateLimited: 1, starts: 5, replies: 15},
    failureRate: 0.053, avgLatencyMs: 2100,
  },
  daily: [{date: '2026-12-20T00:00:00.000Z', total: 20, ok: 18, failed: 1, rateLimited: 1}],
  failures: [{code: 'AI_BUSY', count: 1}],
};

export const adminScenarios: AdminScenario[] = [
  {
    id: 'sc1', builtIn: true, isActive: true, sessions: 4, completed: 3, name: 'Hotel check-in', nameVi: 'Nhận phòng', description: 'Arrive.',
    descriptionVi: 'Đến nơi.', category: 'hotel', difficulty: 'beginner', supportedLanguages: [], promptTemplate: 'You are a hotel receptionist today.',
  },
  {
    id: 'sc2', builtIn: false, isActive: false, sessions: 0, completed: 0, name: 'Pharmacy', nameVi: '', description: '',
    descriptionVi: '', category: 'social', difficulty: 'advanced', supportedLanguages: ['ja'], promptTemplate: 'You are a pharmacist helping someone.',
  },
];
