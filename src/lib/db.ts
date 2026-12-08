import { Pool } from "pg";

declare global {
  // eslint-disable-next-line no-var
  var __leetreviserPgPool: Pool | undefined;
  // eslint-disable-next-line no-var
  var __leetreviserSchemaPromise: Promise<void> | undefined;
}

export function getDatabaseUrl(): string | null {
  const url =
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.NEON_DATABASE_URL ||
    "";
  return url.trim() ? url.trim() : null;
}

export function getPgPool(): Pool | null {
  const connectionString = getDatabaseUrl();
  if (!connectionString) return null;

  if (!globalThis.__leetreviserPgPool) {
    const isLocalHost =
      connectionString.includes("localhost") || connectionString.includes("127.0.0.1");

    globalThis.__leetreviserPgPool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ssl: isLocalHost ? undefined : { rejectUnauthorized: false },
    });
  }

  return globalThis.__leetreviserPgPool;
}

export async function ensurePostgresSchema(pool: Pool): Promise<void> {
  if (!globalThis.__leetreviserSchemaPromise) {
    globalThis.__leetreviserSchemaPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS problems (
          id SERIAL PRIMARY KEY,
          user_email TEXT NOT NULL DEFAULT '',
          slug TEXT NOT NULL,
          leetcode_number INTEGER,
          title TEXT NOT NULL,
          url TEXT NOT NULL,
          difficulty TEXT NOT NULL CHECK (difficulty IN ('Easy', 'Medium', 'Hard')),
          topics JSONB NOT NULL DEFAULT '[]'::jsonb,
          description TEXT NOT NULL DEFAULT '',
          revision_count INTEGER NOT NULL DEFAULT 1,
          first_solved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          last_solved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          next_review_at TIMESTAMPTZ NOT NULL,
          cycle_step INTEGER NOT NULL DEFAULT 0,
          ease_factor DOUBLE PRECISION NOT NULL DEFAULT 2.5,
          interval_days INTEGER NOT NULL DEFAULT 2,
          custom_cycle_days JSONB,
          confidence TEXT NOT NULL DEFAULT 'medium' CHECK (confidence IN ('easy', 'medium', 'hard')),
          notes_to_future_self TEXT NOT NULL DEFAULT '',
          ai_summary TEXT NOT NULL DEFAULT '',
          tutorial_links JSONB NOT NULL DEFAULT '[]'::jsonb,
          custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb,
          solutions JSONB NOT NULL DEFAULT '[]'::jsonb,
          last_code TEXT NOT NULL DEFAULT '',
          last_language TEXT NOT NULL DEFAULT '',
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        ALTER TABLE problems ADD COLUMN IF NOT EXISTS user_email TEXT NOT NULL DEFAULT '';
        ALTER TABLE problems ADD COLUMN IF NOT EXISTS custom_cycle_days JSONB;
        ALTER TABLE problems ADD COLUMN IF NOT EXISTS solutions JSONB NOT NULL DEFAULT '[]'::jsonb;
        ALTER TABLE problems DROP CONSTRAINT IF EXISTS problems_slug_key;

        CREATE TABLE IF NOT EXISTS solve_logs (
          id SERIAL PRIMARY KEY,
          user_email TEXT NOT NULL DEFAULT '',
          problem_id INTEGER NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
          solved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          days_since_previous INTEGER,
          confidence TEXT NOT NULL DEFAULT 'medium' CHECK (confidence IN ('easy', 'medium', 'hard')),
          language TEXT NOT NULL DEFAULT '',
          code_snippet TEXT NOT NULL DEFAULT '',
          note TEXT NOT NULL DEFAULT '',
          source TEXT NOT NULL DEFAULT 'manual'
        );

        ALTER TABLE solve_logs ADD COLUMN IF NOT EXISTS user_email TEXT NOT NULL DEFAULT '';

        CREATE TABLE IF NOT EXISTS user_settings (
          user_email TEXT NOT NULL,
          key TEXT NOT NULL,
          value JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (user_email, key)
        );

        CREATE TABLE IF NOT EXISTS allowed_users (
          email TEXT PRIMARY KEY,
          passcode TEXT NOT NULL,
          name TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE UNIQUE INDEX IF NOT EXISTS idx_problems_user_slug ON problems (user_email, slug);
        CREATE INDEX IF NOT EXISTS idx_problems_user_review ON problems (user_email, next_review_at ASC);
        CREATE INDEX IF NOT EXISTS idx_problems_user_solved ON problems (user_email, last_solved_at DESC);
        CREATE INDEX IF NOT EXISTS idx_solve_logs_user_problem ON solve_logs (user_email, problem_id, solved_at DESC);
      `);
    })().catch((err) => {
      globalThis.__leetreviserSchemaPromise = undefined;
      throw err;
    });
  }

  return globalThis.__leetreviserSchemaPromise;
}

export async function getReadyPgPool(): Promise<Pool | null> {
  const pool = getPgPool();
  if (!pool) return null;
  await ensurePostgresSchema(pool);
  return pool;
}
