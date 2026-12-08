import { NextRequest, NextResponse } from "next/server";
import {
  deleteProblemById,
  getProblemLogs,
  listProblemsWithSummary,
  updateProblemById,
} from "@/lib/repository";
import { getSessionUser } from "@/lib/session";
import type { ProblemPatchPayload } from "@/lib/types";

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

async function resolveProblem(idOrSlug: string) {
  const { problems, summary } = await listProblemsWithSummary();
  const numericId = Number(idOrSlug);
  const problem =
    Number.isInteger(numericId) && numericId > 0
      ? problems.find((p) => p.id === numericId) || null
      : problems.find((p) => p.slug === idOrSlug.toLowerCase()) || null;
  return { problem, cycleConfig: summary.cycleConfig };
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const { problem, cycleConfig } = await resolveProblem(id);
  if (!problem) {
    return NextResponse.json({ error: "Problem not found" }, { status: 404 });
  }

  const logs = await getProblemLogs(problem.id);
  return NextResponse.json({ problem, logs, cycleConfig });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const { problem: target } = await resolveProblem(id);
  if (!target) {
    return NextResponse.json({ error: "Problem not found" }, { status: 404 });
  }

  try {
    const patch = (await req.json()) as ProblemPatchPayload;
    const result = await updateProblemById(target.id, patch);
    if (!result.problem) {
      return NextResponse.json({ error: "Problem not found" }, { status: 404 });
    }
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to update problem" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const { problem: target } = await resolveProblem(id);
  if (!target) {
    return NextResponse.json({ error: "Problem not found" }, { status: 404 });
  }

  const deleted = await deleteProblemById(target.id);
  if (!deleted) {
    return NextResponse.json({ error: "Problem not found" }, { status: 404 });
  }
  return NextResponse.json({ deleted: true });
}
