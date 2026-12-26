import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { db } from "@/lib/db";
import type { AdminCounts } from "@/lib/admin-counts";

/** Badges of the admin menu. Counts reservations, not their lines. */
export async function GET() {
  const deny = await requireAdmin();
  if (deny) return deny;

  const [lines, unread] = await Promise.all([
    db.booking.findMany({
      where: { status: { in: ["pending", "payment_review"] } },
      select: { id: true, reservationId: true, status: true },
    }),
    db.contactMessage.count({ where: { read: false } }),
  ]);
  const count = (status: string) =>
    new Set(lines.filter((l) => l.status === status).map((l) => l.reservationId ?? l.id)).size;

  const counts: AdminCounts = { pending: count("pending"), toReview: count("payment_review"), unread };
  return NextResponse.json(counts);
}
