import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { cookies } from "next/headers";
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

const USERS_FILE = path.join(process.cwd(), "data", "leetreviser-users.json");
const SESSION_COOKIE = "leetreviser_session";
const DEFAULT_OWNER: AllowedUser = {
  email: "admin@leetreviser.app",
  passcode: "leet123",
  name: "Owner",
  role: "owner",
};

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

async function readLocalUsersFile(): Promise<AllowedUser[] | null> {
  try {
    const raw = await fs.readFile(USERS_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as AllowedUser[];
    }
  } catch {
    // Not found
  }
  return null;
}

export async function getAllowedUsers(): Promise<AllowedUser[]> {
  const envUsers = parseEnvUsers();
  if (envUsers) return envUsers;

  const pool = await getReadyPgPool();
  if (pool) {
    const res = await pool.query(
      `SELECT email, passcode, name, role FROM allowed_users ORDER BY created_at ASC`
    );
    if (res.rows.length > 0) {
      return res.rows.map((r) => ({
        email: String(r.email).toLowerCase(),
        passcode: String(r.passcode),
        name: String(r.name),
        role: r.role === "owner" ? "owner" : "member",
      }));
    }

    // Seed Neon allowed_users from local file if present, otherwise DEFAULT_OWNER
    const seedList = (await readLocalUsersFile()) ?? [DEFAULT_OWNER];
    for (const u of seedList) {
      await pool.query(
        `INSERT INTO allowed_users (email, passcode, name, role)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (email) DO NOTHING`,
        [u.email.toLowerCase(), u.passcode, u.name, u.role]
      );
    }
    return seedList;
  }

  const localUsers = await readLocalUsersFile();
  if (localUsers) return localUsers;

  await fs.mkdir(path.dirname(USERS_FILE), { recursive: true });
  await fs.writeFile(USERS_FILE, JSON.stringify([DEFAULT_OWNER], null, 2), "utf8");
  return [DEFAULT_OWNER];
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

  await fs.mkdir(path.dirname(USERS_FILE), { recursive: true });
  await fs.writeFile(USERS_FILE, JSON.stringify(users, null, 2), "utf8");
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

export const SESSION_COOKIE_NAME = SESSION_COOKIE;
