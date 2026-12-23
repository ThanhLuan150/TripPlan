import type {
  CopilotConversation,
  CopilotExchange,
  CopilotMessage,
  CopilotReference,
  CopilotTripContext,
} from '../../src/api';

// Data of the Live Travel Copilot tests (AI-008): one trip with two days, a conversation about it, and the answer
// of the assistant with every kind of content (verified references, recommendations, assumptions).

export const tripContext: CopilotTripContext = {
  trip: {id: 't1', name: 'Đà Lạt 3 ngày', location: 'Lâm Đồng', startDate: '2026-12-20', endDate: '2026-12-22'},
  role: 'owner',
  itinerary: {
    days: [
      {
        id: 'd1',
        number: 1,
        date: '2026-12-20',
        title: 'Trung tâm',
        activities: [
          {id: 'a1', name: 'Hồ Xuân Hương', location: 'Phường 1'},
          {id: 'a2', name: 'Chợ đêm Đà Lạt', location: null},
        ],
      },
      {
        id: 'd2',
        number: 2,
        date: '2026-12-21',
        title: 'Thác',
        activities: [{id: 'a3', name: 'Thác Datanla', location: 'Đèo Prenn'}],
      },
    ],
    omittedDays: 0,
  },
};

export const dayReference: CopilotReference = {
  type: 'day',
  id: 'd1',
  ref: 'D1',
  day: 1,
  date: '2026-12-20',
  label: 'Trung tâm',
};
export const lakeReference: CopilotReference = {
  type: 'activity',
  id: 'a1',
  ref: 'D1.A1',
  dayId: 'd1',
  day: 1,
  date: '2026-12-20',
  label: 'Hồ Xuân Hương',
  destination: 'Phường 1',
};
export const marketReference: CopilotReference = {
  type: 'activity',
  id: 'a2',
  ref: 'D1.A2',
  dayId: 'd1',
  day: 1,
  date: '2026-12-20',
  label: 'Chợ đêm Đà Lạt',
  destination: null,
};

export const conversation = (over: Partial<CopilotConversation> = {}): CopilotConversation => ({
  id: 'c1',
  tripPlanId: 't1',
  title: 'Tối nay làm gì?',
  selectedDate: null,
  messageCount: 2,
  createdAt: '2026-12-20T10:00:00.000Z',
  updatedAt: '2026-12-20T10:05:00.000Z',
  tripAccessible: true,
  trip: {id: 't1', name: 'Đà Lạt 3 ngày', location: 'Lâm Đồng'},
  ...over,
});

export const userMessage = (over: Partial<CopilotMessage> = {}): CopilotMessage => ({
  id: 'm1',
  role: 'user',
  content: 'Tối nay làm gì?',
  metadata: {date: '2026-12-20', references: [marketReference]},
  createdAt: '2026-12-20T10:00:00.000Z',
  ...over,
});

// a full answer: recommendation + alternative, verified references and sources, assumptions
export const assistantMessage = (over: Partial<CopilotMessage> = {}): CopilotMessage => ({
  id: 'm2',
  role: 'assistant',
  content: 'Bạn nên đi dạo Hồ Xuân Hương trước khi trời tối.',
  metadata: {
    date: '2026-12-20',
    structured: true,
    grounded: true,
    sources: [
      {type: 'itinerary', label: 'Đà Lạt 3 ngày'},
      {type: 'preferences'},
      {type: 'weather', provider: 'Open-Meteo'},
    ],
    references: [dayReference, lakeReference],
    recommendations: [
      {title: 'Dạo hồ Xuân Hương', why: 'Nằm ngay trong ngày 1 của bạn', ref: lakeReference, alternative: false},
      {title: 'Cà phê gần chợ', why: 'Phương án nếu trời mưa', ref: null, alternative: true},
    ],
    assumptions: ['Chợ đêm mở đến khuya'],
    context: {days: 2, activities: 3, truncated: false, historyMessages: 0},
  },
  createdAt: '2026-12-20T10:00:01.000Z',
  ...over,
});

export const exchange = (over: Partial<CopilotExchange> = {}): CopilotExchange => ({
  conversation: conversation(),
  userMessage: userMessage(),
  assistantMessage: assistantMessage(),
  ...over,
});

// what an axios error of the backend looks like
export const httpError = (status: number | undefined, data: object = {}) => ({
  isAxiosError: true,
  response: status === undefined ? undefined : {status, data},
});
