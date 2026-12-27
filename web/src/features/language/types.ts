export type Level = 'beginner' | 'intermediate' | 'advanced';
export type SessionStatus = 'active' | 'completed';

export interface Language {
  code: string;
  name: string;
}

export interface Scenario {
  id: string;
  name: string;
  description: string;
  category: string;
  difficulty: Level;
  supportedLanguages: string[];
}

export interface Catalogue {
  enabled: boolean;
  scenarios: Scenario[];
  targetLanguages: Language[];
  sourceLanguages: Language[];
  levels: Level[];
  limits: {maxMessage: number; maxTurns: number};
}

export interface VocabularyItem {
  term: string;
  meaning: string;
  example: string;
}

export interface Feedback {
  comment: string;
  grammar: {original: string; correction: string; explanation: string}[];
  natural: string[];
  alternatives: string[];
  vocabulary: VocabularyItem[];
  pronunciation: {term: string; guide: string}[];
}

export interface Message {
  id: string;
  role: 'assistant' | 'user';
  content: string;
  translation: string;
  hint: string;
  feedback: Feedback | null;
  createdAt: string;
}

export interface SessionHead {
  id: string;
  scenarioId: string;
  scenarioName: string;
  category: string;
  sourceLanguage: string;
  targetLanguage: string;
  proficiencyLevel: Level;
  status: SessionStatus;
  turnCount: number;
  startedAt: string;
  completedAt: string | null;
}

export interface Session extends SessionHead {
  maxTurns: number;
  vocabulary: VocabularyItem[];
  messages: Message[];
}

export interface SessionPage {
  sessions: SessionHead[];
  page: number;
  total: number;
  hasMore: boolean;
}

export interface Turn {
  messages: Message[];
  session: Omit<Session, 'messages'>;
}

export interface Progress {
  completedSessions: number;
  practiceDays: number;
  streak: number;
  scenarios: {scenarioId: string; name: string; category: string; count: number; lastAt: string}[];
  calendar: {date: string; answers: number}[];
  vocabulary: (VocabularyItem & {language: string})[];
}

export interface StartInput {
  scenarioId: string;
  targetLanguage: string;
  sourceLanguage: string;
  proficiencyLevel: Level;
}
