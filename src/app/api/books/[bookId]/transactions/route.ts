import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";

type RouteParams = { params: Promise<{ bookId: string }> };

async function requireMembership(userId: string, bookId: string) {
  return prisma.bookMember.findUnique({ where: { bookId_userId: { bookId, userId } } });
}

export async function GET(_req: NextRequest, { params }: RouteParams) {
  const { bookId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const membership = await requireMembership(user.id, bookId);
  if (!membership) return NextResponse.json({ error: "Not a member of this book" }, { status: 403 });

  // Only what the app uses — no join to the category table (the app shows
  // category names from its own local list), and fewer fields per entry.
  const transactions = await prisma.transaction.findMany({
    where: { bookId },
    orderBy: { date: "desc" },
    select: {
      id: true,
      amount: true,
      type: true,
      note: true,
      date: true,
      position: true,
      createdAt: true,
      updatedAt: true,
      categoryId: true,
      createdByUserId: true,
      updatedByUserId: true,
    },
  });

  // Look up the usernames of whoever added / edited these entries (one query)
  const userIds = new Set<string>();
  for (const t of transactions) {
    if (t.createdByUserId) userIds.add(t.createdByUserId);
    if (t.updatedByUserId) userIds.add(t.updatedByUserId);
  }
  const users = userIds.size
    ? await prisma.user.findMany({
        where: { id: { in: Array.from(userIds) } },
        select: { id: true, username: true },
      })
    : [];
  const usernames = new Map(users.map((u) => [u.id, u.username]));

  return NextResponse.json(
    transactions.map(({ createdByUserId, updatedByUserId, ...t }) => ({
      ...t,
      createdById: createdByUserId,
      createdByName: createdByUserId ? (usernames.get(createdByUserId) ?? null) : null,
      updatedById: updatedByUserId,
      updatedByName: updatedByUserId ? (usernames.get(updatedByUserId) ?? null) : null,
    }))
  );
}

export async function POST(req: NextRequest, { params }: RouteParams) {
  const { bookId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const membership = await requireMembership(user.id, bookId);
  if (!membership || membership.role === "VIEWER") {
    return NextResponse.json({ error: "You don't have permission to add transactions to this book" }, { status: 403 });
  }

  const body = await req.json();
  if (typeof body?.amount !== "number") {
    return NextResponse.json({ error: "amount (number) is required" }, { status: 400 });
  }

  // An entry can only use a category that belongs to this same book
  if (body.categoryId) {
    const category = await prisma.category.findFirst({ where: { id: body.categoryId, bookId } });
    if (!category) {
      return NextResponse.json({ error: "Category not found in this book" }, { status: 400 });
    }
  }

  const date = body.date ? new Date(body.date) : new Date();
  if (isNaN(date.getTime())) {
    return NextResponse.json({ error: "Invalid date" }, { status: 400 });
  }

  // Where the entry sits within its day. Older versions of the app don't send
  // one — those entries go to the bottom, which is where a new entry belongs.
  let position: number;
  if (typeof body.position === "number" && Number.isFinite(body.position)) {
    position = body.position;
  } else {
    const last = await prisma.transaction.aggregate({ where: { bookId }, _max: { position: true } });
    position = (last._max.position ?? 0) + 1000;
  }

  const data = {
    amount: body.amount,
    // Anything other than an explicit CREDIT is stored as a DEBIT
    type: (body.type === "CREDIT" ? "CREDIT" : "DEBIT") as "CREDIT" | "DEBIT",
    note: body.note ?? null,
    date,
    position,
    bookId,
    categoryId: body.categoryId ?? null,
    createdByUserId: user.id,
  };

  const transaction = body.id
    ? await prisma.transaction.upsert({
        where: { id: body.id }, update: {}, create: { id: body.id, ...data }, include: { category: true },
      })
    : await prisma.transaction.create({ data, include: { category: true } });

  return NextResponse.json(transaction, { status: 201 });
}
