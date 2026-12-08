"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  CalendarClock,
  Check,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  LogOut,
  Minus,
  Pencil,
  Plus,
  Puzzle,
  RotateCcw,
  Save,
  Settings,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { DifficultyBadge } from "@/components/DifficultyBadge";
import { Navbar } from "@/components/Navbar";
import {
  DEFAULT_CYCLE_CONFIG,
  sanitizeCycleConfig,
  type CycleConfig,
  type Difficulty,
} from "@/lib/spaced-repetition";

interface InvitedUserView {
  email: string;
  name: string;
  role: "owner" | "member";
  passcode?: string;
}

const DIFFICULTY_META: Record<
  Difficulty,
  { accentBorder: string; accentText: string; chipBg: string; hint: string }
> = {
  Easy: {
    accentBorder: "border-[#1F433E]",
    accentText: "text-[#00B8A3]",
    chipBg: "bg-[#162C29]",
    hint: "Longer gaps for patterns you solve cleanly.",
  },
  Medium: {
    accentBorder: "border-[#4D3D1C]",
    accentText: "text-[#FFC01E]",
    chipBg: "bg-[#2E2514]",
    hint: "Balanced spacing for core interview problems.",
  },
  Hard: {
    accentBorder: "border-[#4F212B]",
    accentText: "text-[#FF375F]",
    chipBg: "bg-[#2E161C]",
    hint: "Tighter early reviews to reinforce tricky concepts.",
  },
};

