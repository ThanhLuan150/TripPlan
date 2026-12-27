import type {Level} from '@/features/language/types';

export type CoachNumberField = 'hourlyLimit' | 'dailyLimit' | 'timeoutSeconds' | 'maxTurns';

export interface LevelSetting {
  key: Level;
  enabled: boolean;
  instruction: string;
}

export interface CoachSettings {
  enabled: boolean;
  hourlyLimit: number;
  dailyLimit: number;
  timeoutSeconds: number;
  maxTurns: number;
  preferredModel: string;
  targetLanguages: string[];
  levels: LevelSetting[];
  updatedAt: string | null;
  updatedBy: string;
}
export type CoachSettingsInput = Partial<Omit<CoachSettings, 'updatedAt' | 'updatedBy'>>;

export interface CoachOverview {
  settings: CoachSettings;
  bounds: Record<CoachNumberField, [number, number]>;
  languages: {code: string; name: string}[];
  categories: string[];
  provider: {name: string; configured: boolean; models: string[]};
  period: {days: number; retentionDays: number};
  stats: {
    activeUsers: number;
    sessions: number;
    completedSessions: number;
    answers: number;
    requests: {total: number; ok: number; failed: number; rateLimited: number; starts: number; replies: number};
    failureRate: number | null;
    avgLatencyMs: number | null;
  };
  daily: {date: string; total: number; ok: number; failed: number; rateLimited: number}[];
  failures: {code: string; count: number}[];
}

export interface ScenarioInput {
  name: string;
  nameVi: string;
  description: string;
  descriptionVi: string;
  category: string;
  difficulty: Level;
  supportedLanguages: string[];
  promptTemplate: string;
}

export interface AdminScenario extends ScenarioInput {
  id: string;
  builtIn: boolean;
  isActive: boolean;
  sessions: number;
  completed: number;
}
