"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  ExternalLink,
  History,
  Link2,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Video,
  X,
} from "lucide-react";
import { DifficultyBadge } from "@/components/DifficultyBadge";
import { Navbar } from "@/components/Navbar";
import {
  DEFAULT_CYCLE_CONFIG,
  formatRelativeDays,
  isDueForReview,
  resolveCycleForProblem,
  type CycleConfig,
  type Difficulty,
} from "@/lib/spaced-repetition";
import type { ProblemRecord, SolveLog, TutorialLink } from "@/lib/types";

function extractYouTubeEmbedUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes("youtu.be")) {
      const id = parsed.pathname.replace("/", "");
      return id ? `https://www.youtube.com/embed/${id}` : null;
    }
    if (parsed.hostname.includes("youtube.com")) {
      const v = parsed.searchParams.get("v");
      if (v) return `https://www.youtube.com/embed/${v}`;
      const shortsMatch = parsed.pathname.match(/\/shorts\/([a-zA-Z0-9_-]+)/);
      if (shortsMatch?.[1]) return `https://www.youtube.com/embed/${shortsMatch[1]}`;
    }
  } catch {
    return null;
  }
  return null;
}

export default function ProblemDetailPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const slug = params.slug;

  const [problem, setProblem] = useState<ProblemRecord | null>(null);
  const [logs, setLogs] = useState<SolveLog[]>([]);
  const [cycleConfig, setCycleConfig] = useState<CycleConfig>(DEFAULT_CYCLE_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [selectedLangIndex, setSelectedLangIndex] = useState(0);
  const [copiedCode, setCopiedCode] = useState(false);
  const [expandedLogCodeId, setExpandedLogCodeId] = useState<number | null>(null);

  const [difficulty, setDifficulty] = useState<Difficulty>("Medium");
  const [topics, setTopics] = useState<string[]>([]);
  const [newTagInput, setNewTagInput] = useState("");
  const [notes, setNotes] = useState("");
  const [aiSummary, setAiSummary] = useState("");
  const [description, setDescription] = useState("");
  const [links, setLinks] = useState<TutorialLink[]>([]);
  const [customEntries, setCustomEntries] = useState<Array<{ key: string; value: string }>>([]);
  const [rescheduleDays, setRescheduleDays] = useState("");

  const [newLinkTitle, setNewLinkTitle] = useState("");
  const [newLinkUrl, setNewLinkUrl] = useState("");
  const [newLinkKind, setNewLinkKind] = useState<TutorialLink["kind"]>("video");
  const [newFieldKey, setNewFieldKey] = useState("");
  const [newFieldValue, setNewFieldValue] = useState("");

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 4500);
  }, []);

  const loadProblem = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/problems/${encodeURIComponent(slug)}`, { cache: "no-store" });
      if (res.status === 401) {
        router.push("/");
        return;
      }
      if (!res.ok) {
        setProblem(null);
        return;
      }
      const data = await res.json();
      const p = data.problem as ProblemRecord;
      setProblem(p);
      setLogs(Array.isArray(data.logs) ? data.logs : []);
      if (data.cycleConfig) setCycleConfig(data.cycleConfig);

      setDifficulty(p.difficulty);
      setTopics(Array.isArray(p.topics) ? p.topics : []);
      setSelectedLangIndex(0);
      setNotes(p.notesToFutureSelf || "");
      setAiSummary(p.aiSummary || "");
      setDescription(p.description || "");
      setLinks(p.tutorialLinks || []);
      setCustomEntries(
        Object.entries(p.customFields || {}).map(([key, value]) => ({ key, value }))
      );
    } finally {
      setLoading(false);
    }
  }, [slug, router]);

  useEffect(() => {
    loadProblem();
  }, [loadProblem]);

  async function handleDifficultyChange(nextDifficulty: Difficulty) {
    if (!problem || nextDifficulty === problem.difficulty) return;
    setDifficulty(nextDifficulty);
    setSaving(true);
    try {
      const res = await fetch(`/api/problems/${problem.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ difficulty: nextDifficulty }),
      });
      const data = await res.json();
      if (res.ok) {
        showToast(data.message || `Difficulty updated to ${nextDifficulty}`);
        await loadProblem();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveDetails() {
    if (!problem) return;
    setSaving(true);
    try {
      const customFields: Record<string, string> = {};
      for (const entry of customEntries) {
        if (entry.key.trim()) customFields[entry.key.trim()] = entry.value.trim();
      }

      const res = await fetch(`/api/problems/${problem.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          difficulty,
          topics,
          description,
          notesToFutureSelf: notes,
          aiSummary,
          tutorialLinks: links,
          customFields,
          nextReviewDaysOverride: rescheduleDays ? Number(rescheduleDays) : null,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setRescheduleDays("");
        showToast(data.message || "Saved changes");
        await loadProblem();
      } else {
        showToast(data.error || "Failed to save changes");
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleMarkReviewed() {
    if (!problem) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/problems/${problem.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          markRevised: true,
          difficulty,
          notesToFutureSelf: notes,
          aiSummary,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        showToast(data.message || "Marked reviewed today!");
        await loadProblem();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!problem) return;
    const res = await fetch(`/api/problems/${problem.id}`, { method: "DELETE" });
    if (res.ok) {
      router.push("/");
    }
  }

  function addLink() {
    const url = newLinkUrl.trim();
    if (!url) return;
    const isYt = Boolean(extractYouTubeEmbedUrl(url));
    setLinks((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: newLinkTitle.trim() || (isYt ? "YouTube Tutorial" : url),
        url,
        kind: isYt ? "video" : newLinkKind,
      },
    ]);
    setNewLinkTitle("");
    setNewLinkUrl("");
  }

  function addTag() {
    const cleaned = newTagInput.trim();
    if (!cleaned) return;
    if (!topics.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      setTopics((prev) => [...prev, cleaned]);
    }
    setNewTagInput("");
  }

  function addCustomField() {
    const key = newFieldKey.trim();
    if (!key) return;
    setCustomEntries((prev) => [...prev, { key, value: newFieldValue.trim() }]);
    setNewFieldKey("");
    setNewFieldValue("");
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#1A1A1A] text-[#EFF1F6]">
        <Navbar />
        <main className="mx-auto max-w-5xl px-4 py-12 text-center text-sm text-[#9CA3AF]">
          Loading question...
        </main>
      </div>
    );
  }

  if (!problem) {
    return (
      <div className="min-h-screen bg-[#1A1A1A] text-[#EFF1F6]">
        <Navbar />
        <main className="mx-auto max-w-5xl space-y-4 px-4 py-12 text-center">
          <p className="text-lg font-bold">Question not found</p>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFA116] px-4 py-2 text-xs font-bold text-[#1A1A1A]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Questions
          </Link>
        </main>
      </div>
    );
  }

  const activeCycle = resolveCycleForProblem(
    difficulty,
    cycleConfig,
    problem.customCycleDays
  );
  const due = isDueForReview(problem.nextReviewAt);

  return (
    <div className="min-h-screen bg-[#1A1A1A] text-[#EFF1F6]">
      <Navbar />

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <Link
              href="/problems"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9CA3AF] hover:text-[#FFA116]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Problems
            </Link>

            <div className="flex flex-wrap items-center gap-2.5">
              {problem.leetcodeNumber && (
                <span className="font-mono text-base font-bold text-[#9CA3AF]">
                  #{problem.leetcodeNumber}
                </span>
              )}
              <h1 className="text-2xl font-bold text-[#EFF1F6]">{problem.title}</h1>
              <DifficultyBadge difficulty={difficulty} />
              <span className="inline-flex items-center rounded-full border border-[#4D3D1C] bg-[#2E2514] px-2.5 py-0.5 text-xs font-semibold text-[#FFC01E]">
                Revised {problem.revisionCount}×
              </span>
              {due && (
                <span className="inline-flex items-center rounded-full bg-[#FFA116] px-2.5 py-0.5 text-xs font-bold text-[#1A1A1A]">
                  Due Now
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-[#9CA3AF]">
              <a
                href={problem.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[#FFA116] hover:text-[#FFB340]"
              >
                Open on LeetCode <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <span>·</span>
              <span>
                Last solved: {new Date(problem.lastSolvedAt).toLocaleDateString()} (
                {formatRelativeDays(problem.lastSolvedAt)})
              </span>
              <span>·</span>
              <span>Next review: {formatRelativeDays(problem.nextReviewAt)}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={`/api/export/pdf?slug=${encodeURIComponent(problem.slug)}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#3E3E3E] bg-[#282828] px-3 py-2 text-xs font-semibold text-[#EFF1F6] hover:border-[#FFA116] hover:text-[#FFA116]"
            >
              <Download className="h-3.5 w-3.5 text-[#FFA116]" />
              Export PDF
            </a>
            <button
              type="button"
              onClick={handleDelete}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#4F212B] bg-[#2E161C] px-3 py-2 text-xs font-semibold text-[#FF375F] hover:bg-[#3d1d24]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveDetails}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFA116] px-4 py-2 text-xs font-bold text-[#1A1A1A] hover:bg-[#FFB340] disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </div>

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

        {/* Personal Difficulty & Automatic Cycle Card */}
        <section className="rounded-xl border border-[#383838] bg-[#282828] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-sm font-bold text-[#EFF1F6]">
                Your Difficulty & Revision Schedule
              </div>
              <p className="text-xs text-[#9CA3AF]">
                Change difficulty to match how this question feels to you—the background schedule
                ({activeCycle.map((d) => `+${d}d`).join(" → ")}) adjusts automatically.{" "}
                <Link href="/settings" className="text-[#FFA116] hover:underline">
                  Edit cycles in Settings
                </Link>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(["Easy", "Medium", "Hard"] as const).map((level) => {
                const active = difficulty === level;
                const styles: Record<Difficulty, string> = {
                  Easy: active
                    ? "border-[#00B8A3] bg-[#162C29] text-[#00B8A3]"
                    : "border-[#383838] bg-[#1E1E1E] text-[#9CA3AF] hover:text-[#EFF1F6]",
                  Medium: active
                    ? "border-[#FFC01E] bg-[#2E2514] text-[#FFC01E]"
                    : "border-[#383838] bg-[#1E1E1E] text-[#9CA3AF] hover:text-[#EFF1F6]",
                  Hard: active
                    ? "border-[#FF375F] bg-[#2E161C] text-[#FF375F]"
                    : "border-[#383838] bg-[#1E1E1E] text-[#9CA3AF] hover:text-[#EFF1F6]",
                };
                return (
                  <button
                    key={level}
                    type="button"
                    disabled={saving}
                    onClick={() => handleDifficultyChange(level)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${styles[level]}`}
                  >
                    {level}
                  </button>
                );
              })}

              <button
                type="button"
                disabled={saving}
                onClick={handleMarkReviewed}
                className="ml-2 inline-flex items-center gap-1.5 rounded-lg bg-[#FFA116] px-3.5 py-1.5 text-xs font-bold text-[#1A1A1A] hover:bg-[#FFB340] disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Mark Reviewed
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-[#333333] pt-3">
            <label className="text-xs font-semibold text-[#9CA3AF]">
              Optional Next Review Override (days from today):
            </label>
            <input
              type="number"
              min={1}
              max={365}
              value={rescheduleDays}
              onChange={(e) => setRescheduleDays(e.target.value)}
              placeholder={`${problem.intervalDays}d`}
              className="w-24 rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] px-2.5 py-1.5 text-xs text-[#EFF1F6] placeholder:text-[#6B7280] focus:border-[#FFA116] focus:outline-none"
            />
          </div>
        </section>

        {/* YouTube Tutorials & Resources Listing */}
        <section className="rounded-xl border border-[#383838] bg-[#282828] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-[#EFF1F6]">
              <Video className="h-4 w-4 text-[#FF375F]" />
              YouTube Tutorials & Resources ({links.length})
            </div>
          </div>

          {links.length === 0 ? (
            <p className="text-xs text-[#9CA3AF]">
              No tutorials or resources added yet. Paste a YouTube, ChatGPT, or editorial link
              below.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {links.map((link) => {
                const embedUrl = extractYouTubeEmbedUrl(link.url);
                const isExpanded = activeVideoId === link.id;
                return (
                  <li
                    key={link.id}
                    className="rounded-lg border border-[#383838] bg-[#1E1E1E] p-3 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex min-w-0 items-center gap-2 font-medium text-[#EFF1F6] hover:text-[#FFA116]"
                      >
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            embedUrl
                              ? "bg-[#2E161C] text-[#FF6B81]"
                              : "bg-[#2E2514] text-[#FFC01E]"
                          }`}
                        >
                          {embedUrl ? "youtube" : link.kind}
                        </span>
                        <span className="truncate">{link.title}</span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#9CA3AF]" />
                      </a>

                      <div className="flex items-center gap-2">
                        {embedUrl && (
                          <button
                            type="button"
                            onClick={() => setActiveVideoId(isExpanded ? null : link.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#3E3E3E] bg-[#282828] px-2.5 py-1 text-xs font-semibold text-[#EFF1F6] hover:border-[#FFA116] hover:text-[#FFA116]"
                          >
                            <Play className="h-3 w-3" />
                            {isExpanded ? "Hide Video" : "Watch"}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setLinks((prev) => prev.filter((l) => l.id !== link.id))}
                          className="text-[#9CA3AF] hover:text-[#FF375F]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {embedUrl && isExpanded && (
                      <div className="mt-3 overflow-hidden rounded-lg border border-[#383838] aspect-video">
                        <iframe
                          src={embedUrl}
                          title={link.title}
                          className="h-full w-full"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                        />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
            <select
              value={newLinkKind}
              onChange={(e) => setNewLinkKind(e.target.value as TutorialLink["kind"])}
              className="rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] px-2.5 py-2 text-xs text-[#EFF1F6] sm:col-span-3"
            >
              <option value="video">YouTube / Video</option>
              <option value="chatgpt">ChatGPT Chat</option>
              <option value="editorial">Editorial</option>
              <option value="article">Blog / Article</option>
              <option value="other">Other</option>
            </select>
            <input
              type="text"
              value={newLinkTitle}
              onChange={(e) => setNewLinkTitle(e.target.value)}
              placeholder="Title (e.g. NeetCode Explanation)"
              className="rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] px-3 py-2 text-xs text-[#EFF1F6] placeholder:text-[#6B7280] sm:col-span-4"
            />
            <input
              type="url"
              value={newLinkUrl}
              onChange={(e) => setNewLinkUrl(e.target.value)}
              placeholder="https://youtube.com/watch?v=..."
              className="rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] px-3 py-2 text-xs text-[#EFF1F6] placeholder:text-[#6B7280] sm:col-span-4"
            />
            <button
              type="button"
              onClick={addLink}
              className="inline-flex items-center justify-center rounded-lg bg-[#323232] px-3 py-2 text-xs font-semibold text-[#EFF1F6] hover:bg-[#3E3E3E] sm:col-span-1"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Question Description */}
          <section className="rounded-xl border border-[#383838] bg-[#282828] p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[#EFF1F6]">
              <BookOpen className="h-4 w-4 text-[#FFA116]" />
              Question Details & Topics
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {topics.map((topic) => (
                <span
                  key={topic}
                  className="inline-flex items-center gap-1 rounded-md bg-[#323232] px-2.5 py-0.5 text-xs font-medium text-[#D1D5DB]"
                >
                  {topic}
                  <button
                    type="button"
                    onClick={() => setTopics((prev) => prev.filter((t) => t !== topic))}
                    className="text-[#9CA3AF] hover:text-[#FF375F]"
                    aria-label={`Remove tag ${topic}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
              <div className="inline-flex items-center gap-1">
                <input
                  type="text"
                  value={newTagInput}
                  onChange={(e) => setNewTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addTag();
                    }
                  }}
                  placeholder="+ Add focus tag"
                  className="w-28 rounded-md border border-[#3E3E3E] bg-[#1E1E1E] px-2 py-0.5 text-xs text-[#EFF1F6] placeholder:text-[#6B7280] focus:border-[#FFA116] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addTag}
                  className="rounded-md bg-[#323232] px-2 py-0.5 text-xs font-semibold text-[#FFA116] hover:bg-[#3E3E3E]"
                >
                  Add
                </button>
              </div>
            </div>
            <textarea
              rows={5}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Problem summary or constraints..."
              className="w-full rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] p-3 text-sm leading-relaxed text-[#D1D5DB] placeholder:text-[#6B7280] focus:border-[#FFA116] focus:outline-none"
            />
          </section>

          {/* Note to Future Self */}
          <section className="rounded-xl border border-[#383838] bg-[#282828] p-5 space-y-3">
            <label className="flex items-center gap-2 text-sm font-bold text-[#EFF1F6]">
              <CalendarClock className="h-4 w-4 text-[#FFA116]" />
              Note to Future Self
            </label>
            <textarea
              rows={7}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Write the exact intuition, edge cases, or mistake to avoid next time..."
              className="w-full rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] p-3 text-sm leading-relaxed text-[#EFF1F6] placeholder:text-[#6B7280] focus:border-[#FFA116] focus:outline-none"
            />
          </section>
        </div>

        {/* ChatGPT / Editorial Takeaway + Custom Fields */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <section className="rounded-xl border border-[#383838] bg-[#282828] p-5 space-y-3">
            <label className="flex items-center gap-2 text-sm font-bold text-[#EFF1F6]">
              <Sparkles className="h-4 w-4 text-[#FFA116]" />
              ChatGPT / Editorial Key Takeaway
            </label>
            <textarea
              rows={5}
              value={aiSummary}
              onChange={(e) => setAiSummary(e.target.value)}
              placeholder="Paste the ChatGPT explanation, optimal time/space complexity, or pattern insight..."
              className="w-full rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] p-3 text-sm leading-relaxed text-[#EFF1F6] placeholder:text-[#6B7280] focus:border-[#FFA116] focus:outline-none"
            />
          </section>

          <section className="rounded-xl border border-[#383838] bg-[#282828] p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[#EFF1F6]">
              <Link2 className="h-4 w-4 text-[#FFA116]" />
              Custom Fields
            </div>
            {customEntries.length > 0 && (
              <div className="space-y-2">
                {customEntries.map((entry, idx) => (
                  <div key={`${entry.key}-${idx}`} className="flex gap-2">
                    <input
                      type="text"
                      value={entry.key}
                      onChange={(e) => {
                        const next = [...customEntries];
                        next[idx] = { ...next[idx], key: e.target.value };
                        setCustomEntries(next);
                      }}
                      className="w-1/3 rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] px-3 py-1.5 text-xs font-semibold text-[#EFF1F6]"
                    />
                    <input
                      type="text"
                      value={entry.value}
                      onChange={(e) => {
                        const next = [...customEntries];
                        next[idx] = { ...next[idx], value: e.target.value };
                        setCustomEntries(next);
                      }}
                      className="flex-1 rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] px-3 py-1.5 text-xs text-[#D1D5DB]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setCustomEntries((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="px-1.5 text-[#9CA3AF] hover:text-[#FF375F]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <input
                type="text"
                value={newFieldKey}
                onChange={(e) => setNewFieldKey(e.target.value)}
                placeholder="Field name"
                className="w-1/3 rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] px-3 py-2 text-xs text-[#EFF1F6] placeholder:text-[#6B7280]"
              />
              <input
                type="text"
                value={newFieldValue}
                onChange={(e) => setNewFieldValue(e.target.value)}
                placeholder="Value"
                className="flex-1 rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] px-3 py-2 text-xs text-[#EFF1F6] placeholder:text-[#6B7280]"
              />
              <button
                type="button"
                onClick={addCustomField}
                className="rounded-lg bg-[#323232] px-3 py-2 text-xs font-semibold text-[#EFF1F6] hover:bg-[#3E3E3E]"
              >
                Add
              </button>
            </div>
          </section>
        </div>

        {/* Best Submitted Solutions (Multi-Language) */}
        {(() => {
          const solutions =
            Array.isArray(problem.solutions) && problem.solutions.length > 0
              ? problem.solutions
              : problem.lastCode
              ? [
                  {
                    language: problem.lastLanguage || "Solution",
                    code: problem.lastCode,
                    score: null,
                    updatedAt: problem.updatedAt,
                  },
                ]
              : [];
          if (solutions.length === 0) return null;
          const activeSol = solutions[selectedLangIndex] || solutions[0];

          return (
            <section className="rounded-xl border border-[#383838] bg-[#282828] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-bold text-[#EFF1F6]">
                  <Code2 className="h-4 w-4 text-[#FFA116]" />
                  Best Submitted Solutions ({solutions.length} language
                  {solutions.length === 1 ? "" : "s"})
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(activeSol.code);
                    setCopiedCode(true);
                    setTimeout(() => setCopiedCode(false), 2000);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-[#3E3E3E] bg-[#1E1E1E] px-2.5 py-1 text-xs font-semibold text-[#EFF1F6] hover:border-[#FFA116]"
                >
                  {copiedCode ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#00B8A3]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 text-[#FFA116]" />
                      Copy
                    </>
                  )}
                </button>
              </div>

              {/* Language Tabs */}
              <div className="flex flex-wrap items-center gap-2">
                {solutions.map((sol, idx) => {
                  const active = idx === (selectedLangIndex < solutions.length ? selectedLangIndex : 0);
                  return (
                    <button
                      key={sol.language}
                      type="button"
                      onClick={() => setSelectedLangIndex(idx)}
                      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                        active
                          ? "border-[#FFA116] bg-[#FFA116]/15 text-[#FFA116]"
                          : "border-[#383838] bg-[#1E1E1E] text-[#D1D5DB] hover:border-[#FFA116]/50"
                      }`}
                    >
                      <span className="font-mono">{sol.language}</span>
                      {typeof sol.score === "number" && (
                        <span className="rounded bg-[#162C29] px-1.5 py-0.5 text-[10px] font-bold text-[#00B8A3]">
                          Best {sol.score}/100
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Metrics Bar */}
              {(typeof activeSol.score === "number" || activeSol.runtime || activeSol.memory) && (
                <div className="flex flex-wrap items-center gap-3 text-xs text-[#9CA3AF]">
                  {typeof activeSol.score === "number" && (
                    <span>
                      Best Score:{" "}
                      <strong className="text-[#00B8A3]">{activeSol.score}/100</strong>
                    </span>
                  )}
                  {activeSol.runtime && (
                    <span>
                      Runtime: <strong className="text-[#EFF1F6]">{activeSol.runtime}</strong>
                      {typeof activeSol.runtimePercentile === "number"
                        ? ` (Beats ${activeSol.runtimePercentile.toFixed(1)}%)`
                        : ""}
                    </span>
                  )}
                  {activeSol.memory && (
                    <span>
                      Memory: <strong className="text-[#EFF1F6]">{activeSol.memory}</strong>
                      {typeof activeSol.memoryPercentile === "number"
                        ? ` (Beats ${activeSol.memoryPercentile.toFixed(1)}%)`
                        : ""}
                    </span>
                  )}
                </div>
              )}

              <pre className="max-h-96 overflow-auto rounded-lg border border-[#383838] bg-[#1A1A1A] p-3.5 font-mono text-xs leading-relaxed text-[#EFF1F6]">
                {activeSol.code}
              </pre>
            </section>
          );
        })()}

        {/* Revision History Listing */}
        <section className="rounded-xl border border-[#383838] bg-[#282828] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-[#EFF1F6]">
              <History className="h-4 w-4 text-[#FFA116]" />
              Revision History ({logs.length})
            </div>
            <span className="text-xs text-[#9CA3AF]">
              First solved {new Date(problem.firstSolvedAt).toLocaleDateString()}
            </span>
          </div>
          {logs.length === 0 ? (
            <p className="text-xs text-[#9CA3AF]">No revisions recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#383838] text-[#9CA3AF]">
                  <tr>
                    <th className="py-2 pr-4 font-semibold">#</th>
                    <th className="py-2 pr-4 font-semibold">Activity</th>
                    <th className="py-2 pr-4 font-semibold">Language</th>
                    <th className="py-2 pr-4 font-semibold">Notes</th>
                    <th className="py-2 pr-4 font-semibold">Code</th>
                    <th className="py-2 text-right font-semibold">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#333333]">
                  {logs.map((log, idx) => {
                    const isCodeOpen = expandedLogCodeId === log.id;
                    return (
                      <tr key={log.id} className="align-top">
                        <td className="py-2.5 pr-4 font-mono text-[#9CA3AF]">
                          #{logs.length - idx}
                        </td>
                        <td className="py-2.5 pr-4 font-semibold text-[#EFF1F6]">
                          {log.daysSincePrevious === null
                            ? "First solve"
                            : `Revised after ${log.daysSincePrevious} day${
                                log.daysSincePrevious === 1 ? "" : "s"
                              }`}
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-[#D1D5DB]">
                          {log.language || "—"}
                        </td>
                        <td className="py-2.5 pr-4 text-[#9CA3AF]">{log.note || "—"}</td>
                        <td className="py-2.5 pr-4">
                          {log.codeSnippet ? (
                            <div className="space-y-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedLogCodeId(isCodeOpen ? null : log.id)
                                }
                                className="rounded border border-[#3E3E3E] bg-[#1E1E1E] px-2 py-0.5 text-[11px] font-semibold text-[#FFA116] hover:border-[#FFA116]"
                              >
                                {isCodeOpen ? "Hide Code" : "View Code"}
                              </button>
                              {isCodeOpen && (
                                <pre className="max-h-56 max-w-md overflow-auto rounded-lg border border-[#383838] bg-[#1A1A1A] p-2.5 font-mono text-[11px] text-[#EFF1F6]">
                                  {log.codeSnippet}
                                </pre>
                              )}
                            </div>
                          ) : (
                            <span className="text-[#6B7280]">—</span>
                          )}
                        </td>
                        <td className="py-2.5 text-right text-[#9CA3AF]">
                          {new Date(log.solvedAt).toLocaleDateString()}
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
