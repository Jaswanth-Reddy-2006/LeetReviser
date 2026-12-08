"use client";

import { useState } from "react";
import {
  CalendarRange,
  Clock3,
  Code2,
  Eye,
  EyeOff,
  FileText,
  Lock,
  RefreshCw,
  Video,
} from "lucide-react";
import { Logo } from "@/components/Logo";

interface LandingViewProps {
  onAuthenticated: () => Promise<void> | void;
}

export function LandingView({ onAuthenticated }: LandingViewProps) {
  const [email, setEmail] = useState("");
  const [passcode, setPasscode] = useState("");
  const [showPasscode, setShowPasscode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, passcode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid credentials");
        return;
      }
      await onAuthenticated();
    } catch {
      setError("Unable to reach server");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#1A1A1A] text-[#EFF1F6]">
      {/* Subtle Ambient Glow */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-24 -top-24 h-96 w-96 rounded-full bg-[#FFA116]/10 blur-3xl" />
        <div className="absolute -right-24 top-1/3 h-80 w-80 rounded-full bg-[#00B8A3]/8 blur-3xl" />
      </div>

      <header className="relative z-10 border-b border-[#333333] bg-[#222222]/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <Logo size={34} />
            <span className="text-base font-bold tracking-tight text-[#EFF1F6]">
              LeetReviser
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#383838] bg-[#282828] px-3 py-1 text-xs font-semibold text-[#9CA3AF]">
            <Lock className="h-3 w-3 text-[#FFA116]" />
            Invite-Only Access
          </span>
        </div>
      </header>

      <main className="relative z-10 mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:py-20">
        {/* Hero */}
        <section className="space-y-6 lg:col-span-7">
          <h1 className="text-3xl font-extrabold tracking-tight text-[#EFF1F6] sm:text-5xl sm:leading-[1.12]">
            Never forget a solved{" "}
            <span className="text-[#FFA116]">LeetCode</span> problem again.
          </h1>
          <p className="max-w-xl text-sm leading-relaxed text-[#9CA3AF] sm:text-base">
            LeetReviser automatically tracks every accepted LeetCode solve, schedules your
            custom Easy, Medium, and Hard revision cycles in the background, and keeps your
            YouTube tutorials, AI insights, and notes to your future self in one place.
          </p>

          <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-3">
            <div className="rounded-xl border border-[#383838] bg-[#282828]/90 p-4 space-y-1.5 transition hover:border-[#FFA116]/40">
              <RefreshCw className="h-4 w-4 text-[#FFA116]" />
              <div className="text-xs font-bold text-[#EFF1F6]">Auto Revision Tracking</div>
              <p className="text-xs leading-relaxed text-[#9CA3AF]">
                Re-tag any question Easy, Medium, or Hard to match how it feels to you.
              </p>
            </div>
            <div className="rounded-xl border border-[#383838] bg-[#282828]/90 p-4 space-y-1.5 transition hover:border-[#FFA116]/40">
              <Video className="h-4 w-4 text-[#FFA116]" />
              <div className="text-xs font-bold text-[#EFF1F6]">YouTube & Notes</div>
              <p className="text-xs leading-relaxed text-[#9CA3AF]">
                Watch linked tutorials, save ChatGPT takeaways, and record notes for later.
              </p>
            </div>
            <div className="rounded-xl border border-[#383838] bg-[#282828]/90 p-4 space-y-1.5 transition hover:border-[#FFA116]/40">
              <CalendarRange className="h-4 w-4 text-[#FFA116]" />
              <div className="text-xs font-bold text-[#EFF1F6]">Custom Revision Cycles</div>
              <p className="text-xs leading-relaxed text-[#9CA3AF]">
                Set your own Easy, Medium, and Hard review intervals anytime in Settings.
              </p>
            </div>
          </div>

          {/* UI-Based How LeetReviser Works Flow */}
          <div className="rounded-2xl border border-[#333333] bg-[#222222]/90 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#FFA116]">
                How LeetReviser Works
              </span>
              <span className="rounded-full border border-[#383838] bg-[#282828] px-2.5 py-0.5 text-[11px] font-medium text-[#9CA3AF]">
                Isolated Private Workspace
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-[#383838] bg-[#1E1E1E] p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="rounded-md bg-[#2E2518] px-2 py-0.5 font-mono text-[10px] font-bold text-[#FFA116]">
                    01
                  </span>
                  <Code2 className="h-3.5 w-3.5 text-[#00B8A3]" />
                </div>
                <div className="text-xs font-bold text-[#EFF1F6]">Solve &amp; Capture</div>
                <p className="text-[11px] leading-relaxed text-[#9CA3AF]">
                  Accepted LeetCode solves are logged with the highest-scoring solution per language.
                </p>
              </div>

              <div className="rounded-xl border border-[#383838] bg-[#1E1E1E] p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="rounded-md bg-[#2E2518] px-2 py-0.5 font-mono text-[10px] font-bold text-[#FFA116]">
                    02
                  </span>
                  <Clock3 className="h-3.5 w-3.5 text-[#FFA116]" />
                </div>
                <div className="text-xs font-bold text-[#EFF1F6]">Adaptive Schedule</div>
                <p className="text-[11px] leading-relaxed text-[#9CA3AF]">
                  Due-date reviews advance your revision count and plan the next cycle from completion.
                </p>
              </div>

              <div className="rounded-xl border border-[#383838] bg-[#1E1E1E] p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="rounded-md bg-[#2E2518] px-2 py-0.5 font-mono text-[10px] font-bold text-[#FFA116]">
                    03
                  </span>
                  <FileText className="h-3.5 w-3.5 text-[#00B8A3]" />
                </div>
                <div className="text-xs font-bold text-[#EFF1F6]">Review &amp; Export</div>
                <p className="text-[11px] leading-relaxed text-[#9CA3AF]">
                  Revisit notes and inline tutorials, then export clean topic-filtered PDF sheets.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Sign In Card (Invite-Only, No Registration) */}
        <section className="lg:col-span-5">
          <div className="relative overflow-hidden rounded-2xl border border-[#383838] bg-[#282828] p-6 shadow-2xl sm:p-8">
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#FFA116] via-[#FFB340] to-[#00B8A3]" />

            <div className="mb-6 space-y-1 pt-1">
              <h2 className="text-xl font-bold text-[#EFF1F6]">Sign in to LeetReviser</h2>
              <p className="text-xs text-[#9CA3AF]">
                Private workspace. Access is granted directly by the owner.
              </p>
            </div>

            {error && (
              <div className="mb-4 rounded-lg border border-[#4F212B] bg-[#2E161C] px-3.5 py-2.5 text-xs font-medium text-[#FF375F]">
                {error}
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#9CA3AF]">
                  Email
                </label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] px-3.5 py-2.5 text-sm text-[#EFF1F6] placeholder:text-[#6B7280] transition focus:border-[#FFA116] focus:outline-none focus:ring-2 focus:ring-[#FFA116]/20"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#9CA3AF]">
                  Access Passcode
                </label>
                <div className="relative">
                  <input
                    required
                    type={showPasscode ? "text" : "password"}
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder="Enter your passcode"
                    className="w-full rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] px-3.5 py-2.5 pr-10 text-sm text-[#EFF1F6] placeholder:text-[#6B7280] transition focus:border-[#FFA116] focus:outline-none focus:ring-2 focus:ring-[#FFA116]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasscode((prev) => !prev)}
                    aria-label={showPasscode ? "Hide passcode" : "Show passcode"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] transition hover:text-[#EFF1F6]"
                  >
                    {showPasscode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                disabled={loading}
                type="submit"
                className="w-full rounded-lg bg-[#FFA116] px-4 py-2.5 text-sm font-bold text-[#1A1A1A] transition hover:bg-[#FFB340] disabled:opacity-50"
              >
                {loading ? "Signing in..." : "Sign In"}
              </button>
            </form>
          </div>
        </section>
      </main>
    </div>
  );
}
