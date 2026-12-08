import { NextRequest, NextResponse } from "next/server";
import { getCycleConfig, saveCycleConfig } from "@/lib/repository";
import { getSessionUser } from "@/lib/session";
import type { CycleConfig } from "@/lib/spaced-repetition";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const cycleConfig = await getCycleConfig(user.email);
  return NextResponse.json({ cycleConfig });
}

export async function PUT(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await req.json()) as Partial<CycleConfig>;
    const cycleConfig = await saveCycleConfig(user.email, body);
    return NextResponse.json({ cycleConfig });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to save cycle config" },
      { status: 500 }
    );
  }
}
