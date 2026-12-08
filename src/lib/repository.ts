import fs from "fs/promises";
import path from "path";
import type { Pool, PoolClient } from "pg";
import { getDatabaseUrl, getReadyPgPool } from "./db";
import {
  addDays,
  analyzeFirstSolve,
  computeNextRevision,
  DEFAULT_CYCLE_CONFIG,
  formatRelativeDays,
  isDueForReview,
  resolveCycleForProblem,
  sanitizeCycleArray,
  sanitizeCycleConfig,
  type Confidence,
  type CycleConfig,
  type Difficulty,
} from "./spaced-repetition";
import type {
  CodeSolution,
  DashboardSummary,
  ProblemPatchPayload,
  ProblemRecord,
  SolveLog,
  SubmissionPayload,
  TutorialLink,
} from "./types";

interface LocalStoreData {
  nextProblemId: number;
  nextLogId: number;
  problems: ProblemRecord[];
  solveLogs: SolveLog[];
  cycleConfig: CycleConfig;
}

const LOCAL_STORE_PATH = path.join(process.cwd(), "data", "leetreviser-store.json");

declare global {
  // eslint-disable-next-line no-var
  var __leetreviserStoreCache: LocalStoreData | undefined;
  // eslint-disable-next-line no-var
  var __leetreviserLocalMigrated: boolean | undefined;
}

function normalizeSlug(slugOrUrl: string, title: string): string {
  const cleaned = slugOrUrl.trim().toLowerCase();
  const urlMatch = cleaned.match(/leetcode\.com\/problems\/([a-z0-9-]+)/i);
  if (urlMatch?.[1]) return urlMatch[1];
  if (/^[a-z0-9-]+$/.test(cleaned)) return cleaned;
  const generated = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return ["log", "settings", "cycles", "export", "problems", "api"].includes(generated)
    ? `${generated}-problem`
    : generated;
}

function normalizeUrl(url: string, slug: string): string {
  const trimmed = url.trim();
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  return `https://leetcode.com/problems/${slug}/`;
}

function normalizeDifficulty(value?: string): Difficulty {
  const lower = (value || "").trim().toLowerCase();
  if (lower === "easy") return "Easy";
  if (lower === "hard") return "Hard";
  return "Medium";
}

function normalizeConfidence(value?: string): Confidence {
  const lower = (value || "").trim().toLowerCase();
  if (lower === "easy") return "easy";
  if (lower === "hard") return "hard";
  return "medium";
}

function parseCustomCycleDays(raw: unknown): number[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const cleaned = raw.map((n) => Math.round(Number(n))).filter((n) => Number.isFinite(n) && n >= 1);
  return cleaned.length > 0 ? cleaned : null;
}

function cleanCapturedText(text?: string): string {
  return (text || "")
    .replace(/\u00C2\u00A0/g, " ")
    .replace(/\u00A0/g, " ")
    .replace(/\u00C2/g, " ");
}

function normalizeLanguageLabel(lang?: string): string {
  const trimmed = (lang || "").trim();
  return trimmed || "Solution";
}

export function computeSubmissionScore(params: {
  score?: number | null;
  runtimePercentile?: number | null;
  memoryPercentile?: number | null;
  runtime?: string;
}): number | null {
  if (typeof params.score === "number" && Number.isFinite(params.score)) {
    return Math.max(0, Math.min(100, Math.round(params.score)));
  }
  const rt =
    typeof params.runtimePercentile === "number" && Number.isFinite(params.runtimePercentile)
      ? params.runtimePercentile
      : null;
  const mem =
    typeof params.memoryPercentile === "number" && Number.isFinite(params.memoryPercentile)
      ? params.memoryPercentile
      : null;

  if (rt !== null && mem !== null) {
    return Math.max(0, Math.min(100, Math.round(rt * 0.65 + mem * 0.35)));
  }
  if (rt !== null) {
    return Math.max(0, Math.min(100, Math.round(rt)));
  }
  if (mem !== null) {
    return Math.max(0, Math.min(100, Math.round(mem)));
  }
  if (params.runtime) {
    const msMatch = params.runtime.match(/(\d+(?:\.\d+)?)\s*ms/i);
    if (msMatch) {
      const ms = Number(msMatch[1]);
      if (ms === 0) return 95;
      return Math.max(10, Math.min(95, Math.round(100 - Math.min(90, ms * 0.5))));
    }
  }
  return null;
}

function upsertCodeSolution(
  existing: CodeSolution[] | undefined,
  params: {
    language: string;
    code: string;
    score: number | null;
    runtime?: string;
    memory?: string;
    runtimePercentile?: number | null;
    memoryPercentile?: number | null;
    timestamp: string;
  }
): { list: CodeSolution[]; replaced: boolean; keptBestScore: number | null } {
  const list = Array.isArray(existing) ? [...existing] : [];
  if (!params.code.trim()) {
    return { list, replaced: false, keptBestScore: null };
  }

  const label = normalizeLanguageLabel(params.language);
  const idx = list.findIndex((s) => s.language.toLowerCase() === label.toLowerCase());
  const nextEntry: CodeSolution = {
    language: label,
    code: params.code,
    score: params.score,
    runtime: params.runtime || undefined,
    memory: params.memory || undefined,
    runtimePercentile: params.runtimePercentile ?? null,
    memoryPercentile: params.memoryPercentile ?? null,
    updatedAt: params.timestamp,
  };

  if (idx === -1) {
    list.push(nextEntry);
    return { list, replaced: true, keptBestScore: params.score };
  }

  const prev = list[idx];
  const prevScore = typeof prev.score === "number" ? prev.score : null;
  const newScore = params.score;

  if (prevScore !== null && newScore !== null && newScore < prevScore) {
    return { list, replaced: false, keptBestScore: prevScore };
  }

  list[idx] = {
    ...nextEntry,
    score: newScore ?? prevScore,
    runtime: nextEntry.runtime || prev.runtime,
    memory: nextEntry.memory || prev.memory,
    runtimePercentile: nextEntry.runtimePercentile ?? prev.runtimePercentile ?? null,
    memoryPercentile: nextEntry.memoryPercentile ?? prev.memoryPercentile ?? null,
  };
  return { list, replaced: true, keptBestScore: list[idx].score };
}

