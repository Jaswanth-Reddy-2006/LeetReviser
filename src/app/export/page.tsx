"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Check,
  Download,
  ExternalLink,
  FileDown,
  Tag,
} from "lucide-react";
import { DifficultyBadge } from "@/components/DifficultyBadge";
import { Navbar } from "@/components/Navbar";
import type { ProblemRecord } from "@/lib/types";

export default function ExportPdfPage() {
  const router = useRouter();
  const [problems, setProblems] = useState<ProblemRecord[]>([]);
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/problems", { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) {
          router.push("/");
          return;
        }
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.problems)) setProblems(data.problems);
        }
      })
      .finally(() => setLoading(false));
  }, [router]);

  const topicCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of problems) {
      const tags = p.topics.length > 0 ? p.topics : ["Untagged"];
      for (const t of tags) {
        map.set(t, (map.get(t) || 0) + 1);
      }
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [problems]);

  const matchingProblems = useMemo(() => {
    if (selectedTopics.length === 0) return problems;
    const set = new Set(selectedTopics.map((t) => t.toLowerCase()));
    return problems.filter((p) => {
      const pTags = p.topics.length > 0 ? p.topics : ["Untagged"];
      return pTags.some((t) => set.has(t.toLowerCase()));
    });
  }, [problems, selectedTopics]);

  const pdfDownloadUrl = useMemo(() => {
    if (selectedTopics.length === 0) return "/api/export/pdf";
    return `/api/export/pdf?topics=${encodeURIComponent(selectedTopics.join(","))}`;
  }, [selectedTopics]);

  function toggleTopic(topic: string) {
    setSelectedTopics((prev) =>
      prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic]
    );
  }

  return (
    <div className="min-h-screen bg-[#1A1A1A] text-[#EFF1F6]">
      <Navbar />

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9CA3AF] hover:text-[#FFA116]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Dashboard
            </Link>
            <div className="mt-2 flex items-center gap-2.5">
              <FileDown className="h-6 w-6 text-[#FFA116]" />
              <h1 className="text-2xl font-bold text-[#EFF1F6]">Export Questions as PDF</h1>
            </div>
            <p className="mt-1 text-xs text-[#9CA3AF]">
              Select topics to download a clean PDF containing each question&apos;s summary,
              examples, constraints, and submitted code.
            </p>
          </div>

          <a
            href={pdfDownloadUrl}
            className="inline-flex items-center gap-2 rounded-lg bg-[#FFA116] px-4 py-2.5 text-xs font-bold text-[#1A1A1A] transition hover:bg-[#FFB340]"
          >
            <Download className="h-4 w-4" />
            {selectedTopics.length > 0
              ? `Download PDF (${matchingProblems.length} Qs)`
              : `Download All (${problems.length} Qs)`}
          </a>
        </div>

        {loading ? (
          <div className="rounded-xl border border-[#383838] bg-[#282828] p-12 text-center text-sm text-[#9CA3AF]">
            Loading your questions...
          </div>
        ) : (
          <>
            {/* Topic Picker */}
            <section className="rounded-xl border border-[#383838] bg-[#282828] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-[#EFF1F6]">
                  <Tag className="h-4 w-4 text-[#FFA116]" />
                  Select Topics ({topicCounts.length})
                </div>
                {topicCounts.length > 0 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedTopics(topicCounts.map(([t]) => t))}
                      className="rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] px-3 py-1.5 text-xs font-semibold text-[#D1D5DB] hover:border-[#FFA116]"
                    >
                      Select All
                    </button>
                    {selectedTopics.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedTopics([])}
                        className="rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] px-3 py-1.5 text-xs font-semibold text-[#9CA3AF] hover:text-[#EFF1F6]"
                      >
                        Clear Selection
                      </button>
                    )}
                  </div>
                )}
              </div>

              {topicCounts.length === 0 ? (
                <p className="text-xs text-[#9CA3AF]">
                  No questions tracked yet. Solve or log a question first.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {topicCounts.map(([topic, count]) => {
                    const active = selectedTopics.includes(topic);
                    return (
                      <button
                        key={topic}
                        type="button"
                        onClick={() => toggleTopic(topic)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                          active
                            ? "border-[#FFA116] bg-[#FFA116] text-[#1A1A1A]"
                            : "border-[#383838] bg-[#1E1E1E] text-[#D1D5DB] hover:border-[#FFA116]/60"
                        }`}
                      >
                        {active && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
                        <span>{topic}</span>
                        <span className={active ? "text-[#1A1A1A]/75" : "text-[#9CA3AF]"}>
                          ({count})
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Preview of Included Questions */}
            <section className="rounded-xl border border-[#383838] bg-[#282828] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#EFF1F6]">
                  Questions Included in PDF ({matchingProblems.length})
                </h2>
                <span className="text-xs text-[#9CA3AF]">
                  Includes: Title · Summary · Examples · Constraints · Submitted Code
                </span>
              </div>

              {matchingProblems.length === 0 ? (
                <p className="text-xs text-[#9CA3AF]">
                  No questions match the selected topics.
                </p>
              ) : (
                <ul className="divide-y divide-[#333333]">
                  {matchingProblems.map((p) => (
                    <li
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                    >
                      <div className="flex flex-wrap items-center gap-2.5">
                        {p.leetcodeNumber && (
                          <span className="font-mono text-xs text-[#9CA3AF]">
                            #{p.leetcodeNumber}
                          </span>
                        )}
                        <Link
                          href={`/${p.slug}`}
                          className="font-semibold text-[#EFF1F6] hover:text-[#FFA116]"
                        >
                          {p.title}
                        </Link>
                        <DifficultyBadge difficulty={p.difficulty} />
                        {p.topics.map((t) => (
                          <span
                            key={t}
                            className="rounded bg-[#323232] px-2 py-0.5 text-[11px] text-[#D1D5DB]"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                      <a
                        href={p.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#9CA3AF] hover:text-[#FFA116]"
                        title="Open on LeetCode"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
