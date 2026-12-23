// Admin view of the disruption assistant (AI-009): GET /admin/disruptions, PUT /admin/disruptions/settings.
// COUNTS ONLY: never a description, a trip, an analysis or who reported what.

export interface DisruptionSettings {
  enabled: boolean;
  hourlyLimit: number;
  dailyLimit: number;
  timeoutSeconds: number;
  updatedAt: string | null;
  updatedBy: string;
}

export type DisruptionSettingsInput = Partial<Pick<DisruptionSettings, 'enabled' | 'hourlyLimit' | 'dailyLimit' | 'timeoutSeconds'>>;
export type DisruptionNumberField = 'hourlyLimit' | 'dailyLimit' | 'timeoutSeconds';

export interface DisruptionOverview {
  settings: DisruptionSettings;
  bounds: Record<DisruptionNumberField, [number, number]>;
  defaults: Omit<DisruptionSettings, 'updatedAt' | 'updatedBy'>;
  provider: {name: string; configured: boolean; models: string[]};
  period: {days: number; from: string; to: string; retentionDays: number};
  stats: {
    disruptions: number;
    activeUsers: number;
    requests: {total: number; ok: number; failed: number; rateLimited: number; analysis: number; options: number};
    failureRate: number | null;
    avgLatencyMs: number | null;
  };
  categories: {category: string; count: number}[];
  statuses: {status: string; count: number}[];
  daily: {date: string; total: number; ok: number; failed: number; rateLimited: number}[];
  failures: {code: string; count: number}[];
}
