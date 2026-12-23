// AI-009 AI Travel Disruption Recovery Assistant: what the backend sends and takes.
export const DISRUPTION_CATEGORIES = [
  'flight',
  'transport',
  'attraction_closure',
  'missed_reservation',
  'schedule_change',
  'personal',
  'other',
] as const;
export type DisruptionCategory = (typeof DISRUPTION_CATEGORIES)[number];
export type DisruptionStatus = 'reported' | 'analyzed' | 'options_ready' | 'applying' | 'applied' | 'undone';
export type RecoveryScenario = 'minor_adjust' | 'replace' | 'move' | 'skip';

export interface ImpactAnalysis {
  summary: string;
  affected: {
    activityId: string;
    day: number;
    name: string;
    impact: 'blocked' | 'delayed' | 'at_risk';
    explanation: string;
    completed: boolean;
  }[];
  subsequent: {activityId: string; day: number; name: string}[];
  dependencies: {from: string; to: string; reason: string}[];
  conflicts: string[];
  remainingTime: string;
  remainingDays: number;
  verify: string[];
}

export interface Disruption {
  id: string;
  tripPlanId: string;
  reportedBy: string;
  category: DisruptionCategory;
  customCategory: string;
  description: string;
  affectedActivityIds: string[];
  date: string | null;
  expectedDelayMinutes: number | null;
  attachments: string[];
  status: DisruptionStatus;
  analysis?: ImpactAnalysis | null;
  createdAt: string;
}

export interface PreviewDay {
  dayId: string;
  number: number;
  date: string | null;
  title: string;
  before: {id: string; name: string}[];
  after: {id: string; name: string; change: 'moved_in' | 'replaced' | null}[];
}

export interface ProposedChange {
  type: 'move' | 'skip' | 'replace' | 'reorder';
  // the place that changes (not for a reorder, which is about a whole day)
  name?: string;
  day: number | null;
  toDay?: number | null;
  replacement?: {name: string};
}

export interface RecoverySuggestion {
  id: string;
  scenario: RecoveryScenario;
  title: string;
  impactSummary: string;
  proposedChanges: ProposedChange[];
  timeImpactMinutes: number | null;
  // the app has no reliable price source: always null for now
  additionalCost: null;
  pros: string[];
  cons: string[];
  verify: string[];
  status: 'proposed' | 'applied' | 'undone';
  stale: boolean;
  applicable: boolean;
  preview: PreviewDay[] | null;
}

export interface RecoveryHistoryEntry {
  id: string;
  appliedBy: string;
  appliedAt: string;
  undoneAt: string | null;
  undoneBy: string | null;
  days: PreviewDay[];
}

export interface DisruptionDetail {
  disruption: Disruption;
  suggestions: RecoverySuggestion[];
  history: RecoveryHistoryEntry[];
  canEdit: boolean;
}

export interface DisruptionReport {
  category: DisruptionCategory;
  customCategory?: string;
  description: string;
  affectedActivityIds: string[];
  date: string | null;
  expectedDelayMinutes: number | null;
  attachments: string[];
}
