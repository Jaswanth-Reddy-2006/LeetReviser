import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  createSessionToken,
  getAllowedUsers,
  SESSION_COOKIE_NAME,
} from "@/lib/session";

interface RateLimitEntry {
  failures: number;
  resetAt: number;
}

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

declare global {
  // eslint-disable-next-line no-var
  var __leetreviserLoginAttempts: Map<string, RateLimitEntry> | undefined;
}

function getLimiterMap(): Map<string, RateLimitEntry> {
  if (!globalThis.__leetreviserLoginAttempts) {
    globalThis.__leetreviserLoginAttempts = new Map();
  }
  return globalThis.__leetreviserLoginAttempts;
}

function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "unknown";
}

function safeComparePasscode(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const limiter = getLimiterMap();
  const now = Date.now();

  try {
    const body = (await req.json()) as { email?: string; passcode?: string };
    const email = (body.email || "").trim().toLowerCase();
    const passcode = (body.passcode || "").trim();
    const limitKey = `${ip}:${email || "*"}`;

    const existingLimit = limiter.get(limitKey);
    if (existingLimit && existingLimit.resetAt > now && existingLimit.failures >= MAX_ATTEMPTS) {
      const retryAfterSec = Math.max(1, Math.ceil((existingLimit.resetAt - now) / 1000));
      return NextResponse.json(
        {
          error: `Too many failed login attempts. Try again in ${Math.ceil(
            retryAfterSec / 60
          )} minute(s).`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(retryAfterSec) },
        }
      );
    }

    const users = await getAllowedUsers();
    const matched = users.find(
      (u) => u.email.toLowerCase() === email && safeComparePasscode(u.passcode, passcode)
    );

    if (!matched) {
      const current =
        existingLimit && existingLimit.resetAt > now
          ? existingLimit
          : { failures: 0, resetAt: now + WINDOW_MS };
      current.failures += 1;
      limiter.set(limitKey, current);

      const remaining = Math.max(0, MAX_ATTEMPTS - current.failures);
      return NextResponse.json(
        {
          error:
            remaining > 0
              ? `Invalid email or access passcode (${remaining} attempt${
                  remaining === 1 ? "" : "s"
                } left)`
              : "Too many failed login attempts. Try again in 15 minutes.",
        },
        { status: remaining > 0 ? 401 : 429 }
      );
    }

    limiter.delete(limitKey);

    const token = createSessionToken({
      email: matched.email,
      name: matched.name,
      role: matched.role,
    });

    const res = NextResponse.json({
      user: { email: matched.email, name: matched.name, role: matched.role },
    });

    const isHttps =
      req.nextUrl.protocol === "https:" ||
      req.headers.get("x-forwarded-proto") === "https";

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });

    return res;
  } catch {
    return NextResponse.json({ error: "Login failed" }, { status: 500 });
  }
}
