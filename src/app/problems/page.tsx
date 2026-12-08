"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Code2, ExternalLink, Plus, Search, Tag, Video, X } from "lucide-react";
import { DifficultyBadge } from "@/components/DifficultyBadge";
import { Navbar } from "@/components/Navbar";
import { formatRelativeDays, isDueForReview } from "@/lib/spaced-repetition";
import type { ProblemRecord } from "@/lib/types";

export default function ProblemsPage() {
  const router = useRouter();
  const [problems, setProblems] = useState<ProblemRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [difficultyFilter, setDifficultyFilter] = useState("All");
  const [selectedTag, setSelectedTag] = useState<string>("All");
  const [viewTab, setViewTab] = useState<"all" | "due" | "upcoming">("all");

  const loadProblems = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/problems", { cache: "no-store" });
      if (res.status === 401) {
        router.push("/");
        return;
      }
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.problems)) setProblems(data.problems);
      }
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const tagParam = new URLSearchParams(window.location.search).get("tag");
      if (tagParam) setSelectedTag(tagParam);
    }
    loadProblems();
  }, [loadProblems]);

  const dueCount = useMemo(
    () => problems.filter((p) => isDueForReview(p.nextReviewAt)).length,
    [problems]
  );

  const tagCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of problems) {
      for (const tag of p.topics) {
        counts.set(tag, (counts.get(tag) || 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [problems]);

  const filteredProblems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return problems.filter((p) => {
      if (viewTab === "due" && !isDueForReview(p.nextReviewAt)) return false;
      if (viewTab === "upcoming" && isDueForReview(p.nextReviewAt)) return false;
      if (difficultyFilter !== "All" && p.difficulty !== difficultyFilter) return false;
      if (
        selectedTag !== "All" &&
        !p.topics.some((t) => t.toLowerCase() === selectedTag.toLowerCase())
      ) {
        return false;
      }
      if (q) {
        const hay = [
          p.title,
          p.slug,
          p.leetcodeNumber?.toString() || "",
          p.notesToFutureSelf,
          p.aiSummary,
          ...p.topics,
          ...Object.values(p.customFields),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [problems, search, difficultyFilter, selectedTag, viewTab]);

  return (
    <div className="min-h-screen bg-[#1A1A1A] text-[#EFF1F6]">
      <Navbar />

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-[#EFF1F6]">Problems</h1>
            <p className="text-xs text-[#9CA3AF]">
              Browse, search, and filter all tracked LeetCode questions.
            </p>
          </div>
          <Link
            href="/log"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFA116] px-3.5 py-2 text-xs font-bold text-[#1A1A1A] hover:bg-[#FFB340]"
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
            Log Question
          </Link>
        </div>

        <section className="rounded-xl border border-[#383838] bg-[#282828]">
          {/* Tabs + Search + Difficulty Filter */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#383838] p-4">
            <div className="flex items-center gap-1 rounded-lg bg-[#1E1E1E] p-1">
              {(
                [
                  { id: "all", label: `All (${problems.length})` },
                  { id: "due", label: `Due (${dueCount})` },
                  {
                    id: "upcoming",
                    label: `Upcoming (${Math.max(0, problems.length - dueCount)})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setViewTab(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                    viewTab === tab.id
                      ? "bg-[#323232] text-[#EFF1F6]"
                      : "text-[#9CA3AF] hover:text-[#EFF1F6]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
              <div className="relative min-w-[220px] max-w-xs flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#9CA3AF]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search title, topic, note, custom field..."
                  className="w-full rounded-lg border border-[#383838] bg-[#1E1E1E] py-2 pl-9 pr-3 text-xs text-[#EFF1F6] placeholder:text-[#6B7280] focus:border-[#FFA116] focus:outline-none"
                />
              </div>

              <select
                value={difficultyFilter}
                onChange={(e) => setDifficultyFilter(e.target.value)}
                className="rounded-lg border border-[#383838] bg-[#1E1E1E] px-3 py-2 text-xs font-semibold text-[#EFF1F6] focus:border-[#FFA116] focus:outline-none"
              >
                <option value="All">All Difficulties</option>
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </select>
            </div>
          </div>

          {/* Topic / Focus Tag Pills */}
          {tagCounts.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 border-b border-[#333333] bg-[#222222]/60 px-4 py-2.5">
              <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#9CA3AF]">
                <Tag className="h-3 w-3 text-[#FFA116]" />
                Topics:
              </span>
              <button
                type="button"
                onClick={() => setSelectedTag("All")}
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                  selectedTag === "All"
                    ? "bg-[#FFA116] text-[#1A1A1A]"
                    : "bg-[#323232] text-[#D1D5DB] hover:text-[#EFF1F6]"
                }`}
              >
                All
              </button>
              {tagCounts.map(([tag, count]) => {
                const active = selectedTag.toLowerCase() === tag.toLowerCase();
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSelectedTag(active ? "All" : tag)}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                      active
                        ? "bg-[#FFA116] text-[#1A1A1A]"
                        : "bg-[#323232] text-[#D1D5DB] hover:bg-[#3E3E3E]"
                    }`}
                  >
                    <span>{tag}</span>
                    <span className={active ? "text-[#1A1A1A]/75" : "text-[#9CA3AF]"}>
                      {count}
                    </span>
                    {active && <X className="h-3 w-3" />}
                  </button>
                );
              })}
            </div>
          )}

          {/* Table */}
          {loading ? (
            <div className="p-10 text-center text-sm text-[#9CA3AF]">
              Loading questions...
            </div>
          ) : filteredProblems.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 p-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#323232] text-[#FFA116]">
                <Code2 className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <p className="text-base font-bold text-[#EFF1F6]">
                  {problems.length === 0
                    ? "No LeetCode questions tracked yet"
                    : "No questions match your current filter"}
                </p>
                <p className="max-w-md text-xs text-[#9CA3AF]">
                  {problems.length === 0
                    ? "Solve any problem on LeetCode using the Chrome extension or add one manually."
                    : "Try clearing your search or switching difficulty/topic filters."}
                </p>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#383838] bg-[#222222] text-xs font-semibold uppercase tracking-wide text-[#9CA3AF]">
                  <tr>
                    <th className="px-4 py-3">Question</th>
                    <th className="px-4 py-3">Difficulty</th>
                    <th className="px-4 py-3">Languages</th>
                    <th className="px-4 py-3">Topics</th>
                    <th className="px-4 py-3">Revisions</th>
                    <th className="px-4 py-3">Tutorials</th>
                    <th className="px-4 py-3">Last Solved</th>
                    <th className="px-4 py-3">Next Review</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#333333]">
                  {filteredProblems.map((p) => {
                    const due = isDueForReview(p.nextReviewAt);
                    return (
                      <tr key={p.id} className="transition hover:bg-[#303030]">
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2">
                            {p.leetcodeNumber && (
                              <span className="font-mono text-xs text-[#9CA3AF]">
                                {p.leetcodeNumber}.
                              </span>
                            )}
                            <Link
                              href={`/${p.slug}`}
                              className="font-semibold text-[#EFF1F6] hover:text-[#FFA116]"
                            >
                              {p.title}
                            </Link>
                            <a
                              href={p.url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[#9CA3AF] hover:text-[#FFA116]"
                              title="Open on LeetCode"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          </div>
                          {p.notesToFutureSelf && (
                            <p className="mt-0.5 line-clamp-1 max-w-md text-xs text-[#9CA3AF]">
                              {p.notesToFutureSelf}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <DifficultyBadge difficulty={p.difficulty} />
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap gap-1">
                            {(p.solutions && p.solutions.length > 0
                              ? p.solutions
                              : p.lastLanguage
                              ? [{ language: p.lastLanguage, score: null }]
                              : []
                            ).map((sol) => (
                              <span
                                key={sol.language}
                                className="inline-flex items-center gap-1 rounded border border-[#3E3E3E] bg-[#1E1E1E] px-2 py-0.5 font-mono text-[11px] text-[#EFF1F6]"
                              >
                                {sol.language}
                                {typeof sol.score === "number" && (
                                  <span className="text-[#00B8A3]">{sol.score}</span>
                                )}
                              </span>
                            ))}
                            {(!p.solutions || p.solutions.length === 0) && !p.lastLanguage && (
                              <span className="text-xs text-[#6B7280]">—</span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap gap-1">
                            {p.topics.slice(0, 3).map((t) => (
                              <span
                                key={t}
                                className="rounded bg-[#323232] px-2 py-0.5 text-[11px] font-medium text-[#D1D5DB]"
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="inline-flex items-center rounded-full border border-[#4D3D1C] bg-[#2E2514] px-2.5 py-0.5 text-xs font-bold text-[#FFC01E]">
                            {p.revisionCount}×
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          {p.tutorialLinks.length > 0 ? (
                            <Link
                              href={`/${p.slug}`}
                              className="inline-flex items-center gap-1 rounded bg-[#2E161C] px-2 py-0.5 text-[11px] font-semibold text-[#FF6B81] hover:underline"
                            >
                              <Video className="h-3 w-3" />
                              {p.tutorialLinks.length}
                            </Link>
                          ) : (
                            <span className="text-xs text-[#6B7280]">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#D1D5DB]">
                          <div>{new Date(p.lastSolvedAt).toLocaleDateString()}</div>
                          <div className="text-[11px] text-[#9CA3AF]">
                            {formatRelativeDays(p.lastSolvedAt)}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-semibold ${
                              due
                                ? "bg-[#FFA116]/20 text-[#FFA116]"
                                : "bg-[#323232] text-[#9CA3AF]"
                            }`}
                          >
                            {due ? "Due now" : formatRelativeDays(p.nextReviewAt)}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <Link
                            href={`/${p.slug}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#3E3E3E] bg-[#323232] px-3 py-1 text-xs font-semibold text-[#EFF1F6] hover:border-[#FFA116] hover:text-[#FFA116]"
                          >
                            Open
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
