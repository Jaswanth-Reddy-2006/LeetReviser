export type Difficulty = "Easy" | "Medium" | "Hard";
export type Confidence = "easy" | "medium" | "hard";

export interface CycleConfig {
  Easy: number[];
  Medium: number[];
  Hard: number[];
}

export const DEFAULT_CYCLE_CONFIG: CycleConfig = {
  Easy: [4, 10, 21, 45],
  Medium: [2, 5, 12, 25, 45],
  Hard: [1, 3, 7, 15, 30],
};

export interface CycleAnalysis {
  initialIntervalDays: number;
  recommendedCycleDays: number[];
  rationale: string;
}

export interface RevisionScheduleUpdate {
  intervalDays: number;
  easeFactor: number;
  cycleStep: number;
  nextReviewAt: string;
  summaryMessage: string;
  recommendedCycleDays: number[];
}

export function sanitizeCycleArray(days: number[], fallback: number[]): number[] {
  const cleaned = days
    .map((n) => Math.round(Number(n)))
    .filter((n) => Number.isFinite(n) && n >= 1 && n <= 365);
  return cleaned.length > 0 ? cleaned : [...fallback];
}

export function sanitizeCycleConfig(input?: Partial<CycleConfig> | null): CycleConfig {
  return {
    Easy: sanitizeCycleArray(input?.Easy || [], DEFAULT_CYCLE_CONFIG.Easy),
    Medium: sanitizeCycleArray(input?.Medium || [], DEFAULT_CYCLE_CONFIG.Medium),
    Hard: sanitizeCycleArray(input?.Hard || [], DEFAULT_CYCLE_CONFIG.Hard),
  };
}

export function resolveCycleForProblem(
  difficulty: Difficulty,
  cycleConfig: CycleConfig = DEFAULT_CYCLE_CONFIG,
  customCycleDays?: number[] | null
): number[] {
  if (Array.isArray(customCycleDays) && customCycleDays.length > 0) {
    return sanitizeCycleArray(customCycleDays, cycleConfig[difficulty]);
  }
  return sanitizeCycleArray(cycleConfig[difficulty], DEFAULT_CYCLE_CONFIG[difficulty]);
}

/**
 * Analyzes a first-time solve using the user's configured cycle (or per-problem override)
 * and confidence rating to schedule the first revision.
 */
export function analyzeFirstSolve(
  difficulty: Difficulty,
  confidence: Confidence = "medium",
  now: Date = new Date(),
  cycleConfig: CycleConfig = DEFAULT_CYCLE_CONFIG,
  customCycleDays?: number[] | null,
  firstIntervalOverride?: number | null
): RevisionScheduleUpdate & CycleAnalysis {
  const recommendedCycleDays = resolveCycleForProblem(difficulty, cycleConfig, customCycleDays);

  let initialIntervalDays = recommendedCycleDays[0];
  if (firstIntervalOverride && firstIntervalOverride >= 1) {
    initialIntervalDays = Math.min(365, Math.round(firstIntervalOverride));
  } else if (confidence === "hard" && initialIntervalDays > 1 && !customCycleDays?.length) {
    initialIntervalDays = 1;
  }

  const initialEase =
    confidence === "easy" ? 2.6 : confidence === "medium" ? 2.4 : 2.1;

  const nextReview = addDays(now, initialIntervalDays);

  const rationaleMap: Record<Confidence, string> = {
    easy: `Solved ${difficulty} cleanly—first revision in ${initialIntervalDays} day${
      initialIntervalDays === 1 ? "" : "s"
    }.`,
    medium: `Using your ${difficulty} cycle—first revision in ${initialIntervalDays} day${
      initialIntervalDays === 1 ? "" : "s"
    }.`,
    hard: `Flagged as tricky (${difficulty})—tight ${initialIntervalDays}-day first cycle to lock in the pattern.`,
  };

  return {
    initialIntervalDays,
    intervalDays: initialIntervalDays,
    easeFactor: initialEase,
    cycleStep: 0,
    nextReviewAt: nextReview.toISOString(),
    recommendedCycleDays,
    rationale: rationaleMap[confidence],
    summaryMessage: `First solve logged. Cycle: ${recommendedCycleDays
      .map((d) => `+${d}d`)
      .join(" -> ")}. Next review in ${initialIntervalDays} day${
      initialIntervalDays === 1 ? "" : "s"
    }.`,
  };
}

