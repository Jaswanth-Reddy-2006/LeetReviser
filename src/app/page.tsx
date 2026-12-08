"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileDown,
  Layers,
  ListChecks,
  Plus,
  Puzzle,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { DifficultyBadge } from "@/components/DifficultyBadge";
import { LandingView } from "@/components/LandingView";
import { Navbar } from "@/components/Navbar";
import {
  DEFAULT_CYCLE_CONFIG,
  formatRelativeDays,
  isDueForReview,
  type Difficulty,
} from "@/lib/spaced-repetition";
import type { DashboardSummary, ProblemRecord } from "@/lib/types";

export default function DashboardPage() {
  const [authState, setAuthState] = useState<"loading" | "authenticated" | "unauthenticated">(
    "loading"
  );
  const [userName, setUserName] = useState<string | null>(null);
  const [problems, setProblems] = useState<ProblemRecord[]>([]);
  const [summary, setSummary] = useState<DashboardSummary>({
    totalProblems: 0,
    dueToday: 0,
    totalRevisions: 0,
    masteredCount: 0,
    cycleConfig: DEFAULT_CYCLE_CONFIG,
  });
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 4500);
  }, []);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const meRes = await fetch("/api/auth/me", { cache: "no-store" });
      if (!meRes.ok) {
        setAuthState("unauthenticated");
        return;
      }
      const meData = await meRes.json();
      setUserName(meData?.user?.name || null);
      setAuthState("authenticated");

      const res = await fetch("/api/problems", { cache: "no-store" });
      if (res.status === 401) {
        setAuthState("unauthenticated");
        return;
      }
      const data = await res.json();
      if (Array.isArray(data.problems)) setProblems(data.problems);
      if (data.summary) setSummary(data.summary);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const dueProblems = useMemo(
    () => problems.filter((p) => isDueForReview(p.nextReviewAt)),
    [problems]
  );

  const difficultyBreakdown = useMemo(() => {
    const counts: Record<Difficulty, { total: number; retained: number }> = {
      Easy: { total: 0, retained: 0 },
      Medium: { total: 0, retained: 0 },
      Hard: { total: 0, retained: 0 },
    };
    for (const p of problems) {
      counts[p.difficulty].total += 1;
      if (p.intervalDays >= 14) counts[p.difficulty].retained += 1;
    }
    return counts;
  }, [problems]);

  const topTopics = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of problems) {
      for (const t of p.topics) {
        map.set(t, (map.get(t) || 0) + 1);
      }
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12);
  }, [problems]);

  async function handleQuickReviewed(problem: ProblemRecord) {
    const res = await fetch(`/api/problems/${problem.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markRevised: true }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Failed to update revision");
      return;
    }
    showToast(data.message || "Marked reviewed!");
    await loadWorkspace();
  }

  if (authState === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#1A1A1A] text-sm text-[#9CA3AF]">
        Loading LeetReviser...
      </div>
    );
  }

  if (authState === "unauthenticated") {
    return <LandingView onAuthenticated={loadWorkspace} />;
  }

  const diffColors: Record<Difficulty, string> = {
    Easy: "bg-[#00B8A3]",
    Medium: "bg-[#FFC01E]",
    Hard: "bg-[#FF375F]",
  };

  return (
    <div className="min-h-screen bg-[#1A1A1A] text-[#EFF1F6]">
      <Navbar userName={userName} />

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        {toast && (
          <div className="flex items-center justify-between rounded-xl border border-[#4D3D1C] bg-[#2B2314] px-4 py-3 text-sm font-medium text-[#FFC01E]">
            <span className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#FFA116]" />
              {toast}
            </span>
            <button
              onClick={() => setToast(null)}
              className="text-xs font-semibold text-[#9CA3AF] hover:text-[#EFF1F6]"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Uniform Summary & Action Cards Grid */}
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {/* 1. Due Today */}
          <div className="flex min-h-[116px] flex-col justify-between rounded-xl border border-[#4D3D1C] bg-[#282828] p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-[#FFA116]">
              <span>Due Today</span>
              <Clock className="h-4 w-4" />
            </div>
            <div>
              <p className="text-2xl font-bold text-[#EFF1F6]">{summary.dueToday}</p>
              <p className="mt-0.5 text-xs text-[#9CA3AF]">Ready to review</p>
            </div>
          </div>

          {/* 2. Questions Solved */}
          <div className="flex min-h-[116px] flex-col justify-between rounded-xl border border-[#383838] bg-[#282828] p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-[#9CA3AF]">
              <span>Questions Solved</span>
              <Layers className="h-4 w-4 text-[#FFA116]" />
            </div>
            <div>
              <p className="text-2xl font-bold text-[#EFF1F6]">{summary.totalProblems}</p>
              <p className="mt-0.5 text-xs text-[#9CA3AF]">Unique LeetCode problems</p>
            </div>
          </div>

          {/* 3. Total Revisions */}
          <div className="flex min-h-[116px] flex-col justify-between rounded-xl border border-[#383838] bg-[#282828] p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-[#9CA3AF]">
              <span>Total Revisions</span>
              <RefreshCw className="h-4 w-4 text-[#00B8A3]" />
            </div>
            <div>
              <p className="text-2xl font-bold text-[#EFF1F6]">{summary.totalRevisions}</p>
              <p className="mt-0.5 text-xs text-[#9CA3AF]">Cumulative solves logged</p>
            </div>
          </div>

          {/* 4. Long-Term Retained */}
          <div className="flex min-h-[116px] flex-col justify-between rounded-xl border border-[#383838] bg-[#282828] p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-[#9CA3AF]">
              <span>Long-Term Retained</span>
              <CheckCircle2 className="h-4 w-4 text-[#00B8A3]" />
            </div>
            <div>
              <p className="text-2xl font-bold text-[#EFF1F6]">{summary.masteredCount}</p>
              <p className="mt-0.5 text-xs text-[#9CA3AF]">14+ day cycle interval</p>
            </div>
          </div>

          {/* 5. Browse Problems Card */}
          <Link
            href="/problems"
            className="group flex min-h-[116px] flex-col justify-between rounded-xl border border-[#383838] bg-[#282828] p-4 transition hover:border-[#FFA116]"
          >
            <div className="flex items-center justify-between text-xs font-semibold text-[#9CA3AF] group-hover:text-[#EFF1F6]">
              <span>All Problems</span>
              <ListChecks className="h-4 w-4 text-[#FFA116]" />
            </div>
            <div>
              <p className="flex items-center gap-1.5 text-lg font-bold text-[#EFF1F6] group-hover:text-[#FFA116]">
                View Questions
                <ArrowRight className="h-4 w-4" />
              </p>
              <p className="mt-0.5 text-xs text-[#9CA3AF]">Search, filter by topic & notes</p>
            </div>
          </Link>

          {/* 6. Export PDF Card (same card size as Due Today) */}
          <Link
            href="/export"
            className="group flex min-h-[116px] flex-col justify-between rounded-xl border border-[#4D3D1C] bg-[#24211B] p-4 transition hover:border-[#FFA116]"
          >
            <div className="flex items-center justify-between text-xs font-semibold text-[#FFA116]">
              <span>Export PDF</span>
              <FileDown className="h-4 w-4" />
            </div>
            <div>
              <p className="flex items-center gap-1.5 text-lg font-bold text-[#EFF1F6] group-hover:text-[#FFA116]">
                Download PDF
                <ArrowRight className="h-4 w-4" />
              </p>
              <p className="mt-0.5 text-xs text-[#9CA3AF]">Select topics & export notes</p>
            </div>
          </Link>
        </section>

        {/* Difficulty & Topics Overview */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="rounded-xl border border-[#383838] bg-[#282828] p-5 space-y-4 lg:col-span-6">
            <h2 className="text-sm font-bold text-[#EFF1F6]">Difficulty Breakdown</h2>
            <div className="space-y-3">
              {(["Easy", "Medium", "Hard"] as const).map((diff) => {
                const stat = difficultyBreakdown[diff];
                const pct =
                  summary.totalProblems > 0
                    ? Math.round((stat.total / summary.totalProblems) * 100)
                    : 0;
                return (
                  <div key={diff} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <DifficultyBadge difficulty={diff} />
                      <span className="text-[#9CA3AF]">
                        <strong className="text-[#EFF1F6]">{stat.total}</strong> solved ·{" "}
                        {stat.retained} retained
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#1A1A1A]">
                      <div
                        className={`h-full rounded-full ${diffColors[diff]} transition-all`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-[#383838] bg-[#282828] p-5 space-y-4 lg:col-span-6">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#EFF1F6]">Topics Covered</h2>
              <Link
                href="/problems"
                className="text-xs font-semibold text-[#FFA116] hover:text-[#FFB340]"
              >
                Open Problems →
              </Link>
            </div>
            {topTopics.length === 0 ? (
              <p className="text-xs text-[#9CA3AF]">
                Solve or log LeetCode questions to see your topic coverage here.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {topTopics.map(([topic, count]) => (
                  <Link
                    key={topic}
                    href={`/problems?tag=${encodeURIComponent(topic)}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#383838] bg-[#1E1E1E] px-3 py-1 text-xs font-semibold text-[#D1D5DB] transition hover:border-[#FFA116] hover:text-[#FFA116]"
                  >
                    <span>{topic}</span>
                    <span className="text-[#9CA3AF]">({count})</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Due for Revision Today OR Empty Onboarding */}
        {loading ? (
          <div className="rounded-xl border border-[#383838] bg-[#282828] p-10 text-center text-sm text-[#9CA3AF]">
            Loading dashboard...
          </div>
        ) : problems.length === 0 ? (
          <section className="flex flex-col items-center justify-center gap-3 rounded-xl border border-[#383838] bg-[#282828] p-10 text-center">
            <p className="text-base font-bold text-[#EFF1F6]">
              No LeetCode questions tracked yet
            </p>
            <p className="max-w-md text-xs text-[#9CA3AF]">
              Solve a question on LeetCode with the Chrome extension or add one manually to
              populate your dashboard.
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <Link
                href="/log"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFA116] px-4 py-2 text-xs font-bold text-[#1A1A1A] hover:bg-[#FFB340]"
              >
                <Plus className="h-4 w-4" />
                Log First Question
              </Link>
              {process.env.NEXT_PUBLIC_CHROME_STORE_URL ? (
                <a
                  href={process.env.NEXT_PUBLIC_CHROME_STORE_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#3E3E3E] bg-[#323232] px-4 py-2 text-xs font-semibold text-[#EFF1F6] hover:border-[#FFA116]"
                >
                  <Puzzle className="h-4 w-4 text-[#FFA116]" />
                  Add Chrome Extension
                </a>
              ) : (
                <a
                  href="/api/extension/download"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#3E3E3E] bg-[#323232] px-4 py-2 text-xs font-semibold text-[#EFF1F6] hover:border-[#FFA116]"
                >
                  <Download className="h-4 w-4 text-[#FFA116]" />
                  Download Extension (.zip)
                </a>
              )}
            </div>
          </section>
        ) : dueProblems.length > 0 ? (
          <section className="rounded-xl border border-[#4D3D1C] bg-[#24211B] p-5">
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#EFF1F6]">
                  Due for Revision Today ({dueProblems.length})
                </h2>
                <p className="text-xs text-[#9CA3AF]">
                  Re-solve on LeetCode or open the question page to view notes and tutorials.
                </p>
              </div>
              <Link
                href="/settings"
                className="text-xs font-semibold text-[#FFA116] hover:text-[#FFB340]"
              >
                Adjust cycles in Settings →
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {dueProblems.map((problem) => (
                <div
                  key={problem.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-[#383838] bg-[#282828] p-4 transition hover:border-[#FFA116]/60"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {problem.leetcodeNumber && (
                          <span className="font-mono text-xs font-semibold text-[#9CA3AF]">
                            #{problem.leetcodeNumber}
                          </span>
                        )}
                        <Link
                          href={`/${problem.slug}`}
                          className="text-sm font-bold text-[#EFF1F6] hover:text-[#FFA116]"
                        >
                          {problem.title}
                        </Link>
                        <DifficultyBadge difficulty={problem.difficulty} />
                      </div>
                      <p className="text-xs text-[#9CA3AF]">
                        Revised <strong className="text-[#EFF1F6]">{problem.revisionCount}×</strong> ·
                        Last solved {formatRelativeDays(problem.lastSolvedAt)} (
                        {new Date(problem.lastSolvedAt).toLocaleDateString()})
                      </p>
                    </div>
                    <a
                      href={problem.url}
                      target="_blank"
                      rel="noreferrer"
                      className="shrink-0 rounded-lg border border-[#383838] bg-[#323232] p-1.5 text-[#9CA3AF] hover:border-[#FFA116] hover:text-[#FFA116]"
                      title="Open on LeetCode"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#333333] pt-2.5">
                    <Link
                      href={`/${problem.slug}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#9CA3AF] hover:text-[#FFA116]"
                    >
                      Open question <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                    <button
                      onClick={() => handleQuickReviewed(problem)}
                      className="inline-flex items-center gap-1 rounded-md border border-[#1F433E] bg-[#162C29] px-3 py-1 text-xs font-semibold text-[#00B8A3] hover:bg-[#1c3935]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Mark Reviewed
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : (
          <section className="flex items-center justify-between rounded-xl border border-[#1F433E] bg-[#162C29]/60 px-5 py-4">
            <div className="flex items-center gap-2.5 text-xs font-semibold text-[#00B8A3]">
              <CheckCircle2 className="h-4 w-4" />
              All caught up! No questions due for revision today.
            </div>
            <Link
              href="/problems"
              className="text-xs font-semibold text-[#EFF1F6] hover:text-[#FFA116]"
            >
              Browse All Problems →
            </Link>
          </section>
        )}
      </main>
    </div>
  );
}
