import { NextRequest, NextResponse } from "next/server";
import { generateProblemsPdf } from "@/lib/pdf";
import { listProblemsWithSummary } from "@/lib/repository";
import { getSessionUser } from "@/lib/session";

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const slug = (searchParams.get("slug") || "").trim().toLowerCase();
  const topicsParam = (searchParams.get("topics") || searchParams.get("tag") || "").trim();
  const difficulty = (searchParams.get("difficulty") || "").trim();

  const selectedTopics = topicsParam
    ? topicsParam
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
    : [];

  const { problems } = await listProblemsWithSummary(user.email);

  if (slug) {
    const target = problems.find((p) => p.slug === slug);
    if (!target) {
      return NextResponse.json({ error: "Problem not found" }, { status: 404 });
    }
    const pdfBytes = await generateProblemsPdf({
      problems: [target],
      selectedTopics: target.topics,
    });
    return new NextResponse(new Uint8Array(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${target.slug}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const lowerTopics = new Set(selectedTopics.map((t) => t.toLowerCase()));
  const filtered = problems.filter((p) => {
    if (difficulty && difficulty !== "All" && p.difficulty !== difficulty) return false;
    if (lowerTopics.size > 0) {
      const pTags = p.topics.length > 0 ? p.topics : ["Untagged"];
      const matchesAny = pTags.some((t) => lowerTopics.has(t.toLowerCase()));
      if (!matchesAny) return false;
    }
    return true;
  });

  const pdfBytes = await generateProblemsPdf({
    problems: filtered,
    selectedTopics,
  });

  const fileSlug =
    selectedTopics.length === 1
      ? `leetreviser-${selectedTopics[0].toLowerCase().replace(/[^a-z0-9-]+/g, "-")}.pdf`
      : selectedTopics.length > 1
      ? "leetreviser-selected-topics.pdf"
      : "leetreviser-notes.pdf";

  return new NextResponse(new Uint8Array(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${fileSlug}"`,
      "Cache-Control": "no-store",
    },
  });
}
