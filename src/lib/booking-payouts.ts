import { db } from "@/lib/db";
import { roundMoney, sumMoney } from "@/lib/money";
import { dayKey } from "@/lib/calendar-day";

/**
 * Booking.com Payments: the guest pays Booking, which later wires the camp the total less its
 * commission. The reservation keeps the full amount; the commission is stored beside it and
 * `payoutReceivedAt` says the net has reached the camp. Never expose either to the guest.
 */
export const BOOKING_CHANNEL = "booking.com";
const RATE_KEY = "bookingCommissionPercent";

export interface PayoutRow {
  id: string;
  guest: string;
  reference: string;
  arrival: string;
  departure: string;
  currency: string;
  gross: number;
  commission: number | null;
  /** gross − commission, null until the commission is entered. */
  net: number | null;
  /** Whether the guest's payment to Booking is recorded (otherwise the fiche says "pay on site"). */
  guestPaymentRecorded: boolean;
  confirmed: boolean;
  receivedAt: string | null;
}

export async function getCommissionRate(): Promise<number | null> {
  const row = await db.siteSetting.findUnique({ where: { key: RATE_KEY } });
  const rate = row ? Number(row.value) : NaN;
  return Number.isFinite(rate) && rate > 0 && rate < 100 ? rate : null;
}

export async function saveCommissionRate(rate: number): Promise<void> {
  const value = String(rate);
  await db.siteSetting.upsert({ where: { key: RATE_KEY }, create: { key: RATE_KEY, value }, update: { value } });
}

/** Every Booking.com reservation that still has a live line, oldest departure first. */
export async function bookingPayoutRows(): Promise<PayoutRow[]> {
  const reservations = await db.reservation.findMany({
    where: { channel: BOOKING_CHANNEL },
    include: {
      items: { select: { status: true, checkIn: true, checkOut: true, date: true } },
      payments: { select: { amount: true } },
    },
  });

  const rows: PayoutRow[] = [];
  for (const r of reservations) {
    const live = r.items.filter((i) => i.status !== "cancelled");
    const starts = live.map((i) => i.checkIn ?? i.date).filter((d): d is Date => !!d).map(dayKey).sort();
    const ends = live.map((i) => i.checkOut ?? i.date).filter((d): d is Date => !!d).map(dayKey).sort();
    if (starts.length === 0 || ends.length === 0) continue;
    rows.push({
      id: r.id,
      guest: `${r.firstName} ${r.lastName}`.trim(),
      reference: `ADH-${r.id.slice(-8).toUpperCase()}`,
      arrival: starts[0],
      departure: ends[ends.length - 1],
      currency: r.currency,
      gross: roundMoney(r.totalAmount),
      commission: r.commission,
      net: r.commission === null ? null : roundMoney(r.totalAmount - r.commission),
      guestPaymentRecorded: sumMoney(r.payments.map((p) => p.amount)) >= roundMoney(r.totalAmount) - 0.005,
      confirmed: live.every((i) => i.status === "confirmed"),
      receivedAt: r.payoutReceivedAt ? r.payoutReceivedAt.toISOString().slice(0, 10) : null,
    });
  }
  return rows.sort((a, b) => a.departure.localeCompare(b.departure) || a.guest.localeCompare(b.guest));
}