function pickBestSolution(solutions: CodeSolution[]): CodeSolution | null {
  if (solutions.length === 0) return null;
  return [...solutions].sort((a, b) => (b.score ?? -1) - (a.score ?? -1))[0];
}

function hydrateSolutions(p: Partial<ProblemRecord>): CodeSolution[] {
  if (Array.isArray(p.solutions) && p.solutions.length > 0) {
    return p.solutions.map((s) => ({
      language: normalizeLanguageLabel(s.language),
      code: cleanCapturedText(s.code),
      score: typeof s.score === "number" ? s.score : null,
      runtime: s.runtime,
      memory: s.memory,
      runtimePercentile: s.runtimePercentile ?? null,
      memoryPercentile: s.memoryPercentile ?? null,
      updatedAt: s.updatedAt || p.updatedAt || new Date().toISOString(),
    }));
  }
  const cleanCode = cleanCapturedText(p.lastCode);
  if (cleanCode.trim()) {
    return [
      {
        language: normalizeLanguageLabel(p.lastLanguage),
        code: cleanCode,
        score: null,
        updatedAt: p.updatedAt || new Date().toISOString(),
      },
    ];
  }
  return [];
}

function mapPgProblemRow(row: Record<string, unknown>): ProblemRecord {
  const rawLastCode = cleanCapturedText(String(row.last_code || ""));
  const rawLastLang = String(row.last_language || "");
  const rawUpdatedAt = new Date(String(row.updated_at)).toISOString();
  const parsedSolutions = hydrateSolutions({
    solutions: Array.isArray(row.solutions) ? (row.solutions as CodeSolution[]) : [],
    lastCode: rawLastCode,
    lastLanguage: rawLastLang,
    updatedAt: rawUpdatedAt,
  });

  return {
    id: Number(row.id),
    slug: String(row.slug),
    leetcodeNumber: row.leetcode_number != null ? Number(row.leetcode_number) : null,
    title: String(row.title),
    url: String(row.url),
    difficulty: normalizeDifficulty(String(row.difficulty)),
    topics: Array.isArray(row.topics) ? (row.topics as string[]) : [],
    description: cleanCapturedText(String(row.description || "")),
    revisionCount: Number(row.revision_count),
    firstSolvedAt: new Date(String(row.first_solved_at)).toISOString(),
    lastSolvedAt: new Date(String(row.last_solved_at)).toISOString(),
    nextReviewAt: new Date(String(row.next_review_at)).toISOString(),
    cycleStep: Number(row.cycle_step),
    easeFactor: Number(row.ease_factor),
    intervalDays: Number(row.interval_days),
    customCycleDays: parseCustomCycleDays(row.custom_cycle_days),
    confidence: normalizeConfidence(String(row.confidence)),
    notesToFutureSelf: String(row.notes_to_future_self || ""),
    aiSummary: String(row.ai_summary || ""),
    tutorialLinks: Array.isArray(row.tutorial_links) ? (row.tutorial_links as TutorialLink[]) : [],
    customFields:
      row.custom_fields && typeof row.custom_fields === "object"
        ? (row.custom_fields as Record<string, string>)
        : {},
    solutions: parsedSolutions,
    lastCode: rawLastCode,
    lastLanguage: rawLastLang,
    updatedAt: rawUpdatedAt,
  };
}

function mapPgLogRow(row: Record<string, unknown>): SolveLog {
  return {
    id: Number(row.id),
    problemId: Number(row.problem_id),
    solvedAt: new Date(String(row.solved_at)).toISOString(),
    daysSincePrevious: row.days_since_previous != null ? Number(row.days_since_previous) : null,
    confidence: normalizeConfidence(String(row.confidence)),
    language: String(row.language || ""),
    codeSnippet: cleanCapturedText(String(row.code_snippet || "")),
    note: String(row.note || ""),
    source: "manual",
  };
}

