import { NextRequest, NextResponse } from "next/server";
import { listProblemsWithSummary } from "@/lib/repository";
import { getSessionUser } from "@/lib/session";
import { isDueForReview } from "@/lib/spaced-repetition";

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { problems, summary } = await listProblemsWithSummary(user.email);
    const { searchParams } = new URL(req.url);
    const dueOnly = searchParams.get("due") === "true";
    const difficulty = searchParams.get("difficulty");
    const search = (searchParams.get("search") || "").trim().toLowerCase();

    const now = new Date();
    const filtered = problems.filter((p) => {
      if (dueOnly && !isDueForReview(p.nextReviewAt, now)) return false;
      if (difficulty && difficulty !== "All" && p.difficulty !== difficulty) return false;
      if (search) {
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
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    return NextResponse.json({ problems: filtered, summary });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load problems" },
      { status: 500 }
    );
  }
}
