import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";

// Letters, digits and underscores, 3–20 characters. Stored lowercase so
// "Rahul" and "rahul" can't both exist.
const USERNAME_RE = /^[a-z0-9_]{3,20}$/;

async function currentUser() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user;
}

// GET /api/me -> { id, username } for the logged-in user
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  // The sign-up trigger normally creates this row; make sure it exists anyway
  const row = await prisma.user.upsert({
    where: { id: user.id },
    update: {},
    create: { id: user.id, email: user.email ?? `${user.id}@unknown.invalid` },
    select: { id: true, username: true },
  });
  return NextResponse.json(row);
}

// PATCH /api/me { username } -> choose or change your username
export async function PATCH(req: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const username = typeof body?.username === "string" ? body.username.trim().toLowerCase() : "";
  if (!USERNAME_RE.test(username)) {
    return NextResponse.json(
      { error: "Use 3–20 letters, numbers or underscores (no spaces)." },
      { status: 400 }
    );
  }

  try {
    const row = await prisma.user.upsert({
      where: { id: user.id },
      update: { username },
      create: { id: user.id, email: user.email ?? `${user.id}@unknown.invalid`, username },
      select: { id: true, username: true },
    });
    return NextResponse.json(row);
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") {
      return NextResponse.json({ error: "That username is already taken." }, { status: 409 });
    }
    throw e;
  }
}