async function readLocalFileRaw(): Promise<LocalStoreData | null> {
  try {
    const raw = await fs.readFile(LOCAL_STORE_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<LocalStoreData>;
    const problems = Array.isArray(parsed.problems)
      ? parsed.problems.map((p) => ({
          ...p,
          description: cleanCapturedText(p.description),
          lastCode: cleanCapturedText(p.lastCode),
          solutions: hydrateSolutions(p),
        }))
      : [];
    return {
      nextProblemId: parsed.nextProblemId ?? 1,
      nextLogId: parsed.nextLogId ?? 1,
      problems,
      solveLogs: Array.isArray(parsed.solveLogs) ? parsed.solveLogs : [],
      cycleConfig: sanitizeCycleConfig(parsed.cycleConfig),
    };
  } catch {
    return null;
  }
}

async function readLocalStore(): Promise<LocalStoreData> {
  if (globalThis.__leetreviserStoreCache) {
    return globalThis.__leetreviserStoreCache;
  }

  const parsed = await readLocalFileRaw();
  globalThis.__leetreviserStoreCache = parsed ?? {
    nextProblemId: 1,
    nextLogId: 1,
    problems: [],
    solveLogs: [],
    cycleConfig: { ...DEFAULT_CYCLE_CONFIG },
  };
  return globalThis.__leetreviserStoreCache;
}

async function writeLocalStore(data: LocalStoreData): Promise<void> {
  globalThis.__leetreviserStoreCache = data;
  await fs.mkdir(path.dirname(LOCAL_STORE_PATH), { recursive: true });
  await fs.writeFile(LOCAL_STORE_PATH, JSON.stringify(data, null, 2), "utf8");
}

async function maybeSeedPostgresFromLocal(pool: Pool): Promise<void> {
  if (globalThis.__leetreviserLocalMigrated) return;
  globalThis.__leetreviserLocalMigrated = true;

  try {
    const countRes = await pool.query(`SELECT COUNT(*)::int AS cnt FROM problems`);
    if ((countRes.rows[0]?.cnt ?? 0) > 0) return;

    const localData = await readLocalFileRaw();
    if (!localData) return;

    if (localData.cycleConfig) {
      await pool.query(
        `INSERT INTO app_settings (key, value, updated_at)
         VALUES ('cycle_config', $1::jsonb, NOW())
         ON CONFLICT (key) DO NOTHING`,
        [JSON.stringify(localData.cycleConfig)]
      );
    }

    for (const p of localData.problems) {
      const insertRes = await pool.query(
        `INSERT INTO problems (
          slug, leetcode_number, title, url, difficulty, topics, description,
          revision_count, first_solved_at, last_solved_at, next_review_at,
          cycle_step, ease_factor, interval_days, custom_cycle_days, confidence,
          notes_to_future_self, ai_summary, tutorial_links, custom_fields,
          solutions, last_code, last_language, updated_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6::jsonb, $7,
          $8, $9, $10, $11,
          $12, $13, $14, $15::jsonb, $16,
          $17, $18, $19::jsonb, $20::jsonb,
          $21::jsonb, $22, $23, $24
        ) ON CONFLICT (slug) DO NOTHING RETURNING id`,
        [
          p.slug,
          p.leetcodeNumber ?? null,
          p.title,
          p.url,
          p.difficulty,
          JSON.stringify(p.topics || []),
          p.description || "",
          p.revisionCount || 1,
          p.firstSolvedAt,
          p.lastSolvedAt,
          p.nextReviewAt,
          p.cycleStep || 0,
          p.easeFactor || 2.5,
          p.intervalDays || 2,
          p.customCycleDays ? JSON.stringify(p.customCycleDays) : null,
          p.confidence || "medium",
          p.notesToFutureSelf || "",
          p.aiSummary || "",
          JSON.stringify(p.tutorialLinks || []),
          JSON.stringify(p.customFields || {}),
          JSON.stringify(p.solutions || []),
          p.lastCode || "",
          p.lastLanguage || "",
          p.updatedAt || p.lastSolvedAt,
        ]
      );

      const newId = insertRes.rows[0]?.id;
      if (newId) {
        const pLogs = localData.solveLogs.filter((l) => l.problemId === p.id);
        for (const log of pLogs) {
          await pool.query(
            `INSERT INTO solve_logs (problem_id, solved_at, days_since_previous, confidence, language, code_snippet, note, source)
             VALUES ($1, $2, $3, $4, $5, $6, $7, 'manual')`,
            [
              newId,
              log.solvedAt,
              log.daysSincePrevious,
              log.confidence || "medium",
              log.language || "",
              log.codeSnippet || "",
              log.note || "",
            ]
          );
        }
      }
    }
  } catch {
    // Non-fatal on Vercel read-only / no local file
  }
}

async function getReadyPool(): Promise<Pool | null> {
  const pool = await getReadyPgPool();
  if (!pool) return null;
  await maybeSeedPostgresFromLocal(pool);
  return pool;
}

export async function getCycleConfig(): Promise<CycleConfig> {
  const pool = await getReadyPool();
  if (pool) {
    const res = await pool.query(`SELECT value FROM app_settings WHERE key = 'cycle_config'`);
    if (res.rows.length > 0) {
      return sanitizeCycleConfig(res.rows[0].value as Partial<CycleConfig>);
    }
    return { ...DEFAULT_CYCLE_CONFIG };
  }
  const store = await readLocalStore();
  return sanitizeCycleConfig(store.cycleConfig);
}

export async function saveCycleConfig(input: Partial<CycleConfig>): Promise<CycleConfig> {
  const sanitized = sanitizeCycleConfig(input);
  const pool = await getReadyPool();
  if (pool) {
    await pool.query(
      `INSERT INTO app_settings (key, value, updated_at)
       VALUES ('cycle_config', $1::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = $1::jsonb, updated_at = NOW()`,
      [JSON.stringify(sanitized)]
    );
    return sanitized;
  }
  const store = await readLocalStore();
  store.cycleConfig = sanitized;
  await writeLocalStore(store);
  return sanitized;
}

export async function getHealthStatus(): Promise<{
  ok: boolean;
  storageMode: "postgres" | "local-storage";
  dueToday: number;
  totalProblems: number;
  error?: string;
}> {
  const hasDbUrl = Boolean(getDatabaseUrl());
  try {
    const { summary } = await listProblemsWithSummary();
    return {
      ok: true,
      storageMode: hasDbUrl ? "postgres" : "local-storage",
      dueToday: summary.dueToday,
      totalProblems: summary.totalProblems,
    };
  } catch (err) {
    return {
      ok: false,
      storageMode: hasDbUrl ? "postgres" : "local-storage",
      dueToday: 0,
      totalProblems: 0,
      error: err instanceof Error ? err.message : "Database connection failed",
    };
  }
}

export async function listProblemsWithSummary(): Promise<{
  problems: ProblemRecord[];
  summary: DashboardSummary;
}> {
  const now = new Date();
  const cycleConfig = await getCycleConfig();
  const pool = await getReadyPool();

  if (pool) {
    const res = await pool.query(
      `SELECT * FROM problems ORDER BY next_review_at ASC, last_solved_at DESC`
    );
    const problems = res.rows.map((r) => mapPgProblemRow(r));
    const dueToday = problems.filter((p) => isDueForReview(p.nextReviewAt, now)).length;
    const totalRevisions = problems.reduce((acc, p) => acc + p.revisionCount, 0);
    const masteredCount = problems.filter((p) => p.intervalDays >= 14).length;

    return {
      problems,
      summary: {
        totalProblems: problems.length,
        dueToday,
        totalRevisions,
        masteredCount,
        cycleConfig,
      },
    };
  }

  const store = await readLocalStore();
  const problems = [...store.problems].sort(
    (a, b) => new Date(a.nextReviewAt).getTime() - new Date(b.nextReviewAt).getTime()
  );
  const dueToday = problems.filter((p) => isDueForReview(p.nextReviewAt, now)).length;
  const totalRevisions = problems.reduce((acc, p) => acc + p.revisionCount, 0);
  const masteredCount = problems.filter((p) => p.intervalDays >= 14).length;

  return {
    problems,
    summary: {
      totalProblems: problems.length,
      dueToday,
      totalRevisions,
      masteredCount,
      cycleConfig,
    },
  };
}

export async function recordSubmission(payload: SubmissionPayload): Promise<{
  problem: ProblemRecord;
  isFirstSolve: boolean;
  revisionIncremented: boolean;
  message: string;
  recommendedCycleDays: number[];
}> {
  const now = new Date();
  const slug = normalizeSlug(payload.slug || payload.url, payload.title);
  const url = normalizeUrl(payload.url || "", slug);
  const difficulty = normalizeDifficulty(payload.difficulty);
  const confidence = normalizeConfidence(payload.confidence);
  const topics = Array.isArray(payload.topics) ? payload.topics.filter(Boolean) : [];
  const customCycleDays = parseCustomCycleDays(payload.customCycleDays);

  const cleanedCode = cleanCapturedText(payload.code);
  const cleanedDescription = cleanCapturedText(payload.description);
  const incomingScore = computeSubmissionScore({
    score: payload.score,
    runtimePercentile: payload.runtimePercentile,
    memoryPercentile: payload.memoryPercentile,
    runtime: payload.runtime,
  });

  const cycleConfig = await getCycleConfig();
  const pool = await getReadyPool();

  if (pool) {
    const client: PoolClient = await pool.connect();
    try {
      await client.query("BEGIN");
      const existingRes = await client.query(`SELECT * FROM problems WHERE slug = $1 FOR UPDATE`, [
        slug,
      ]);

      if (existingRes.rows.length === 0) {
        const analysis = analyzeFirstSolve(
          difficulty,
          confidence,
          now,
          cycleConfig,
          customCycleDays,
          payload.nextReviewDaysOverride
        );
        const { list: initialSolutions } = upsertCodeSolution([], {
          language: payload.language || "",
          code: cleanedCode,
          score: incomingScore,
          runtime: payload.runtime,
          memory: payload.memory,
          runtimePercentile: payload.runtimePercentile,
          memoryPercentile: payload.memoryPercentile,
          timestamp: now.toISOString(),
        });

        const insertRes = await client.query(
          `INSERT INTO problems (
            slug, leetcode_number, title, url, difficulty, topics, description,
            revision_count, first_solved_at, last_solved_at, next_review_at,
            cycle_step, ease_factor, interval_days, custom_cycle_days, confidence,
            notes_to_future_self, ai_summary, tutorial_links, custom_fields,
            solutions, last_code, last_language, updated_at
          ) VALUES (
            $1, $2, $3, $4, $5, $6::jsonb, $7,
            1, $8, $8, $9,
            $10, $11, $12, $13::jsonb, $14,
            $15, $16, $17::jsonb, $18::jsonb,
            $19::jsonb, $20, $21, $8
          ) RETURNING *`,
          [
            slug,
            payload.leetcodeNumber ?? null,
            payload.title.trim(),
            url,
            difficulty,
            JSON.stringify(topics),
            cleanedDescription,
            now.toISOString(),
            analysis.nextReviewAt,
            analysis.cycleStep,
            analysis.easeFactor,
            analysis.intervalDays,
            customCycleDays ? JSON.stringify(customCycleDays) : null,
            confidence,
            payload.notesToFutureSelf || "",
            payload.aiSummary || "",
            JSON.stringify(payload.tutorialLinks || []),
            JSON.stringify(payload.customFields || {}),
            JSON.stringify(initialSolutions),
            cleanedCode,
            payload.language || "",
          ]
        );
        const problem = mapPgProblemRow(insertRes.rows[0]);
        await client.query(
          `INSERT INTO solve_logs (problem_id, solved_at, days_since_previous, confidence, language, code_snippet, note, source)
           VALUES ($1, $2, NULL, $3, $4, $5, $6, 'manual')`,
          [
            problem.id,
            now.toISOString(),
            confidence,
            payload.language || "",
            cleanedCode,
            payload.note || "First solve logged",
          ]
        );
        await client.query("COMMIT");
        return {
          problem,
          isFirstSolve: true,
          revisionIncremented: false,
          message: analysis.summaryMessage,
          recommendedCycleDays: analysis.recommendedCycleDays,
        };
      }

      const existing = mapPgProblemRow(existingRes.rows[0]);
      const dueNow = isDueForReview(existing.nextReviewAt, now);

      const mergedTopics = topics.length > 0 ? topics : existing.topics;
      const mergedLinks =
        payload.tutorialLinks && payload.tutorialLinks.length > 0
          ? [...existing.tutorialLinks, ...payload.tutorialLinks]
          : existing.tutorialLinks;
      const mergedCustom =
        payload.customFields && Object.keys(payload.customFields).length > 0
          ? { ...existing.customFields, ...payload.customFields }
          : existing.customFields;

      const { list: mergedSolutions, replaced: codeReplaced, keptBestScore } = upsertCodeSolution(
        existing.solutions,
        {
          language: payload.language || "",
          code: cleanedCode,
          score: incomingScore,
          runtime: payload.runtime,
          memory: payload.memory,
          runtimePercentile: payload.runtimePercentile,
          memoryPercentile: payload.memoryPercentile,
          timestamp: now.toISOString(),
        }
      );
      const bestOverall = pickBestSolution(mergedSolutions);

      if (!dueNow) {
        const updateRes = await client.query(
          `UPDATE problems SET
            title = $2,
            leetcode_number = COALESCE($3, leetcode_number),
            url = $4,
            topics = $5::jsonb,
            description = CASE WHEN $6 <> '' THEN $6 ELSE description END,
            notes_to_future_self = CASE WHEN $7 <> '' THEN $7 ELSE notes_to_future_self END,
            ai_summary = CASE WHEN $8 <> '' THEN $8 ELSE ai_summary END,
            tutorial_links = $9::jsonb,
            custom_fields = $10::jsonb,
            solutions = $11::jsonb,
            last_code = $12,
            last_language = $13,
            updated_at = $14
          WHERE id = $1
          RETURNING *`,
          [
            existing.id,
            payload.title.trim() || existing.title,
            payload.leetcodeNumber ?? null,
            url || existing.url,
            JSON.stringify(mergedTopics),
            cleanedDescription,
            payload.notesToFutureSelf || "",
            payload.aiSummary || "",
            JSON.stringify(mergedLinks),
            JSON.stringify(mergedCustom),
            JSON.stringify(mergedSolutions),
            bestOverall?.code || existing.lastCode,
            bestOverall?.language || existing.lastLanguage,
            now.toISOString(),
          ]
        );

        if (codeReplaced && (cleanedCode || payload.language)) {
          await client.query(
            `UPDATE solve_logs SET
              code_snippet = CASE WHEN $2 <> '' THEN $2 ELSE code_snippet END,
              language = CASE WHEN $3 <> '' THEN $3 ELSE language END
             WHERE id = (
               SELECT id FROM solve_logs WHERE problem_id = $1 ORDER BY solved_at DESC LIMIT 1
             )`,
            [existing.id, cleanedCode, payload.language || ""]
          );
        }

        await client.query("COMMIT");
        const updatedProblem = mapPgProblemRow(updateRes.rows[0]);
        const nextReviewLabel = formatRelativeDays(updatedProblem.nextReviewAt, now);
        const scoreNote =
          !codeReplaced && keptBestScore !== null && incomingScore !== null
            ? `Kept best score ${keptBestScore}/100 (new attempt ${incomingScore}/100)`
            : incomingScore !== null
            ? `Best score ${incomingScore}/100 saved`
            : `Solution updated`;

        return {
          problem: updatedProblem,
          isFirstSolve: false,
          revisionIncremented: false,
          message: `${updatedProblem.title}: ${scoreNote} · Next review ${nextReviewLabel}`,
          recommendedCycleDays: resolveCycleForProblem(
            updatedProblem.difficulty,
            cycleConfig,
            updatedProblem.customCycleDays
          ),
        };
      }

      const nextRevisionCount = existing.revisionCount + 1;
      const effectiveCustomCycle = customCycleDays ?? existing.customCycleDays;
      const schedule = computeNextRevision({
        difficulty: existing.difficulty,
        confidence,
        currentIntervalDays: existing.intervalDays,
        currentEaseFactor: existing.easeFactor,
        currentCycleStep: existing.cycleStep,
        lastSolvedAt: existing.lastSolvedAt,
        revisionCountAfter: nextRevisionCount,
        cycleConfig,
        customCycleDays: effectiveCustomCycle,
        nextIntervalOverride: payload.nextReviewDaysOverride,
        now,
      });

      const updateRes = await client.query(
        `UPDATE problems SET
          title = $2,
          leetcode_number = COALESCE($3, leetcode_number),
          url = $4,
          topics = $5::jsonb,
          description = CASE WHEN $6 <> '' THEN $6 ELSE description END,
          revision_count = $7,
          last_solved_at = $8,
          next_review_at = $9,
          cycle_step = $10,
          ease_factor = $11,
          interval_days = $12,
          custom_cycle_days = $13::jsonb,
          confidence = $14,
          notes_to_future_self = CASE WHEN $15 <> '' THEN $15 ELSE notes_to_future_self END,
          ai_summary = CASE WHEN $16 <> '' THEN $16 ELSE ai_summary END,
          tutorial_links = $17::jsonb,
          custom_fields = $18::jsonb,
          solutions = $19::jsonb,
          last_code = $20,
          last_language = $21,
          updated_at = $8
        WHERE id = $1
        RETURNING *`,
        [
          existing.id,
          payload.title.trim() || existing.title,
          payload.leetcodeNumber ?? null,
          url || existing.url,
          JSON.stringify(mergedTopics),
          cleanedDescription,
          nextRevisionCount,
          now.toISOString(),
          schedule.nextReviewAt,
          schedule.cycleStep,
          schedule.easeFactor,
          schedule.intervalDays,
          effectiveCustomCycle ? JSON.stringify(effectiveCustomCycle) : null,
          confidence,
          payload.notesToFutureSelf || "",
          payload.aiSummary || "",
          JSON.stringify(mergedLinks),
          JSON.stringify(mergedCustom),
          JSON.stringify(mergedSolutions),
          bestOverall?.code || existing.lastCode,
          bestOverall?.language || existing.lastLanguage,
        ]
      );

      await client.query(
        `INSERT INTO solve_logs (problem_id, solved_at, days_since_previous, confidence, language, code_snippet, note, source)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'manual')`,
        [
          existing.id,
          now.toISOString(),
          schedule.daysSincePrevious,
          confidence,
          payload.language || "",
          cleanedCode,
          payload.note || schedule.summaryMessage,
        ]
      );

      await client.query("COMMIT");
      return {
        problem: mapPgProblemRow(updateRes.rows[0]),
        isFirstSolve: false,
        revisionIncremented: true,
        message: schedule.summaryMessage,
        recommendedCycleDays: schedule.recommendedCycleDays,
      };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  // Local JSON fallback
  const store = await readLocalStore();
  const existingIndex = store.problems.findIndex((p) => p.slug === slug);

  if (existingIndex === -1) {
    const analysis = analyzeFirstSolve(
      difficulty,
      confidence,
      now,
      cycleConfig,
      customCycleDays,
      payload.nextReviewDaysOverride
    );
    const { list: initialSolutions } = upsertCodeSolution([], {
      language: payload.language || "",
      code: cleanedCode,
      score: incomingScore,
      runtime: payload.runtime,
      memory: payload.memory,
      runtimePercentile: payload.runtimePercentile,
      memoryPercentile: payload.memoryPercentile,
      timestamp: now.toISOString(),
    });
    const newProblem: ProblemRecord = {
      id: store.nextProblemId++,
      slug,
      leetcodeNumber: payload.leetcodeNumber ?? null,
      title: payload.title.trim(),
      url,
      difficulty,
      topics,
      description: cleanedDescription,
      revisionCount: 1,
      firstSolvedAt: now.toISOString(),
      lastSolvedAt: now.toISOString(),
      nextReviewAt: analysis.nextReviewAt,
      cycleStep: analysis.cycleStep,
      easeFactor: analysis.easeFactor,
      intervalDays: analysis.intervalDays,
      customCycleDays,
      confidence,
      notesToFutureSelf: payload.notesToFutureSelf || "",
      aiSummary: payload.aiSummary || "",
      tutorialLinks: payload.tutorialLinks || [],
      customFields: payload.customFields || {},
      solutions: initialSolutions,
      lastCode: cleanedCode,
      lastLanguage: payload.language || "",
      updatedAt: now.toISOString(),
    };
    store.problems.push(newProblem);
    store.solveLogs.push({
      id: store.nextLogId++,
      problemId: newProblem.id,
      solvedAt: now.toISOString(),
      daysSincePrevious: null,
      confidence,
      language: payload.language || "",
      codeSnippet: cleanedCode,
      note: payload.note || "First solve logged",
      source: "manual",
    });
    await writeLocalStore(store);
    return {
      problem: newProblem,
      isFirstSolve: true,
      revisionIncremented: false,
      message: analysis.summaryMessage,
      recommendedCycleDays: analysis.recommendedCycleDays,
    };
  }

  const existing = store.problems[existingIndex];
  const dueNow = isDueForReview(existing.nextReviewAt, now);

  const mergedTopics = topics.length > 0 ? topics : existing.topics;
  const mergedLinks =
    payload.tutorialLinks && payload.tutorialLinks.length > 0
      ? [...existing.tutorialLinks, ...payload.tutorialLinks]
      : existing.tutorialLinks;
  const mergedCustom =
    payload.customFields && Object.keys(payload.customFields).length > 0
      ? { ...existing.customFields, ...payload.customFields }
      : existing.customFields;

  const { list: mergedSolutions, replaced: codeReplaced, keptBestScore } = upsertCodeSolution(
    existing.solutions,
    {
      language: payload.language || "",
      code: cleanedCode,
      score: incomingScore,
      runtime: payload.runtime,
      memory: payload.memory,
      runtimePercentile: payload.runtimePercentile,
      memoryPercentile: payload.memoryPercentile,
      timestamp: now.toISOString(),
    }
  );
  const bestOverall = pickBestSolution(mergedSolutions);

  if (!dueNow) {
    const updatedWithoutRevision: ProblemRecord = {
      ...existing,
      title: payload.title.trim() || existing.title,
      leetcodeNumber: payload.leetcodeNumber ?? existing.leetcodeNumber,
      url: url || existing.url,
      topics: mergedTopics,
      description: cleanedDescription || existing.description,
      notesToFutureSelf: payload.notesToFutureSelf || existing.notesToFutureSelf,
      aiSummary: payload.aiSummary || existing.aiSummary,
      tutorialLinks: mergedLinks,
      customFields: mergedCustom,
      solutions: mergedSolutions,
      lastCode: bestOverall?.code || existing.lastCode,
      lastLanguage: bestOverall?.language || existing.lastLanguage,
      updatedAt: now.toISOString(),
    };

    store.problems[existingIndex] = updatedWithoutRevision;

    if (codeReplaced && (cleanedCode || payload.language)) {
      for (let i = store.solveLogs.length - 1; i >= 0; i--) {
        if (store.solveLogs[i].problemId === existing.id) {
          store.solveLogs[i] = {
            ...store.solveLogs[i],
            codeSnippet: cleanedCode || store.solveLogs[i].codeSnippet,
            language: payload.language || store.solveLogs[i].language,
          };
          break;
        }
      }
    }

    await writeLocalStore(store);

    const nextReviewLabel = formatRelativeDays(updatedWithoutRevision.nextReviewAt, now);
    const scoreNote =
      !codeReplaced && keptBestScore !== null && incomingScore !== null
        ? `Kept best score ${keptBestScore}/100 (new attempt ${incomingScore}/100)`
        : incomingScore !== null
        ? `Best score ${incomingScore}/100 saved`
        : `Solution updated`;

    return {
      problem: updatedWithoutRevision,
      isFirstSolve: false,
      revisionIncremented: false,
      message: `${updatedWithoutRevision.title}: ${scoreNote} · Next review ${nextReviewLabel}`,
      recommendedCycleDays: resolveCycleForProblem(
        updatedWithoutRevision.difficulty,
        cycleConfig,
        updatedWithoutRevision.customCycleDays
      ),
    };
  }

  const nextRevisionCount = existing.revisionCount + 1;
  const effectiveCustomCycle = customCycleDays ?? existing.customCycleDays ?? null;
  const schedule = computeNextRevision({
    difficulty: existing.difficulty,
    confidence,
    currentIntervalDays: existing.intervalDays,
    currentEaseFactor: existing.easeFactor,
    currentCycleStep: existing.cycleStep,
    lastSolvedAt: existing.lastSolvedAt,
    revisionCountAfter: nextRevisionCount,
    cycleConfig,
    customCycleDays: effectiveCustomCycle,
    nextIntervalOverride: payload.nextReviewDaysOverride,
    now,
  });

  const updated: ProblemRecord = {
    ...existing,
    title: payload.title.trim() || existing.title,
    leetcodeNumber: payload.leetcodeNumber ?? existing.leetcodeNumber,
    url: url || existing.url,
    topics: mergedTopics,
    description: cleanedDescription || existing.description,
    revisionCount: nextRevisionCount,
    lastSolvedAt: now.toISOString(),
    nextReviewAt: schedule.nextReviewAt,
    cycleStep: schedule.cycleStep,
    easeFactor: schedule.easeFactor,
    intervalDays: schedule.intervalDays,
    customCycleDays: effectiveCustomCycle,
    confidence,
    notesToFutureSelf: payload.notesToFutureSelf || existing.notesToFutureSelf,
    aiSummary: payload.aiSummary || existing.aiSummary,
    tutorialLinks: mergedLinks,
    customFields: mergedCustom,
    solutions: mergedSolutions,
    lastCode: bestOverall?.code || existing.lastCode,
    lastLanguage: bestOverall?.language || existing.lastLanguage,
    updatedAt: now.toISOString(),
  };

  store.problems[existingIndex] = updated;
  store.solveLogs.push({
    id: store.nextLogId++,
    problemId: updated.id,
    solvedAt: now.toISOString(),
    daysSincePrevious: schedule.daysSincePrevious,
    confidence,
    language: payload.language || "",
    codeSnippet: cleanedCode,
    note: payload.note || schedule.summaryMessage,
    source: "manual",
  });
  await writeLocalStore(store);

  return {
    problem: updated,
    isFirstSolve: false,
    revisionIncremented: true,
    message: schedule.summaryMessage,
    recommendedCycleDays: schedule.recommendedCycleDays,
  };
}

export async function updateProblemById(
  id: number,
  patch: ProblemPatchPayload
): Promise<{ problem: ProblemRecord | null; message?: string }> {
  const now = new Date();
  const cycleConfig = await getCycleConfig();
  const pool = await getReadyPool();

  if (pool) {
    const existingRes = await pool.query(`SELECT * FROM problems WHERE id = $1`, [id]);
    if (existingRes.rows.length === 0) return { problem: null };
    const existing = mapPgProblemRow(existingRes.rows[0]);

    const targetDifficulty = patch.difficulty ?? existing.difficulty;
    const difficultyChanged =
      patch.difficulty !== undefined && patch.difficulty !== existing.difficulty;

    let revisionCount = existing.revisionCount;
    let lastSolvedAt = existing.lastSolvedAt;
    let nextReviewAt = existing.nextReviewAt;
    let cycleStep = existing.cycleStep;
    let easeFactor = existing.easeFactor;
    let intervalDays = existing.intervalDays;
    const confidence = patch.confidence ?? existing.confidence;
    const nextCustomCycle =
      patch.customCycleDays !== undefined
        ? patch.customCycleDays
          ? sanitizeCycleArray(patch.customCycleDays, cycleConfig[targetDifficulty])
          : null
        : existing.customCycleDays;
    let message: string | undefined;

    if (patch.markRevised) {
      revisionCount = existing.revisionCount + 1;
      const schedule = computeNextRevision({
        difficulty: targetDifficulty,
        confidence,
        currentIntervalDays: existing.intervalDays,
        currentEaseFactor: existing.easeFactor,
        currentCycleStep: existing.cycleStep,
        lastSolvedAt: existing.lastSolvedAt,
        revisionCountAfter: revisionCount,
        cycleConfig,
        customCycleDays: nextCustomCycle,
        nextIntervalOverride: patch.nextReviewDaysOverride,
        now,
      });
      lastSolvedAt = now.toISOString();
      nextReviewAt = schedule.nextReviewAt;
      cycleStep = schedule.cycleStep;
      easeFactor = schedule.easeFactor;
      intervalDays = schedule.intervalDays;
      message = schedule.summaryMessage;

      await pool.query(
        `INSERT INTO solve_logs (problem_id, solved_at, days_since_previous, confidence, language, code_snippet, note, source)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'manual')`,
        [
          id,
          now.toISOString(),
          schedule.daysSincePrevious,
          confidence,
          patch.language || existing.lastLanguage,
          patch.code || "",
          patch.note || schedule.summaryMessage,
        ]
      );
    } else if (patch.nextReviewDaysOverride && patch.nextReviewDaysOverride >= 1) {
      intervalDays = Math.min(365, Math.round(patch.nextReviewDaysOverride));
      nextReviewAt = addDays(now, intervalDays).toISOString();
      message = `Next review rescheduled to ${intervalDays} day${
        intervalDays === 1 ? "" : "s"
      } from today.`;
    } else if (difficultyChanged) {
      const newCycle = resolveCycleForProblem(targetDifficulty, cycleConfig, nextCustomCycle);
      const stepIndex = Math.min(existing.cycleStep, newCycle.length - 1);
      intervalDays = newCycle[stepIndex] ?? newCycle[0];
      nextReviewAt = addDays(new Date(existing.lastSolvedAt), intervalDays).toISOString();
      message = `Difficulty updated to ${targetDifficulty}. Schedule adjusted to +${intervalDays}d.`;
    }

    const updatedSolutions =
      patch.code !== undefined
        ? upsertCodeSolution(existing.solutions, {
            language: patch.language || existing.lastLanguage,
            code: cleanCapturedText(patch.code),
            score: null,
            timestamp: now.toISOString(),
          }).list
        : existing.solutions;

    const res = await pool.query(
      `UPDATE problems SET
        title = $2,
        leetcode_number = $3,
        url = $4,
        difficulty = $5,
        topics = $6::jsonb,
        description = $7,
        notes_to_future_self = $8,
        ai_summary = $9,
        tutorial_links = $10::jsonb,
        custom_fields = $11::jsonb,
        revision_count = $12,
        last_solved_at = $13,
        next_review_at = $14,
        cycle_step = $15,
        ease_factor = $16,
        interval_days = $17,
        custom_cycle_days = $18::jsonb,
        confidence = $19,
        solutions = $20::jsonb,
        last_code = $21,
        last_language = $22,
        updated_at = $23
      WHERE id = $1
      RETURNING *`,
      [
        id,
        patch.title ?? existing.title,
        patch.leetcodeNumber !== undefined ? patch.leetcodeNumber : existing.leetcodeNumber,
        patch.url ?? existing.url,
        targetDifficulty,
        JSON.stringify(patch.topics ?? existing.topics),
        patch.description ?? existing.description,
        patch.notesToFutureSelf ?? existing.notesToFutureSelf,
        patch.aiSummary ?? existing.aiSummary,
        JSON.stringify(patch.tutorialLinks ?? existing.tutorialLinks),
        JSON.stringify(patch.customFields ?? existing.customFields),
        revisionCount,
        lastSolvedAt,
        nextReviewAt,
        cycleStep,
        easeFactor,
        intervalDays,
        nextCustomCycle ? JSON.stringify(nextCustomCycle) : null,
        confidence,
        JSON.stringify(updatedSolutions),
        patch.code ?? existing.lastCode,
        patch.language ?? existing.lastLanguage,
        now.toISOString(),
      ]
    );

    return { problem: mapPgProblemRow(res.rows[0]), message };
  }

  const store = await readLocalStore();
  const idx = store.problems.findIndex((p) => p.id === id);
  if (idx === -1) return { problem: null };
  const existing = store.problems[idx];

  const targetDifficulty = patch.difficulty ?? existing.difficulty;
  const difficultyChanged =
    patch.difficulty !== undefined && patch.difficulty !== existing.difficulty;

  let revisionCount = existing.revisionCount;
  let lastSolvedAt = existing.lastSolvedAt;
  let nextReviewAt = existing.nextReviewAt;
  let cycleStep = existing.cycleStep;
  let easeFactor = existing.easeFactor;
  let intervalDays = existing.intervalDays;
  const confidence = patch.confidence ?? existing.confidence;
  const nextCustomCycle =
    patch.customCycleDays !== undefined
      ? patch.customCycleDays
        ? sanitizeCycleArray(patch.customCycleDays, cycleConfig[targetDifficulty])
        : null
      : (existing.customCycleDays ?? null);
  let message: string | undefined;

  if (patch.markRevised) {
    revisionCount = existing.revisionCount + 1;
    const schedule = computeNextRevision({
      difficulty: targetDifficulty,
      confidence,
      currentIntervalDays: existing.intervalDays,
      currentEaseFactor: existing.easeFactor,
      currentCycleStep: existing.cycleStep,
      lastSolvedAt: existing.lastSolvedAt,
      revisionCountAfter: revisionCount,
      cycleConfig,
      customCycleDays: nextCustomCycle,
      nextIntervalOverride: patch.nextReviewDaysOverride,
      now,
    });
    lastSolvedAt = now.toISOString();
    nextReviewAt = schedule.nextReviewAt;
    cycleStep = schedule.cycleStep;
    easeFactor = schedule.easeFactor;
    intervalDays = schedule.intervalDays;
    message = schedule.summaryMessage;

    store.solveLogs.push({
      id: store.nextLogId++,
      problemId: id,
      solvedAt: now.toISOString(),
      daysSincePrevious: schedule.daysSincePrevious,
      confidence,
      language: patch.language || existing.lastLanguage,
      codeSnippet: patch.code || "",
      note: patch.note || schedule.summaryMessage,
      source: "manual",
    });
  } else if (patch.nextReviewDaysOverride && patch.nextReviewDaysOverride >= 1) {
    intervalDays = Math.min(365, Math.round(patch.nextReviewDaysOverride));
    nextReviewAt = addDays(now, intervalDays).toISOString();
    message = `Next review rescheduled to ${intervalDays} day${
      intervalDays === 1 ? "" : "s"
    } from today.`;
  } else if (difficultyChanged) {
    const newCycle = resolveCycleForProblem(targetDifficulty, cycleConfig, nextCustomCycle);
    const stepIndex = Math.min(existing.cycleStep, newCycle.length - 1);
    intervalDays = newCycle[stepIndex] ?? newCycle[0];
    nextReviewAt = addDays(new Date(existing.lastSolvedAt), intervalDays).toISOString();
    message = `Difficulty updated to ${targetDifficulty}. Schedule adjusted to +${intervalDays}d.`;
  }

  const updated: ProblemRecord = {
    ...existing,
    title: patch.title ?? existing.title,
    leetcodeNumber:
      patch.leetcodeNumber !== undefined ? patch.leetcodeNumber : existing.leetcodeNumber,
    url: patch.url ?? existing.url,
    difficulty: targetDifficulty,
    topics: patch.topics ?? existing.topics,
    description: patch.description ?? existing.description,
    notesToFutureSelf: patch.notesToFutureSelf ?? existing.notesToFutureSelf,
    aiSummary: patch.aiSummary ?? existing.aiSummary,
    tutorialLinks: patch.tutorialLinks ?? existing.tutorialLinks,
    customFields: patch.customFields ?? existing.customFields,
    revisionCount,
    lastSolvedAt,
    nextReviewAt,
    cycleStep,
    easeFactor,
    intervalDays,
    customCycleDays: nextCustomCycle,
    confidence,
    solutions:
      patch.code !== undefined
        ? upsertCodeSolution(existing.solutions, {
            language: patch.language || existing.lastLanguage,
            code: cleanCapturedText(patch.code),
            score: null,
            timestamp: now.toISOString(),
          }).list
        : existing.solutions,
    lastCode: patch.code ?? existing.lastCode,
    lastLanguage: patch.language ?? existing.lastLanguage,
    updatedAt: now.toISOString(),
  };

  store.problems[idx] = updated;
  await writeLocalStore(store);
  return { problem: updated, message };
}

export async function getProblemLogs(problemId: number): Promise<SolveLog[]> {
  const pool = await getReadyPool();
  if (pool) {
    const res = await pool.query(
      `SELECT * FROM solve_logs WHERE problem_id = $1 ORDER BY solved_at DESC`,
      [problemId]
    );
    return res.rows.map((r) => mapPgLogRow(r));
  }
  const store = await readLocalStore();
  return store.solveLogs
    .filter((l) => l.problemId === problemId)
    .sort((a, b) => new Date(b.solvedAt).getTime() - new Date(a.solvedAt).getTime());
}

export async function listAllSolveLogs(): Promise<SolveLog[]> {
  const pool = await getReadyPool();
  if (pool) {
    const res = await pool.query(`SELECT * FROM solve_logs ORDER BY solved_at DESC`);
    return res.rows.map((r) => mapPgLogRow(r));
  }
  const store = await readLocalStore();
  return [...store.solveLogs].sort(
    (a, b) => new Date(b.solvedAt).getTime() - new Date(a.solvedAt).getTime()
  );
}

export async function deleteProblemById(id: number): Promise<boolean> {
  const pool = await getReadyPool();
  if (pool) {
    const res = await pool.query(`DELETE FROM problems WHERE id = $1`, [id]);
    return (res.rowCount ?? 0) > 0;
  }
  const store = await readLocalStore();
  const prevLen = store.problems.length;
  store.problems = store.problems.filter((p) => p.id !== id);
  store.solveLogs = store.solveLogs.filter((l) => l.problemId !== id);
  if (store.problems.length !== prevLen) {
    await writeLocalStore(store);
    return true;
  }
  return false;
}
