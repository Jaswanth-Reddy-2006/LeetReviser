import type { Confidence, CycleConfig, Difficulty } from "./spaced-repetition";

export interface TutorialLink {
  id: string;
  title: string;
  url: string;
  kind: "video" | "article" | "chatgpt" | "editorial" | "other";
}

export interface SolveLog {
  id: number;
  problemId: number;
  solvedAt: string;
  daysSincePrevious: number | null;
  confidence: Confidence;
  language: string;
  codeSnippet: string;
  note: string;
  source: "manual";
}

export interface CodeSolution {
  language: string;
  code: string;
  score: number | null;
  runtime?: string;
  memory?: string;
  runtimePercentile?: number | null;
  memoryPercentile?: number | null;
  updatedAt: string;
}

export interface ProblemRecord {
  id: number;
  slug: string;
  leetcodeNumber: number | null;
  title: string;
  url: string;
  difficulty: Difficulty;
  topics: string[];
  description: string;
  revisionCount: number;
  firstSolvedAt: string;
  lastSolvedAt: string;
  nextReviewAt: string;
  cycleStep: number;
  easeFactor: number;
  intervalDays: number;
  customCycleDays: number[] | null;
  confidence: Confidence;
  notesToFutureSelf: string;
  aiSummary: string;
  tutorialLinks: TutorialLink[];
  customFields: Record<string, string>;
  solutions: CodeSolution[];
  lastCode: string;
  lastLanguage: string;
  updatedAt: string;
}

export interface SubmissionPayload {
  slug?: string;
  leetcodeNumber?: number | null;
  title: string;
  url: string;
  difficulty?: Difficulty;
  topics?: string[];
  description?: string;
  confidence?: Confidence;
  language?: string;
  code?: string;
  accepted?: boolean;
  score?: number | null;
  runtime?: string;
  memory?: string;
  runtimePercentile?: number | null;
  memoryPercentile?: number | null;
  notesToFutureSelf?: string;
  aiSummary?: string;
  tutorialLinks?: TutorialLink[];
  customFields?: Record<string, string>;
  customCycleDays?: number[] | null;
  nextReviewDaysOverride?: number | null;
  note?: string;
  source?: "manual";
}

export interface ProblemPatchPayload {
  title?: string;
  leetcodeNumber?: number | null;
  url?: string;
  difficulty?: Difficulty;
  topics?: string[];
  description?: string;
  notesToFutureSelf?: string;
  aiSummary?: string;
  tutorialLinks?: TutorialLink[];
  customFields?: Record<string, string>;
  customCycleDays?: number[] | null;
  nextReviewDaysOverride?: number | null;
  markRevised?: boolean;
  confidence?: Confidence;
  note?: string;
  language?: string;
  code?: string;
}

export interface DashboardSummary {
  totalProblems: number;
  dueToday: number;
  totalRevisions: number;
  masteredCount: number;
  cycleConfig: CycleConfig;
}
