export type LandmarkNumberField = 'hourlyLimit' | 'dailyLimit' | 'timeoutSeconds' | 'maxImageMb' | 'retentionDays' | 'maxCandidates';

export type LandmarkSettings = Record<LandmarkNumberField, number> & {
  enabled: boolean;
  wikipediaEnabled: boolean;
  preferredModel: string;
  updatedAt: string | null;
  updatedBy: string;
};

export type LandmarkSettingsInput = Partial<Omit<LandmarkSettings, 'updatedAt' | 'updatedBy'>>;

export interface LandmarkOverview {
  settings: LandmarkSettings;
  bounds: Record<LandmarkNumberField, [number, number]>;
  defaults: LandmarkSettings;
  provider: {name: string; configured: boolean; models: string[]};
  period: {days: number; retentionDays: number};
  stats: {
    activeUsers: number;
    storedImages: number;
    requests: {total: number; ok: number; unknown: number; failed: number; rateLimited: number; analyses: number; questions: number};
    failureRate: number | null;
    avgLatencyMs: number | null;
  };
  daily: {date: string; total: number}[];
  failures: {code: string; count: number}[];
  recentFailures: {kind: 'analyze' | 'question'; status: string; code: string; latencyMs: number | null; createdAt: string}[];
}

export interface TrustedSource {
  id: string;
  name: string;
  publisher: string;
  url: string;
  landmarks: string[];
  information: string;
  status: 'active' | 'revoked';
}

export type TrustedSourceInput = Omit<TrustedSource, 'id' | 'status'>;
