import { NextRequest, NextResponse } from "next/server";
import { deleteUserData } from "@/lib/repository";
import {
  getAllowedUsers,
  getSessionUser,
  saveAllowedUsers,
  type AllowedUser,
} from "@/lib/session";

function serializeUserForAdmin(u: AllowedUser) {
  return {
    email: u.email,
    name: u.name,
    role: u.role,
    ...(u.role !== "owner" ? { passcode: u.passcode } : {}),
  };
}

export async function GET() {
  const session = await getSessionUser();
  if (!session || session.role !== "owner") {
    return NextResponse.json({ error: "Super admin access required" }, { status: 403 });
  }
  const users = await getAllowedUsers();
  return NextResponse.json({
    users: users.map(serializeUserForAdmin),
  });
}

export async function POST(req: NextRequest) {
  const session = await getSessionUser();
  if (!session || session.role !== "owner") {
    return NextResponse.json({ error: "Owner access required" }, { status: 403 });
  }

  const body = (await req.json()) as {
    email?: string;
    passcode?: string;
    name?: string;
  };
  const email = (body.email || "").trim().toLowerCase();
  const passcode = (body.passcode || "").trim();
  const name = (body.name || "").trim() || email.split("@")[0];

  if (!email || !passcode) {
    return NextResponse.json({ error: "Email and passcode are required" }, { status: 400 });
  }

  const users = await getAllowedUsers();
  const existingIdx = users.findIndex((u) => u.email.toLowerCase() === email);
  if (existingIdx >= 0) {
    if (users[existingIdx].role === "owner") {
      return NextResponse.json({ error: "Cannot modify super admin here" }, { status: 400 });
    }
    users[existingIdx] = { ...users[existingIdx], passcode, name };
  } else {
    const newUser: AllowedUser = { email, passcode, name, role: "member" };
    users.push(newUser);
  }

  await saveAllowedUsers(users);
  return NextResponse.json({
    users: users.map(serializeUserForAdmin),
  });
}

export async function PATCH(req: NextRequest) {
  const session = await getSessionUser();
  if (!session || session.role !== "owner") {
    return NextResponse.json({ error: "Owner access required" }, { status: 403 });
  }

  const body = (await req.json()) as {
    email?: string;
    passcode?: string;
    name?: string;
  };
  const email = (body.email || "").trim().toLowerCase();
  const passcode = (body.passcode || "").trim();
  const name = body.name?.trim();

  if (!email || !passcode) {
    return NextResponse.json({ error: "Email and new passcode are required" }, { status: 400 });
  }

  const users = await getAllowedUsers();
  const existingIdx = users.findIndex((u) => u.email.toLowerCase() === email);
  if (existingIdx === -1) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }
  if (users[existingIdx].role === "owner") {
    return NextResponse.json({ error: "Cannot edit super admin passcode here" }, { status: 400 });
  }

  users[existingIdx] = {
    ...users[existingIdx],
    passcode,
    ...(name ? { name } : {}),
  };

  await saveAllowedUsers(users);
  return NextResponse.json({
    users: users.map(serializeUserForAdmin),
  });
}

export async function DELETE(req: NextRequest) {
  const session = await getSessionUser();
  if (!session || session.role !== "owner") {
    return NextResponse.json({ error: "Owner access required" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const email = (searchParams.get("email") || "").trim().toLowerCase();
  const users = await getAllowedUsers();
  const target = users.find((u) => u.email.toLowerCase() === email);
  if (!target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }
  if (target.role === "owner") {
    return NextResponse.json({ error: "Cannot remove owner account" }, { status: 400 });
  }

  const nextUsers = users.filter((u) => u.email.toLowerCase() !== email);
  await saveAllowedUsers(nextUsers);
  await deleteUserData(email);
  return NextResponse.json({
    users: nextUsers.map(serializeUserForAdmin),
  });
}
