// AI-012 AI Cultural Intelligence.
export type ItemType = 'law' | 'custom' | 'recommendation';
export type Basis = 'official' | 'reputable' | 'ai';

export interface CulturalItem {
  text: string;
  type: ItemType;
  basis: Basis;
  sourceIds: string[];
  verifyLocally: boolean;
}

export interface CulturalSection {
  key: string;
  items: CulturalItem[];
}

export interface CulturalSource {
  id: string;
  name: string;
  publisher: string;
  url: string;
  kind: 'official' | 'reputable';
}

export interface Options {
  categories: string[];
  scenarios: string[];
  countries: {code: string; name: string}[];
  languages: {code: string; name: string}[];
}

export interface TripContext {
  tripPlanId: string;
  destination: string;
  startDate: string;
  endDate: string;
  pointsOfInterest: string[];
}

export interface GuideHead {
  id: string;
  destinationName: string;
  countryCode: string;
  language: string;
  startDate: string;
  endDate: string;
  saved: boolean;
  generatedAt: string;
  stale: boolean;
}

export interface Guide extends GuideHead {
  activities: string[];
  pointsOfInterest: string[];
  content: {
    overview: string;
    categories: CulturalSection[];
    scenarios: CulturalSection[];
    mistakes: CulturalItem[];
    personal: CulturalItem[];
  };
  sourceReferences: CulturalSource[];
}

export interface GenerateInput {
  destination: string;
  countryCode: string;
  language: string;
  tripPlanId?: string;
  startDate?: string;
  endDate?: string;
  activities?: string[];
  pointsOfInterest?: string[];
}

export interface QuestionInput {
  question: string;
  destination: string;
  countryCode: string;
  language: string;
  tripPlanId?: string;
}

export interface Answer {
  id: string;
  question: string;
  answer: string;
  items: CulturalItem[];
  verifyLocally: boolean;
  sourceReferences: CulturalSource[];
  destinationName: string;
  createdAt: string;
}

export interface History {
  queries: Answer[];
  page: number;
  total: number;
  hasMore: boolean;
}
