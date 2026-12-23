// AI-008 Live Travel Copilot: what the backend (routes/travelAssistantRoutes.js) sends.

export interface CopilotTripSummary {
  id: string;
  name: string;
  location: string;
}

export interface CopilotConversation {
  id: string;
  tripPlanId: string;
  title: string;
  // the day the questions are about ("YYYY-MM-DD"), null = the whole trip
  selectedDate: string | null;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
  // false when the person can no longer open the trip: then `trip` is null and the chat cannot be continued
  tripAccessible: boolean;
  trip: CopilotTripSummary | null;
}

// An item of the itinerary the answer (or the question) points at. The ids are the real ones of the trip.
export interface CopilotReference {
  type: 'day' | 'activity';
  id: string;
  ref: string;
  day: number;
  date: string | null;
  label: string;
  // activities only: the day they belong to and where they are
  dayId?: string;
  destination?: string | null;
}

export interface CopilotRecommendation {
  title: string;
  // why it fits this traveler
  why: string;
  ref: CopilotReference | null;
  // a fallback option
  alternative: boolean;
}

// What the AI was given. These are VERIFIED: they come from the trip, the traveler or a provider.
export interface CopilotSource {
  type: 'itinerary' | 'preferences' | 'weather';
  label?: string;
  provider?: string;
}

export interface CopilotMessageMetadata {
  inputType?: string;
  date?: string | null;
  // user messages: what the traveler pointed at
  references?: CopilotReference[];
  // assistant messages
  structured?: boolean;
  grounded?: boolean;
  sources?: CopilotSource[];
  recommendations?: CopilotRecommendation[];
  // what the AI itself assumed: NOT verified
  assumptions?: string[];
  context?: {days?: number; activities?: number; truncated?: boolean; historyMessages?: number};
}

export interface CopilotMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  metadata: CopilotMessageMetadata;
  createdAt: string;
}

export interface CopilotItineraryDay {
  id: string;
  number: number;
  date: string | null;
  title: string;
  activities: {id: string; name: string; location: string | null}[];
}

// GET /travel-assistant/trips/:id/context: the trip and what a message can point at
export interface CopilotTripContext {
  trip: {id: string; name: string; location: string; startDate: string | null; endDate: string | null};
  role: 'owner' | 'edit' | 'view';
  itinerary: {days: CopilotItineraryDay[]; omittedDays: number};
}

export interface CopilotSendInput {
  message: string;
  // a day of the trip, null = the whole trip, undefined = keep the conversation's day
  date?: string | null;
  // today at the traveler's place ("YYYY-MM-DD"), so "tomorrow" means what they mean
  today?: string;
  references?: {type: 'day' | 'activity'; id: string}[];
}

export interface CopilotExchange {
  conversation: CopilotConversation;
  userMessage: CopilotMessage;
  assistantMessage: CopilotMessage;
}

// longest message the backend accepts
export const COPILOT_MAX_MESSAGE = 1000;
// most items one question may point at
export const COPILOT_MAX_REFERENCES = 5;
// longest conversation name
export const COPILOT_MAX_TITLE = 120;
