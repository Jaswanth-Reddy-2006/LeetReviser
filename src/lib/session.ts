import crypto from "crypto";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { getReadyPgPool } from "./db";

export interface AllowedUser {
  email: string;
  passcode: string;
  name: string;
  role: "owner" | "member";
}

export interface SessionUser {
  email: string;
  name: string;
  role: "owner" | "member";
}

const SESSION_COOKIE = "leetreviser_session";

declare global {
  // eslint-disable-next-line no-var
  var __leetreviserMemoryUsers: AllowedUser[] | undefined;
}

function getSessionSecret(): string {
  return process.env.LEETREVISER_SECRET || "leetreviser-local-session-secret-key";
}

function parseEnvUsers(): AllowedUser[] | null {
  const raw = (process.env.LEETREVISER_USERS || "").trim();
  if (!raw) return null;
  const users: AllowedUser[] = [];
  for (const entry of raw.split(",")) {
    const [emailPart, passPart, namePart] = entry.split(":").map((s) => s.trim());
    if (emailPart && passPart) {
      users.push({
        email: emailPart.toLowerCase(),
        passcode: passPart,
        name: namePart || emailPart.split("@")[0],
        role: users.length === 0 ? "owner" : "member",
      });
    }
  }
  return users.length > 0 ? users : null;
}

export async function getAllowedUsers(): Promise<AllowedUser[]> {
  const envUsers = parseEnvUsers();
  if (envUsers) return envUsers;

  const pool = await getReadyPgPool();
  if (pool) {
    const res = await pool.query(
      `SELECT email, passcode, name, role FROM allowed_users ORDER BY created_at ASC`
    );
    return res.rows.map((r) => ({
      email: String(r.email).toLowerCase(),
      passcode: String(r.passcode),
      name: String(r.name),
      role: r.role === "owner" ? "owner" : "member",
    }));
  }

  return globalThis.__leetreviserMemoryUsers || [];
}

export async function saveAllowedUsers(users: AllowedUser[]): Promise<AllowedUser[]> {
  const pool = await getReadyPgPool();
  if (pool) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(`DELETE FROM allowed_users`);
      for (const u of users) {
        await client.query(
          `INSERT INTO allowed_users (email, passcode, name, role)
           VALUES ($1, $2, $3, $4)`,
          [u.email.toLowerCase(), u.passcode, u.name, u.role]
        );
      }
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
    return users;
  }

  globalThis.__leetreviserMemoryUsers = users;
  return users;
}

export function createSessionToken(user: SessionUser): string {
  const payload = Buffer.from(
    JSON.stringify({
      email: user.email,
      name: user.name,
      role: user.role,
      exp: Date.now() + 1000 * 60 * 60 * 24 * 30,
    }),
    "utf8"
  ).toString("base64url");

  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");

  return `${payload}.${sig}`;
}

export function verifySessionToken(token?: string | null): SessionUser | null {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;

  const expected = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      email: string;
      name: string;
      role: "owner" | "member";
      exp: number;
    };
    if (!data.email || Date.now() > data.exp) return null;
    return { email: data.email, name: data.name, role: data.role };
  } catch {
    return null;
  }
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  return verifySessionToken(token);
}

export function getSessionCookieOptions(req: NextRequest, maxAge = 60 * 60 * 24 * 30) {
  const isHttps =
    req.nextUrl.protocol === "https:" ||
    req.headers.get("x-forwarded-proto") === "https";

  return {
    httpOnly: true,
    sameSite: (isHttps ? "none" : "lax") as "none" | "lax",
    secure: isHttps,
    path: "/",
    maxAge,
  };
}

export const SESSION_COOKIE_NAME = SESSION_COOKIE;
