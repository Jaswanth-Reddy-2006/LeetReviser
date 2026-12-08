import { NextRequest, NextResponse } from "next/server";
import { recordSubmission } from "@/lib/repository";
import { getSessionUser } from "@/lib/session";
import type { SubmissionPayload } from "@/lib/types";

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to LeetReviser first" }, { status: 401 });
  }

  try {
    const body = (await req.json()) as Partial<SubmissionPayload>;
    if (body.accepted === false) {
      return NextResponse.json(
        { error: "Only accepted submissions are recorded" },
        { status: 400 }
      );
    }
    if (!body.title && !body.url && !body.slug) {
      return NextResponse.json(
        { error: "Missing required problem identifier (title, url, or slug)" },
        { status: 400 }
      );
    }

    const payload: SubmissionPayload = {
      slug: body.slug,
      leetcodeNumber: body.leetcodeNumber ?? null,
      title: body.title || body.slug || "Untitled Problem",
      url: body.url || "",
      difficulty: body.difficulty,
      topics: body.topics,
      description: body.description,
      confidence: body.confidence,
      language: body.language,
      code: body.code,
      accepted: body.accepted,
      score: body.score,
      runtime: body.runtime,
      memory: body.memory,
      runtimePercentile: body.runtimePercentile,
      memoryPercentile: body.memoryPercentile,
      notesToFutureSelf: body.notesToFutureSelf,
      aiSummary: body.aiSummary,
      tutorialLinks: body.tutorialLinks,
      customFields: body.customFields,
      customCycleDays: body.customCycleDays,
      nextReviewDaysOverride: body.nextReviewDaysOverride,
      note: body.note,
      source: "manual",
    };

    const result = await recordSubmission(user.email, payload);
    return NextResponse.json(result, { status: result.isFirstSolve ? 201 : 200 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to record submission" },
      { status: 500 }
    );
  }
}
