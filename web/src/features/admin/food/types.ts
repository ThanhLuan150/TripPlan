// Admin view of the food & menu intelligence (AI-010): GET /admin/food-intelligence, PUT /admin/food-intelligence/settings.
// COUNTS ONLY: never a photo, a dish, a preference or who asked what.
export type FoodNumberField = 'hourlyLimit' | 'dailyLimit' | 'timeoutSeconds' | 'maxImageMb' | 'retentionDays';

export type FoodSettings = Record<FoodNumberField, number> & {
  enabled: boolean;
  preferredModel: string;
  updatedAt: string | null;
  updatedBy: string;
};

export type FoodSettingsInput = Partial<Omit<FoodSettings, 'updatedAt' | 'updatedBy'>>;

export interface FoodOverview {
  settings: FoodSettings;
  bounds: Record<FoodNumberField, [number, number]>;
  defaults: Omit<FoodSettings, 'updatedAt' | 'updatedBy'>;
  provider: {name: string; configured: boolean; models: string[]};
  period: {days: number; from: string; to: string; retentionDays: number};
  stats: {
    activeUsers: number;
    storedImages: number;
    requests: {total: number; ok: number; unreadable: number; failed: number; rateLimited: number; analyses: number; questions: number};
    failureRate: number | null;
    avgLatencyMs: number | null;
  };
  daily: {date: string; total: number; ok: number; failed: number; rateLimited: number}[];
  failures: {code: string; count: number}[];
}
