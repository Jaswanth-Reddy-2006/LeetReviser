"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, ListChecks, Plus, Settings } from "lucide-react";
import { Logo } from "@/components/Logo";

export function Navbar({ userName }: { userName?: string | null }) {
  const pathname = usePathname();

  const navLinkClass = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
      active
        ? "bg-[#323232] text-[#EFF1F6]"
        : "text-[#9CA3AF] hover:bg-[#282828] hover:text-[#EFF1F6]"
    }`;

  return (
    <header className="sticky top-0 z-30 border-b border-[#333333] bg-[#222222]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-5">
          <Link href="/" className="flex items-center gap-2.5">
            <Logo size={32} />
            <span className="text-base font-bold tracking-tight text-[#EFF1F6]">
              LeetReviser
            </span>
          </Link>

          <nav className="flex items-center gap-1">
            <Link href="/" className={navLinkClass(pathname === "/")}>
              <LayoutDashboard className="h-3.5 w-3.5" />
              Dashboard
            </Link>
            <Link href="/problems" className={navLinkClass(pathname === "/problems")}>
              <ListChecks className="h-3.5 w-3.5" />
              Problems
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {userName && (
            <span className="hidden text-xs font-medium text-[#9CA3AF] sm:inline">
              {userName}
            </span>
          )}
          <Link
            href="/log"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFA116] px-3.5 py-1.5 text-xs font-bold text-[#1A1A1A] transition hover:bg-[#FFB340]"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            Log Question
          </Link>
          <Link
            href="/settings"
            title="Settings & Revision Cycles"
            aria-label="Settings"
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${
              pathname === "/settings"
                ? "border-[#FFA116] bg-[#323232] text-[#FFA116]"
                : "border-[#383838] bg-[#282828] text-[#9CA3AF] hover:border-[#FFA116]/60 hover:text-[#EFF1F6]"
            }`}
          >
            <Settings className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </header>
  );
}
