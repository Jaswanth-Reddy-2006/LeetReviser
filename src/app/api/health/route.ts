import { NextResponse } from "next/server";
import { getHealthStatus } from "@/lib/repository";
import { getSessionUser } from "@/lib/session";

export async function GET() {
  const user = await getSessionUser();
  const health = await getHealthStatus(user?.email);
  return NextResponse.json({
    ...health,
    authenticated: Boolean(user),
  });
}
