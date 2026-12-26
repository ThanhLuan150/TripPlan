import type {CulturalItem, CulturalSection, CulturalSource} from '@/features/cultural/types';

export type CulturalNumberField = 'hourlyLimit' | 'dailyLimit' | 'timeoutSeconds' | 'cacheDays';

export interface CulturalSettings extends Record<CulturalNumberField, number> {
  enabled: boolean;
  showUnsourced: boolean;
  blockedTerms: string[];
  preferredModel: string;
  updatedAt: string | null;
  updatedBy: string;
}

export type CulturalSettingsInput = Partial<Omit<CulturalSettings, 'updatedAt' | 'updatedBy'>>;

export interface CulturalOverview {
  settings: CulturalSettings;
  bounds: Record<CulturalNumberField, [number, number]>;
  defaults: Record<CulturalNumberField, number>;
  provider: {name: string; configured: boolean; models: string[]};
  period: {days: number; retentionDays: number};
  stats: {
    activeUsers: number;
    guides: number;
    savedGuides: number;
    hiddenGuides: number;
    flaggedGuides: number;
    questions: number;
    flaggedAnswers: number;
    requests: {total: number; ok: number; failed: number; rateLimited: number; guides: number; questions: number};
    failureRate: number | null;
    avgLatencyMs: number | null;
  };
  daily: {date: string; total: number; ok: number; failed: number; rateLimited: number}[];
  failures: {code: string; count: number}[];
}

export interface ApprovedSource extends CulturalSource {
  countryCode: string;
  categories: string[];
  information: string;
  status: 'active' | 'revoked';
}

export type SourceInput = Pick<ApprovedSource, 'name' | 'publisher' | 'url' | 'kind' | 'countryCode' | 'categories' | 'information'>;

export interface AdminGuideRow {
  id: string;
  destinationName: string;
  countryCode: string;
  language: string;
  status: 'visible' | 'hidden';
  flags: string[];
  saved: boolean;
  generatedAt: string;
}

export interface AdminGuide extends AdminGuideRow {
  content: {overview: string; categories: CulturalSection[]; scenarios: CulturalSection[]; mistakes: CulturalItem[]; personal: CulturalItem[]};
}

export interface AdminContent {
  guides: AdminGuideRow[];
  answers: {id: string; destinationName: string; flags: string[]; createdAt: string; answer: string}[];
}

export type ContentFilter = 'all' | 'flagged' | 'hidden';
