// Admin view of the Live Travel Copilot (AI-008): GET /admin/travel-assistant, PUT /admin/travel-assistant/settings.
// COUNTS ONLY: the backend never sends a conversation, a title, a question, an answer or a trip.

export interface TravelAssistantSettings {
  enabled: boolean;
  // requests a person may send per hour / per day
  hourlyLimit: number;
  dailyLimit: number;
  // how long the AI provider is given to answer
  timeoutSeconds: number;
  // a model of the server's own list tried first; "" = the server's main one
  preferredModel: string;
  updatedAt: string | null;
  updatedBy: string;
}

export type TravelAssistantSettingsInput = Partial<
  Pick<TravelAssistantSettings, 'enabled' | 'hourlyLimit' | 'dailyLimit' | 'timeoutSeconds' | 'preferredModel'>
>;

export type TravelAssistantBounds = Record<'hourlyLimit' | 'dailyLimit' | 'timeoutSeconds', [number, number]>;

export interface TravelAssistantOverview {
  settings: TravelAssistantSettings;
  bounds: TravelAssistantBounds;
  defaults: Omit<TravelAssistantSettings, 'updatedAt' | 'updatedBy'>;
  // how the AI is reached; never its key
  provider: {name: string; configured: boolean; models: string[]};
  period: {days: number; from: string; to: string; retentionDays: number};
  stats: {
    conversations: number;
    messages: number;
    activeUsers: number;
    requests: {total: number; ok: number; failed: number; rateLimited: number};
    // 0..1, null while nothing reached the provider
    failureRate: number | null;
    avgLatencyMs: number | null;
  };
  daily: {date: string; total: number; ok: number; failed: number; rateLimited: number}[];
  failures: {code: string; count: number}[];
  topUsers: {id: string; name: string; requests: number}[];
}

export const TRAVEL_ASSISTANT_PERIODS = [7, 14, 30] as const;
