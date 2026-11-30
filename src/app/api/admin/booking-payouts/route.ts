import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { db } from "@/lib/db";
import { roundMoney } from "@/lib/money";
import { BOOKING_CHANNEL, bookingPayoutRows, getCommissionRate, saveCommissionRate } from "@/lib/booking-payouts";

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** All Booking.com reservations with their commission and payout state; the page groups them by month. */
export async function GET() {
  const deny = await requireAdmin();
  if (deny) return deny;
  const [rows, rate] = await Promise.all([bookingPayoutRows(), getCommissionRate()]);
  return NextResponse.json({ rows, rate });
}

/**
 * One of:
 *  { rate }                                 default commission percentage
 *  { id, commission }                       commission of one reservation (null clears it)
 *  { ids, received: "YYYY-MM-DD" | null }   mark (or unmark) payouts as arrived
 */
export async function PATCH(req: NextRequest) {
  const deny = await requireAdmin();
  if (deny) return deny;
  const body = await req.json().catch(() => ({}));

  if ("rate" in body) {
    const rate = Number(body.rate);
    if (!Number.isFinite(rate) || rate <= 0 || rate >= 100) return bad("Taux invalide : entre 0 et 100 %.");
    await saveCommissionRate(rate);
    return NextResponse.json({ ok: true });
  }

  if (typeof body.id === "string" && "commission" in body) {
    const r = await db.reservation.findUnique({ where: { id: body.id }, select: { channel: true, totalAmount: true } });
    if (!r || r.channel !== BOOKING_CHANNEL) return bad("Réservation Booking.com introuvable.", 404);
    const commission = body.commission === null ? null : Number(body.commission);
    if (commission !== null && (!Number.isFinite(commission) || commission < 0 || commission > r.totalAmount)) {
      return bad("La commission doit être comprise entre 0 et le total de la réservation.");
    }
    await db.reservation.update({
      where: { id: body.id },
      // Without a commission the net is unknown, so it cannot count as received.
      data: commission === null ? { commission: null, payoutReceivedAt: null } : { commission: roundMoney(commission) },
    });
    return NextResponse.json({ ok: true });
  }

  if (Array.isArray(body.ids) && "received" in body) {
    const ids = (body.ids as unknown[]).filter((v): v is string => typeof v === "string");
    if (ids.length === 0) return bad("Aucune réservation sélectionnée.");
    let payoutReceivedAt: Date | null = null;
    if (body.received !== null) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(body.received))) return bad("Date invalide.");
      payoutReceivedAt = new Date(`${body.received}T00:00:00.000Z`);
      const missing = await db.reservation.count({ where: { id: { in: ids }, commission: null } });
      if (missing > 0) return bad(`Renseignez d'abord la commission (${missing} réservation${missing > 1 ? "s" : ""} sans commission).`);
    }
    await db.reservation.updateMany({ where: { id: { in: ids }, channel: BOOKING_CHANNEL }, data: { payoutReceivedAt } });
    return NextResponse.json({ ok: true });
  }

  return bad("Action invalide.");
}
