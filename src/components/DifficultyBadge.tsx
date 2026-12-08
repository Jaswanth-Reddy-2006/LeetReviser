"use client";

import type { Difficulty } from "@/lib/spaced-repetition";

export function DifficultyBadge({ difficulty }: { difficulty: Difficulty }) {
  const styles: Record<Difficulty, string> = {
    Easy: "bg-[#162C29] text-[#00B8A3] border-[#1F433E]",
    Medium: "bg-[#2E2514] text-[#FFC01E] border-[#4D3D1C]",
    Hard: "bg-[#2E161C] text-[#FF375F] border-[#4F212B]",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles[difficulty]}`}
    >
      {difficulty}
    </span>
  );
}
