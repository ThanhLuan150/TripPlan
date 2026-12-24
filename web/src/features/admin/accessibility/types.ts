// Admin view of the accessibility assistant (AI-011): /admin/accessibility. COUNTS ONLY about people: never a
// requirement, a question or who asked.
import type {Category, Fact} from '@/features/accessibility/types';

export type AccessibilityNumberField = 'hourlyLimit' | 'dailyLimit' | 'timeoutSeconds' | 'cacheDays';

export type AccessibilitySettings = Record<AccessibilityNumberField, number> & {
  enabled: boolean;
  openDataEnabled: boolean;
  preferredModel: string;
  updatedAt: string | null;
  updatedBy: string;
};

export type AccessibilitySettingsInput = Partial<Omit<AccessibilitySettings, 'updatedAt' | 'updatedBy'>>;

export interface AccessibilityOverview {
  settings: AccessibilitySettings;
  bounds: Record<AccessibilityNumberField, [number, number]>;
  defaults: Omit<AccessibilitySettings, 'updatedAt' | 'updatedBy'>;
  provider: {name: string; configured: boolean; models: string[]};
  period: {days: number; from: string; to: string; retentionDays: number};
  stats: {
    activeUsers: number;
    destinations: number;
    requests: {total: number; ok: number; failed: number; rateLimited: number; openDataFailures: number};
    failureRate: number | null;
    avgLatencyMs: number | null;
  };
  daily: {date: string; total: number; ok: number; failed: number; rateLimited: number}[];
  failures: {code: string; count: number}[];
}

export interface VerifiedSource {
  id: string;
  name: string;
  publisher: string;
  url: string;
  validForDays: number;
  status: 'active' | 'revoked';
  createdAt: string;
}

export interface VerifiedFact {
  category: string;
  status: Fact['status'];
  note: string;
  sourceId: string;
  verifiedAt?: string;
}

export interface AdminPlace {
  id: string;
  name: string;
  province: string;
  address: string;
  facts: VerifiedFact[];
  openData: {status: string; fetchedAt: string; facts: number} | null;
  updatedAt: string;
}

export type {Category};
