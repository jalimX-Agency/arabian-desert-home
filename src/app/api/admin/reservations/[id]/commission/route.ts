import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { db } from "@/lib/db";
import { roundMoney } from "@/lib/money";

/** { commission: number } types the platform's commission by hand; { commission: null } goes back to the calculation. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const deny = await requireAdmin();
  if (deny) return deny;
  const { id } = await params;
  const body = await req.json().catch(() => ({}));

  const reservation = await db.reservation.findUnique({ where: { id }, select: { channel: true, totalAmount: true } });
  if (!reservation || reservation.channel !== "booking.com") {
    return NextResponse.json({ error: "Réservation Booking.com introuvable." }, { status: 404 });
  }

  const commission = body.commission === null ? null : Number(body.commission);
  if (commission !== null && (!Number.isFinite(commission) || commission < 0 || commission > reservation.totalAmount)) {
    return NextResponse.json({ error: "La commission doit être comprise entre 0 et le total de la réservation." }, { status: 400 });
  }
  await db.reservation.update({ where: { id }, data: { commission: commission === null ? null : roundMoney(commission) } });
  return NextResponse.json({ ok: true });
}