/**
 * Computes the next spaced-repetition interval when revising an existing problem.
 */
export function computeNextRevision(params: {
  difficulty: Difficulty;
  confidence: Confidence;
  currentIntervalDays: number;
  currentEaseFactor: number;
  currentCycleStep: number;
  lastSolvedAt: string;
  revisionCountAfter: number;
  cycleConfig?: CycleConfig;
  customCycleDays?: number[] | null;
  nextIntervalOverride?: number | null;
  now?: Date;
}): RevisionScheduleUpdate & { daysSincePrevious: number } {
  const now = params.now ?? new Date();
  const prevDate = new Date(params.lastSolvedAt);
  const daysSincePrevious = Math.max(
    0,
    Math.round((now.getTime() - prevDate.getTime()) / (1000 * 60 * 60 * 24))
  );

  const template = resolveCycleForProblem(
    params.difficulty,
    params.cycleConfig ?? DEFAULT_CYCLE_CONFIG,
    params.customCycleDays
  );

  let nextEase = params.currentEaseFactor;
  let nextStep = params.currentCycleStep + 1;
  let nextInterval: number;

  if (params.nextIntervalOverride && params.nextIntervalOverride >= 1) {
    nextInterval = Math.min(365, Math.round(params.nextIntervalOverride));
  } else if (params.confidence === "hard") {
    nextEase = Math.max(1.5, Number((nextEase - 0.25).toFixed(2)));
    nextStep = 0;
    nextInterval = template[0] ? Math.min(template[0], 2) : 1;
  } else if (params.confidence === "medium") {
    nextEase = Math.max(1.8, Number((nextEase - 0.05).toFixed(2)));
    if (nextStep < template.length) {
      nextInterval = template[nextStep];
    } else {
      nextInterval = Math.min(120, Math.max(2, Math.round(params.currentIntervalDays * 1.6)));
    }
  } else {
    nextEase = Math.min(3.0, Number((nextEase + 0.1).toFixed(2)));
    if (nextStep < template.length) {
      nextInterval = Math.max(template[nextStep], Math.round(params.currentIntervalDays * 1.5));
    } else {
      nextInterval = Math.min(150, Math.max(3, Math.round(params.currentIntervalDays * nextEase)));
    }
  }

  const nextReview = addDays(now, nextInterval);

  const elapsedLabel =
    daysSincePrevious === 0
      ? "Revised again today"
      : `Revised after ${daysSincePrevious} day${daysSincePrevious === 1 ? "" : "s"}`;

  return {
    intervalDays: nextInterval,
    easeFactor: nextEase,
    cycleStep: nextStep,
    nextReviewAt: nextReview.toISOString(),
    daysSincePrevious,
    recommendedCycleDays: template,
    summaryMessage: `${elapsedLabel} (Revision #${params.revisionCountAfter}). Next review in ${nextInterval} day${
      nextInterval === 1 ? "" : "s"
    }.`,
  };
}

export function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

export function formatRelativeDays(isoDate: string, now: Date = new Date()): string {
  const target = new Date(isoDate);
  const diffMs = target.getTime() - now.getTime();
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Tomorrow";
  if (diffDays === -1) return "Yesterday";
  if (diffDays > 1) return `In ${diffDays} days`;
  return `${Math.abs(diffDays)} days ago`;
}

export function isDueForReview(nextReviewAt: string, now: Date = new Date()): boolean {
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);
  return new Date(nextReviewAt).getTime() <= endOfToday.getTime();
}
