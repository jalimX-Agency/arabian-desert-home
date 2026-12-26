import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-auth";
import { calendarDay } from "@/lib/calendar-day";
import { revalidateLocalized } from "@/lib/revalidate";
import { getReveillonOffer } from "@/lib/reveillon-offer";
import { MAX_SOIREE_SEATS, getReveillonSettings, saveReveillonSettings } from "@/lib/reveillon-settings";
import { REVEILLON_DATE, REVEILLON_PATH, SOIREE_LABEL, stayIncludesReveillonNight } from "@/lib/reveillon";

export const dynamic = "force-dynamic";

/** Everything the New Year's Eve admin page shows: settings, seats, tents and who booked. */
async function overview() {
  const night = calendarDay(REVEILLON_DATE);
  const [settings, offer, lines] = await Promise.all([
    getReveillonSettings(),
    getReveillonOffer(),
    db.booking.findMany({
      where: {
        status: { not: "cancelled" },
        OR: [
          { label: SOIREE_LABEL, date: night },
          { serviceType: "suite", checkIn: { lte: night }, checkOut: { gt: night } },
        ],
      },
      include: { suite: { select: { name: true } }, reservation: { select: { id: true, firstName: true, lastName: true, phone: true } } },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  const rows = lines
    .filter((l) => l.label === SOIREE_LABEL || stayIncludesReveillonNight(l.checkIn, l.checkOut))
    .map((l) => ({
      id: l.id,
      reservationId: l.reservation?.id ?? l.id,
      kind: l.label === SOIREE_LABEL ? ("soiree" as const) : ("tent" as const),
      tent: l.suite?.name ?? null,
      name: `${l.reservation?.firstName ?? l.firstName} ${l.reservation?.lastName ?? l.lastName}`.trim(),
      phone: l.reservation?.phone ?? l.phone ?? "",
      adults: l.guests,
      children: l.children,
      quantity: l.quantity,
      status: l.status,
      amount: l.totalAmount,
      currency: l.currency,
      createdAt: l.createdAt.toISOString(),
    }));

  return {
    settings,
    maxSeats: MAX_SOIREE_SEATS,
    tents: offer.tents.map((t) => ({ suiteId: t.suiteId, name: t.name, left: t.left, priceEur: t.priceEur })),
    rows,
  };
}

export async function GET() {
  const deny = await requireAdmin();
  if (deny) return deny;
  return NextResponse.json(await overview());
}

export async function PUT(req: NextRequest) {
  const deny = await requireAdmin();
  if (deny) return deny;
  const body = await req.json().catch(() => null);
  const seats = Number(body?.seats);
  if (!Number.isInteger(seats) || seats < 0 || seats > MAX_SOIREE_SEATS) {
    return NextResponse.json({ error: `Indiquez un nombre de places entre 0 et ${MAX_SOIREE_SEATS}.` }, { status: 400 });
  }
  await saveReveillonSettings({ seats, soireeOpen: body.soireeOpen });
  revalidateLocalized(REVEILLON_PATH);
  return NextResponse.json(await overview());
}
