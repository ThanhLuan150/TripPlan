// AI-011 AI Accessibility Travel Assistant: what /accessibility answers.
export const BUILTIN_CATEGORIES = [
  'wheelchair',
  'step_free',
  'elevator',
  'short_walking',
  'public_transport',
  'family_friendly',
  'quiet',
  'accessible_restroom',
] as const;

export interface Category {
  key: string;
  builtin: boolean;
  labelEn: string;
  labelVi: string;
  enabled: boolean;
  order: number;
}

export interface Preferences {
  requirements: string[];
  customRequirements: string[];
  updatedAt?: string | null;
}

export type RequirementStatus = 'met' | 'partial' | 'not_met' | 'unknown';
export type Overall = 'compatible' | 'partial' | 'barriers' | 'unknown';
export type Level = 'high' | 'medium' | 'low';

export interface Fact {
  id: string;
  category: string;
  status: 'yes' | 'limited' | 'no';
  kind: 'verified' | 'open_data';
  note?: string;
  tag?: string;
  distanceM?: number;
  date: string;
}

export type Basis = 'verified' | 'open_data' | 'nearby' | 'ai' | null;

export interface CategoryResult {
  key: string;
  label?: string;
  status: RequirementStatus;
  basis: Basis;
  conflict: boolean;
  evidence: string[];
}

export interface Observation {
  type: 'place_steps' | 'elevation' | 'nearest_stop' | 'steps_nearby' | 'elevator_nearby';
  value?: string;
  distanceM?: number;
  count?: number;
}

export interface Analysis {
  features: CategoryResult[];
  barriers: CategoryResult[];
  missing: {key: string; outdated: boolean}[];
  unverified: string[];
  facts: Fact[];
  observations: Observation[];
  openDataStatus: 'found' | 'no_match' | 'unavailable' | 'not_located' | null;
}

export interface SourceReference {
  id: string;
  kind: 'verified' | 'open_data';
  name: string;
  publisher?: string;
  url: string;
  date: string;
}

export interface PlaceRef {
  id: string;
  name: string;
  province: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
}

export interface PlaceSummary extends PlaceRef {
  features: string[];
  barriers: string[];
  verified: boolean;
  unverified: string[];
}

export interface PlaceDetail {
  destination: PlaceRef;
  analysis: Analysis;
  sourceReferences: SourceReference[];
}

export interface Assessment extends PlaceDetail {
  id: string;
  overall: Overall;
  confidence: number;
  confidenceLevel: Level;
  summary: string;
  requirements: (CategoryResult & {explanation: string; difficulty: string})[];
  custom: {text: string; status: RequirementStatus; basis: Basis; evidence: string[]; explanation: string}[];
  difficulties: string[];
  alternatives: (PlaceRef & {met: number; total: number; overall: Overall})[];
  aiStatus: 'used' | 'not_needed' | 'failed';
  assessedAt: string;
  expiresAt: string;
  stale: boolean;
  cached: boolean;
}

export interface Comparison {
  assessments: Assessment[];
  criteria: {key: string; label?: string; results: RequirementStatus[]; bases: Basis[]}[];
  best: string | null;
}

export type AssessInput = {destinationId: string} | {name: string; province?: string};
