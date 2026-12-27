export type ConfidenceLevel = 'high' | 'medium' | 'low';
export const DETAIL_SECTIONS = ['historicalBackground', 'culturalSignificance', 'architecture', 'interestingFacts', 'visitorInfo'] as const;
export type DetailSection = (typeof DETAIL_SECTIONS)[number];

export interface SourceReference {
  id: string;
  type: 'curated' | 'wikipedia';
  name: string;
  publisher: string;
  url: string;
}

export interface Landmark {
  landmarkName: string;
  location: string;
  confidence: number;
  confidenceLevel: ConfidenceLevel;
  description: string;
  details: Record<DetailSection, {text: string; sourceIds: string[]}[]>;
  hasDetails: boolean;
  nearby: {name: string; distanceM: number; url: string}[];
  sourceReferences: SourceReference[];
}

export interface Candidate extends Landmark {
  id: string;
  savedId: string | null;
}

export interface SavedLandmark extends Landmark {
  id: string;
  candidateId: string;
  createdAt: string;
}

export interface Recognition {
  id: string;
  tripPlanId: string | null;
  status: 'processing' | 'completed' | 'unknown' | 'failed';
  errorCode: string | null;
  language: string;
  createdAt: string;
  hasImage: boolean;
  imageExpiresAt: string | null;
}

export interface Turn {
  id: string;
  candidateId: string;
  question: string;
  answer: string;
  grounded: boolean;
  sourceIds: string[];
  createdAt: string;
}

export interface RecognitionDetail {
  recognition: Recognition;
  // false = the app must not say the photo IS this landmark
  certain: boolean;
  candidates: Candidate[];
  conversation: Turn[];
}

export interface RecognitionHistory {
  recognitions: (Recognition & {top: {landmarkName: string; location: string; confidence: number; certain: boolean} | null})[];
  page: number;
  pages: number;
  total: number;
  limits: {enabled: boolean; maxImageMb: number; retentionDays: number};
}
