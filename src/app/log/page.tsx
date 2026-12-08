"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, Plus, Save, Trash2 } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import {
  DEFAULT_CYCLE_CONFIG,
  type CycleConfig,
  type Difficulty,
} from "@/lib/spaced-repetition";
import type { TutorialLink } from "@/lib/types";

function parseTitleFromLeetCodeUrl(rawUrl: string): string | null {
  const match = rawUrl.match(/leetcode\.com\/problems\/([a-z0-9-]+)/i);
  if (!match?.[1]) return null;
  return match[1]
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export default function LogQuestionPage() {
  const router = useRouter();
  const [cycleConfig, setCycleConfig] = useState<CycleConfig>(DEFAULT_CYCLE_CONFIG);
  const [url, setUrl] = useState("");
  const [leetcodeNumber, setLeetcodeNumber] = useState("");
  const [title, setTitle] = useState("");
  const [difficulty, setDifficulty] = useState<Difficulty>("Medium");
  const [topics, setTopics] = useState("");
  const [nextReviewDays, setNextReviewDays] = useState("");
  const [description, setDescription] = useState("");
  const [notesToFutureSelf, setNotesToFutureSelf] = useState("");
  const [aiSummary, setAiSummary] = useState("");
  const [code, setCode] = useState("");
  const [language, setLanguage] = useState("");
  const [links, setLinks] = useState<TutorialLink[]>([]);
  const [newLinkKind, setNewLinkKind] = useState<TutorialLink["kind"]>("video");
  const [newLinkTitle, setNewLinkTitle] = useState("");
  const [newLinkUrl, setNewLinkUrl] = useState("");
  const [customEntries, setCustomEntries] = useState<Array<{ key: string; value: string }>>([]);
  const [newFieldKey, setNewFieldKey] = useState("");
  const [newFieldValue, setNewFieldValue] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => {
        if (!r.ok) router.push("/");
      })
      .catch(() => {});

    fetch("/api/cycles")
      .then((r) => r.json())
      .then((data) => {
        if (data?.cycleConfig) setCycleConfig(data.cycleConfig);
      })
      .catch(() => {});
  }, [router]);

  function handleUrlChange(nextUrl: string) {
    setUrl(nextUrl);
    if (!title.trim()) {
      const inferred = parseTitleFromLeetCodeUrl(nextUrl);
      if (inferred) setTitle(inferred);
    }
  }

  function addLink() {
    const linkUrl = newLinkUrl.trim();
    if (!linkUrl) return;
    setLinks((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: newLinkTitle.trim() || linkUrl,
        url: linkUrl,
        kind: newLinkKind,
      },
    ]);
    setNewLinkTitle("");
    setNewLinkUrl("");
  }

  function addCustomField() {
    const key = newFieldKey.trim();
    if (!key) return;
    setCustomEntries((prev) => [...prev, { key, value: newFieldValue.trim() }]);
    setNewFieldKey("");
    setNewFieldValue("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!title.trim() && !url.trim()) {
      setError("Please enter a problem title or LeetCode URL.");
      return;
    }

    setSubmitting(true);
    try {
      const customFields: Record<string, string> = {};
      for (const entry of customEntries) {
        if (entry.key.trim()) customFields[entry.key.trim()] = entry.value.trim();
      }

      const res = await fetch("/api/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim() || parseTitleFromLeetCodeUrl(url) || "LeetCode Problem",
          url: url.trim(),
          leetcodeNumber: leetcodeNumber ? Number(leetcodeNumber) : null,
          difficulty,
          confidence: "medium",
          topics: topics
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
          description: description.trim(),
          notesToFutureSelf: notesToFutureSelf.trim(),
          aiSummary: aiSummary.trim(),
          code,
          language: language.trim(),
          tutorialLinks: links,
          customFields,
          nextReviewDaysOverride: nextReviewDays ? Number(nextReviewDays) : null,
          source: "manual",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save question");
        return;
      }
      router.push(`/${data.problem.slug}`);
    } finally {
      setSubmitting(false);
    }
  }

  const activeCycle = cycleConfig[difficulty].map((d) => `+${d}d`).join(" → ");

  return (
    <div className="min-h-screen bg-[#1A1A1A] text-[#EFF1F6]">
      <Navbar />

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9CA3AF] hover:text-[#FFA116]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Questions
          </Link>
          <h1 className="mt-2 text-2xl font-bold text-[#EFF1F6]">Add LeetCode Question</h1>
          <p className="text-xs text-[#9CA3AF]">
            Schedule runs automatically from your{" "}
            <Link href="/settings" className="text-[#FFA116] hover:underline">
              Settings cycle
            </Link>{" "}
            ({difficulty}: {activeCycle}).
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-[#4F212B] bg-[#2E161C] px-4 py-3 text-sm text-[#FF375F]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <section className="rounded-xl border border-[#383838] bg-[#282828] p-5 space-y-4">
            <h2 className="text-sm font-bold text-[#EFF1F6]">Question Details</h2>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#9CA3AF]">
                LeetCode URL *
              </label>
              <input
                required
                type="url"
                value={url}
                onChange={(e) => handleUrlChange(e.target.value)}
                placeholder="https://leetcode.com/problems/problem-slug/"
                className="w-full rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] px-3.5 py-2.5 text-sm text-[#EFF1F6] placeholder:text-[#6B7280] focus:border-[#FFA116] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <div className="sm:col-span-1">
                <label className="mb-1.5 block text-xs font-semibold text-[#9CA3AF]">
                  Number (#)
                </label>
                <input
                  type="number"
                  value={leetcodeNumber}
                  onChange={(e) => setLeetcodeNumber(e.target.value)}
                  placeholder="1"
                  className="w-full rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] px-3.5 py-2.5 text-sm text-[#EFF1F6] placeholder:text-[#6B7280] focus:border-[#FFA116] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="mb-1.5 block text-xs font-semibold text-[#9CA3AF]">
                  Question Title *
                </label>
                <input
                  required
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Two Sum"
                  className="w-full rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] px-3.5 py-2.5 text-sm text-[#EFF1F6] placeholder:text-[#6B7280] focus:border-[#FFA116] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#9CA3AF]">
                  Your Difficulty
                </label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                  className="w-full rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] px-3.5 py-2.5 text-sm text-[#EFF1F6] focus:border-[#FFA116] focus:outline-none"
                >
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#9CA3AF]">
                  Topics (comma-separated)
                </label>
                <input
                  type="text"
                  value={topics}
                  onChange={(e) => setTopics(e.target.value)}
                  placeholder="Array, Hash Table"
                  className="w-full rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] px-3.5 py-2.5 text-sm text-[#EFF1F6] placeholder:text-[#6B7280] focus:border-[#FFA116] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#9CA3AF]">
                  First Review Days (Optional)
                </label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={nextReviewDays}
                  onChange={(e) => setNextReviewDays(e.target.value)}
                  placeholder={`Auto (${cycleConfig[difficulty][0]}d)`}
                  className="w-full rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] px-3.5 py-2.5 text-sm text-[#EFF1F6] placeholder:text-[#6B7280] focus:border-[#FFA116] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#9CA3AF]">
                Question Summary (Optional)
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Summarize the problem constraints or problem statement..."
                className="w-full rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] p-3 text-sm text-[#EFF1F6] placeholder:text-[#6B7280] focus:border-[#FFA116] focus:outline-none"
              />
            </div>
          </section>

          <section className="rounded-xl border border-[#383838] bg-[#282828] p-5 space-y-4">
            <h2 className="text-sm font-bold text-[#EFF1F6]">
              Notes, YouTube Tutorials & Custom Fields
            </h2>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#9CA3AF]">
                Note to Future Self
              </label>
              <textarea
                rows={3}
                value={notesToFutureSelf}
                onChange={(e) => setNotesToFutureSelf(e.target.value)}
                placeholder="Key trick, edge cases, or mistakes to remember next time..."
                className="w-full rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] p-3 text-sm text-[#EFF1F6] placeholder:text-[#6B7280] focus:border-[#FFA116] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#9CA3AF]">
                ChatGPT / Editorial Key Takeaway
              </label>
              <textarea
                rows={3}
                value={aiSummary}
                onChange={(e) => setAiSummary(e.target.value)}
                placeholder="Paste ChatGPT intuition, pattern summary, or time/space complexity..."
                className="w-full rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] p-3 text-sm text-[#EFF1F6] placeholder:text-[#6B7280] focus:border-[#FFA116] focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#9CA3AF]">
                YouTube Tutorials / ChatGPT / Editorial Links
              </label>
              {links.map((link) => (
                <div
                  key={link.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#383838] bg-[#1E1E1E] px-3 py-2 text-xs"
                >
                  <span className="truncate text-[#EFF1F6]">
                    <span className="mr-2 rounded bg-[#2E2514] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#FFC01E]">
                      {link.kind}
                    </span>
                    {link.title} ({link.url})
                  </span>
                  <button
                    type="button"
                    onClick={() => setLinks((prev) => prev.filter((l) => l.id !== link.id))}
                    className="text-[#9CA3AF] hover:text-[#FF375F]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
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
                  placeholder="Label (e.g. NeetCode)"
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
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#9CA3AF]">
                Custom Optional Fields
              </label>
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
                    className="w-1/3 rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] px-3 py-2 text-xs font-semibold text-[#EFF1F6]"
                  />
                  <input
                    type="text"
                    value={entry.value}
                    onChange={(e) => {
                      const next = [...customEntries];
                      next[idx] = { ...next[idx], value: e.target.value };
                      setCustomEntries(next);
                    }}
                    className="flex-1 rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] px-3 py-2 text-xs text-[#EFF1F6]"
                  />
                  <button
                    type="button"
                    onClick={() => setCustomEntries((prev) => prev.filter((_, i) => i !== idx))}
                    className="px-2 text-[#9CA3AF] hover:text-[#FF375F]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newFieldKey}
                  onChange={(e) => setNewFieldKey(e.target.value)}
                  placeholder="Field name (e.g. Pattern)"
                  className="w-1/3 rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] px-3 py-2 text-xs text-[#EFF1F6] placeholder:text-[#6B7280]"
                />
                <input
                  type="text"
                  value={newFieldValue}
                  onChange={(e) => setNewFieldValue(e.target.value)}
                  placeholder="Value (e.g. Sliding Window)"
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
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div className="sm:col-span-1">
                <label className="mb-1.5 block text-xs font-semibold text-[#9CA3AF]">
                  Language (Optional)
                </label>
                <input
                  type="text"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  placeholder="Python / C++"
                  className="w-full rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] px-3 py-2 text-xs text-[#EFF1F6] placeholder:text-[#6B7280]"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="mb-1.5 block text-xs font-semibold text-[#9CA3AF]">
                  Solution Code Snippet (Optional)
                </label>
                <textarea
                  rows={3}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Paste your accepted solution..."
                  className="w-full rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] p-3 font-mono text-xs text-[#EFF1F6] placeholder:text-[#6B7280]"
                />
              </div>
            </div>
          </section>

          <div className="flex items-center justify-end gap-3">
            <Link
              href="/"
              className="rounded-lg border border-[#3E3E3E] bg-[#282828] px-4 py-2 text-sm font-semibold text-[#D1D5DB] hover:bg-[#323232]"
            >
              Cancel
            </Link>
            <button
              disabled={submitting}
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-[#FFA116] px-5 py-2 text-sm font-bold text-[#1A1A1A] hover:bg-[#FFB340] disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {submitting ? "Saving..." : "Save Question"}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