export default function SettingsPage() {
  const router = useRouter();
  const [cycles, setCycles] = useState<CycleConfig>({
    Easy: [...DEFAULT_CYCLE_CONFIG.Easy],
    Medium: [...DEFAULT_CYCLE_CONFIG.Medium],
    Hard: [...DEFAULT_CYCLE_CONFIG.Hard],
  });
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [users, setUsers] = useState<InvitedUserView[]>([]);
  const [isOwner, setIsOwner] = useState(false);
  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [invitePasscode, setInvitePasscode] = useState("");
  const [copiedEmail, setCopiedEmail] = useState<string | null>(null);
  const [editingEmail, setEditingEmail] = useState<string | null>(null);
  const [editingPasscode, setEditingPasscode] = useState("");
  const [savingPasscode, setSavingPasscode] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 4000);
  }, []);

  const loadSettings = useCallback(async () => {
    const meRes = await fetch("/api/auth/me", { cache: "no-store" });
    if (!meRes.ok) {
      router.push("/");
      return;
    }
    const meData = await meRes.json();
    const owner = meData?.user?.role === "owner";
    setIsOwner(owner);

    const [cyclesRes, usersRes] = await Promise.all([
      fetch("/api/cycles", { cache: "no-store" }),
      owner ? fetch("/api/users", { cache: "no-store" }) : Promise.resolve(null),
    ]);

    if (cyclesRes.ok) {
      const data = await cyclesRes.json();
      if (data?.cycleConfig) {
        setCycles(sanitizeCycleConfig(data.cycleConfig));
      }
    }
    if (usersRes && usersRes.ok) {
      const uData = await usersRes.json();
      if (Array.isArray(uData.users)) setUsers(uData.users);
    } else if (!owner) {
      setUsers([]);
    }
  }, [router]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  function updateStepDay(difficulty: Difficulty, index: number, nextValue: number) {
    const clamped = Math.max(1, Math.min(365, Math.round(nextValue || 1)));
    setCycles((prev) => {
      const updated = [...prev[difficulty]];
      updated[index] = clamped;
      return { ...prev, [difficulty]: updated };
    });
  }

  function addStep(difficulty: Difficulty) {
    setCycles((prev) => {
      const current = prev[difficulty];
      const last = current[current.length - 1] ?? 1;
      const suggested = Math.min(365, Math.max(last + 1, Math.round(last * 2)));
      return { ...prev, [difficulty]: [...current, suggested] };
    });
  }

  function removeStep(difficulty: Difficulty, index: number) {
    setCycles((prev) => {
      if (prev[difficulty].length <= 1) return prev;
      return {
        ...prev,
        [difficulty]: prev[difficulty].filter((_, i) => i !== index),
      };
    });
  }

  function resetCyclesToDefault() {
    setCycles({
      Easy: [...DEFAULT_CYCLE_CONFIG.Easy],
      Medium: [...DEFAULT_CYCLE_CONFIG.Medium],
      Hard: [...DEFAULT_CYCLE_CONFIG.Hard],
    });
  }

  async function handleSaveCycles(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/cycles", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sanitizeCycleConfig(cycles)),
      });
      if (res.ok) {
        const data = await res.json();
        setCycles(sanitizeCycleConfig(data.cycleConfig));
        showToast("Custom revision cycles saved!");
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleInviteUser(e: React.FormEvent) {
    e.preventDefault();
    if (!inviteEmail.trim() || !invitePasscode.trim()) return;
    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: inviteName.trim(),
        email: inviteEmail.trim(),
        passcode: invitePasscode.trim(),
      }),
    });
    const data = await res.json();
    if (res.ok && Array.isArray(data.users)) {
      setUsers(data.users);
      setInviteName("");
      setInviteEmail("");
      setInvitePasscode("");
      showToast("Access updated!");
    } else {
      showToast(data.error || "Failed to update user");
    }
  }

  async function handleUpdateMemberPasscode(email: string) {
    const trimmed = editingPasscode.trim();
    if (!trimmed) return;
    setSavingPasscode(true);
    try {
      const res = await fetch("/api/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, passcode: trimmed }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.users)) {
        setUsers(data.users);
        setEditingEmail(null);
        setEditingPasscode("");
        showToast(`Updated password for ${email}`);
      } else {
        showToast(data.error || "Failed to update password");
      }
    } finally {
      setSavingPasscode(false);
    }
  }

  async function handleRemoveUser(email: string) {
    const res = await fetch(`/api/users?email=${encodeURIComponent(email)}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (res.ok && Array.isArray(data.users)) {
      setUsers(data.users);
      showToast(`Removed ${email}`);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/";
  }

  const chromeStoreUrl = process.env.NEXT_PUBLIC_CHROME_STORE_URL || "";
  const difficulties: Difficulty[] = ["Easy", "Medium", "Hard"];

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
            Back to Dashboard
          </Link>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Settings className="h-6 w-6 text-[#FFA116]" />
              <h1 className="text-2xl font-bold text-[#EFF1F6]">Settings</h1>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#4F212B] bg-[#2E161C] px-3.5 py-2 text-xs font-semibold text-[#FF375F] hover:bg-[#3d1d24]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
          <p className="mt-1 text-xs text-[#9CA3AF]">
            {isOwner
              ? "Install the Chrome extension, manage workspace users, and customize your revision cycles."
              : "Install the Chrome extension and customize your personal revision cycles."}
          </p>
        </div>

        {toast && (
          <div className="flex items-center gap-2 rounded-xl border border-[#1F433E] bg-[#162C29] px-4 py-3 text-sm font-medium text-[#00B8A3]">
            <Sparkles className="h-4 w-4" />
            {toast}
          </div>
        )}

        {/* 1. Chrome Extension */}
        <section className="rounded-xl border border-[#383838] bg-[#282828] p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#323232] text-[#FFA116]">
                <Puzzle className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#EFF1F6]">Chrome Extension</h2>
                <p className="text-xs text-[#9CA3AF]">
                  Auto-capture Accepted LeetCode solves straight to your tracker.
                </p>
              </div>
            </div>

            {chromeStoreUrl ? (
              <a
                href={chromeStoreUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFA116] px-4 py-2 text-xs font-bold text-[#1A1A1A] hover:bg-[#FFB340]"
              >
                Add to Chrome
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            ) : (
              <a
                href="/api/extension/download"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFA116] px-4 py-2 text-xs font-bold text-[#1A1A1A] hover:bg-[#FFB340]"
              >
                <Download className="h-3.5 w-3.5" />
                Download Extension (.zip)
              </a>
            )}
          </div>
        </section>

        {/* 2. Invited Users (Super Admin only) */}
        {isOwner && (
          <section className="rounded-xl border border-[#383838] bg-[#282828] p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#323232] text-[#FFA116]">
                <Users className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#EFF1F6]">Workspace Users</h2>
                <p className="text-xs text-[#9CA3AF]">
                  Only the Super Admin can add or remove users. Each user gets a completely separate workspace.
                </p>
              </div>
            </div>

            <ul className="space-y-2">
              {users.map((u) => {
                const isMember = u.role !== "owner";
                const isEditing = editingEmail === u.email;
                return (
                  <li
                    key={u.email}
                    className="space-y-2 rounded-lg border border-[#383838] bg-[#1E1E1E] px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#EFF1F6]">{u.name}</span>
                        <span className="text-[#9CA3AF]">{u.email}</span>
                        <span className="rounded bg-[#2E2514] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#FFC01E]">
                          {isMember ? "Member" : "Super Admin"}
                        </span>
                        {isMember && u.passcode && (
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(u.passcode || "");
                              setCopiedEmail(u.email);
                              setTimeout(
                                () => setCopiedEmail((c) => (c === u.email ? null : c)),
                                2000
                              );
                            }}
                            title="Copy member passcode"
                            className="inline-flex items-center gap-1.5 rounded border border-[#383838] bg-[#282828] px-2 py-0.5 font-mono text-[11px] text-[#EFF1F6] transition hover:border-[#FFA116]/60"
                          >
                            <KeyRound className="h-3 w-3 text-[#FFA116]" />
                            <span>{u.passcode}</span>
                            {copiedEmail === u.email ? (
                              <Check className="h-3 w-3 text-[#00B8A3]" />
                            ) : (
                              <Copy className="h-3 w-3 text-[#9CA3AF]" />
                            )}
                          </button>
                        )}
                      </div>

                      {isMember && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (isEditing) {
                                setEditingEmail(null);
                                setEditingPasscode("");
                              } else {
                                setEditingEmail(u.email);
                                setEditingPasscode(u.passcode || "");
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded border border-[#383838] bg-[#282828] px-2 py-1 text-[11px] font-semibold text-[#9CA3AF] transition hover:border-[#FFA116]/60 hover:text-[#FFA116]"
                            title="Edit member password"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>{isEditing ? "Close" : "Edit Password"}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveUser(u.email)}
                            className="text-[#9CA3AF] hover:text-[#FF375F]"
                            title="Remove access"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    {isMember && isEditing && (
                      <div className="flex flex-wrap items-center gap-2 border-t border-[#2E2E2E] pt-2">
                        <input
                          type="text"
                          value={editingPasscode}
                          onChange={(e) => setEditingPasscode(e.target.value)}
                          placeholder="New member password"
                          className="min-w-[180px] flex-1 rounded-lg border border-[#3E3E3E] bg-[#282828] px-3 py-1.5 font-mono text-xs text-[#EFF1F6] placeholder:text-[#6B7280] focus:border-[#FFA116] focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={savingPasscode || !editingPasscode.trim()}
                          onClick={() => handleUpdateMemberPasscode(u.email)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#FFA116] px-3 py-1.5 text-xs font-bold text-[#1A1A1A] hover:bg-[#FFB340] disabled:opacity-50"
                        >
                          <Save className="h-3 w-3" />
                          {savingPasscode ? "Saving..." : "Save"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingEmail(null);
                            setEditingPasscode("");
                          }}
                          className="rounded-lg border border-[#3E3E3E] bg-[#282828] px-2.5 py-1.5 text-xs font-semibold text-[#9CA3AF] hover:text-[#EFF1F6]"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>

            <form onSubmit={handleInviteUser} className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-12">
              <input
                type="text"
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                placeholder="Name"
                className="rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] px-3 py-2 text-xs text-[#EFF1F6] placeholder:text-[#6B7280] focus:border-[#FFA116] focus:outline-none sm:col-span-3"
              />
              <input
                required
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="user@example.com"
                className="rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] px-3 py-2 text-xs text-[#EFF1F6] placeholder:text-[#6B7280] focus:border-[#FFA116] focus:outline-none sm:col-span-4"
              />
              <input
                required
                type="text"
                value={invitePasscode}
                onChange={(e) => setInvitePasscode(e.target.value)}
                placeholder="Passcode"
                className="rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] px-3 py-2 text-xs text-[#EFF1F6] placeholder:text-[#6B7280] focus:border-[#FFA116] focus:outline-none sm:col-span-3"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#FFA116] px-3 py-2 text-xs font-bold text-[#1A1A1A] hover:bg-[#FFB340] sm:col-span-2"
              >
                <Plus className="h-3.5 w-3.5" />
                Grant
              </button>
            </form>
          </section>
        )}

        {/* 3. Custom Revision Cycles */}
        <form
          onSubmit={handleSaveCycles}
          className="rounded-xl border border-[#383838] bg-[#282828] p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#323232] text-[#FFA116]">
                <CalendarClock className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#EFF1F6]">Custom Revision Cycles</h2>
                <p className="text-xs text-[#9CA3AF]">
                  Add, remove, or fine-tune the day intervals for each difficulty level.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={resetCyclesToDefault}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#3E3E3E] bg-[#1E1E1E] px-3 py-1.5 text-xs font-semibold text-[#9CA3AF] hover:border-[#FFA116]/60 hover:text-[#EFF1F6]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Default
            </button>
          </div>

          <div className="space-y-4">
            {difficulties.map((difficulty) => {
              const steps = cycles[difficulty];
              const meta = DIFFICULTY_META[difficulty];
              return (
                <div
                  key={difficulty}
                  className={`rounded-xl border ${meta.accentBorder} bg-[#1E1E1E] p-4 space-y-3`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <DifficultyBadge difficulty={difficulty} />
                      <span className="text-xs text-[#9CA3AF]">{meta.hint}</span>
                    </div>
                    <span className="text-xs font-medium text-[#9CA3AF]">
                      {steps.length} step{steps.length === 1 ? "" : "s"}
                    </span>
                  </div>

                  {/* Interactive Step Pills */}
                  <div className="flex flex-wrap items-center gap-2">
                    {steps.map((days, idx) => (
                      <div
                        key={`${difficulty}-step-${idx}`}
                        className="flex items-center gap-1.5 rounded-lg border border-[#383838] bg-[#282828] px-2.5 py-1.5 shadow-xs"
                      >
                        <span className={`text-[11px] font-bold ${meta.accentText}`}>
                          R{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateStepDay(difficulty, idx, days - 1)}
                          className="flex h-5 w-5 items-center justify-center rounded bg-[#323232] text-[#9CA3AF] hover:text-[#EFF1F6]"
                          aria-label={`Decrease ${difficulty} step ${idx + 1}`}
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          max={365}
                          value={days}
                          onChange={(e) =>
                            updateStepDay(difficulty, idx, Number(e.target.value))
                          }
                          className="w-11 rounded bg-[#1A1A1A] py-0.5 text-center font-mono text-xs font-bold text-[#EFF1F6] focus:outline-none focus:ring-1 focus:ring-[#FFA116]"
                        />
                        <span className="text-[11px] text-[#9CA3AF]">d</span>
                        <button
                          type="button"
                          onClick={() => updateStepDay(difficulty, idx, days + 1)}
                          className="flex h-5 w-5 items-center justify-center rounded bg-[#323232] text-[#9CA3AF] hover:text-[#EFF1F6]"
                          aria-label={`Increase ${difficulty} step ${idx + 1}`}
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                        {steps.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeStep(difficulty, idx)}
                            className="ml-0.5 text-[#6B7280] hover:text-[#FF375F]"
                            aria-label={`Remove ${difficulty} step ${idx + 1}`}
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))}

                    <button
                      type="button"
                      onClick={() => addStep(difficulty)}
                      className={`inline-flex items-center gap-1 rounded-lg border border-dashed border-[#4A4A4A] ${meta.chipBg} px-3 py-1.5 text-xs font-semibold ${meta.accentText} transition hover:border-[#FFA116]`}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Step
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex justify-end pt-1">
            <button
              disabled={saving}
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-[#FFA116] px-5 py-2 text-sm font-bold text-[#1A1A1A] hover:bg-[#FFB340] disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save Cycles"}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
