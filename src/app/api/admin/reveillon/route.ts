import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-auth";
import { paintRange } from "@/lib/availability-calendar";
import { calendarDay } from "@/lib/calendar-day";
import { revalidateLocalized } from "@/lib/revalidate";
import { getReveillonOffer } from "@/lib/reveillon-offer";
import { MAX_SOIREE_SEATS, REVEILLON_SALE_TAG, getReveillonSettings, saveReveillonSettings } from "@/lib/reveillon-settings";
import {
  FIRST_REVEILLON_YEAR, REVEILLON_PATH, REVEILLON_SEASON_LABEL, SOIREE_LABEL, looksLikeSoiree, reveillonNight, reveillonYear, stayIncludesReveillonNight,
} from "@/lib/reveillon";

export const dynamic = "force-dynamic";

const MAX_PRICE = 10_000;
/** Every edition up to next year's, so it can be prepared in advance. */
const editions = () => Array.from({ length: reveillonYear() + 2 - FIRST_REVEILLON_YEAR }, (_, i) => FIRST_REVEILLON_YEAR + i);

/** The price each tent has for that single night, set on purpose (a season that merely covers it does not count). */
async function nightPrices(year: number): Promise<Map<string, number>> {
  const night = calendarDay(reveillonNight(year));
  const rows = await db.seasonalPrice.findMany({ where: { startDate: night, endDate: night, suiteId: { not: null } } });
  return new Map(rows.map((r) => [r.suiteId!, r.price]));
}

/** Everything the New Year's Eve admin page shows for one year: settings, seats, tents and who booked. */
async function overview(year: number) {
  const night = calendarDay(reveillonNight(year));
  const [{ settings, saved }, offer, own, previous, lines, typed] = await Promise.all([
    getReveillonSettings(year),
    getReveillonOffer(year),
    nightPrices(year),
    nightPrices(year - 1),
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
    // Free lines typed by hand for that night (or with no date, that year): narrowed below.
    db.booking.findMany({
      where: {
        status: { not: "cancelled" }, serviceType: "custom", transportId: null, NOT: { label: SOIREE_LABEL },
        OR: [{ date: night }, { date: null, createdAt: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) } }],
      },
      include: { reservation: { select: { id: true, firstName: true, lastName: true } } },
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
    year,
    years: editions(),
    currentYear: reveillonYear(),
    settings,
    saved,
    maxSeats: MAX_SOIREE_SEATS,
    tents: offer.tents.map((t) => ({
      suiteId: t.suiteId,
      name: t.name,
      left: t.left,
      // Not set yet: propose last year's price rather than an ordinary night's.
      priceEur: own.get(t.suiteId) ?? previous.get(t.suiteId) ?? t.priceEur,
    })),
    rows,
    /** Seem to be the soirée but take no seat: the admin converts them, or leaves them. */
    uncounted: typed.filter((l) => looksLikeSoiree(l.label)).map((l) => ({
      id: l.id,
      reservationId: l.reservation?.id ?? l.id,
      name: `${l.reservation?.firstName ?? l.firstName} ${l.reservation?.lastName ?? l.lastName}`.trim(),
      label: l.label ?? "",
      quantity: l.quantity,
      people: l.guests + l.children,
    })),
  };
}

export async function GET(req: NextRequest) {
  const deny = await requireAdmin();
  if (deny) return deny;
  const year = Number(req.nextUrl.searchParams.get("year")) || reveillonYear();
  if (!editions().includes(year)) return NextResponse.json({ error: "Année inconnue." }, { status: 400 });
  return NextResponse.json(await overview(year));
}

export async function PUT(req: NextRequest) {
  const deny = await requireAdmin();
  if (deny) return deny;
  const body = await req.json().catch(() => null);
  const refuse = (error: string) => NextResponse.json({ error }, { status: 400 });

  const year = Number(body?.year);
  if (!editions().includes(year)) return refuse("Année inconnue.");
  if (year < reveillonYear()) return refuse("Ce réveillon est passé : ses réglages ne changent plus.");
  const seats = Number(body.seats);
  if (!Number.isInteger(seats) || seats < 0 || seats > MAX_SOIREE_SEATS) return refuse(`Indiquez un nombre de places entre 0 et ${MAX_SOIREE_SEATS}.`);
  const validPrice = (p: number) => Number.isInteger(p) && p > 0 && p <= MAX_PRICE;
  const priceEur = Number(body.priceEur);
  if (!validPrice(priceEur)) return refuse("Indiquez le prix de la soirée en euros, sans centimes.");

  const suites = await db.suite.findMany({ select: { id: true, name: true } });
  const wanted = new Map<string, number>((Array.isArray(body.tents) ? body.tents : []).map((t: { suiteId?: string; priceEur?: number }) => [String(t.suiteId), Number(t.priceEur)]));
  const unpriced = suites.find((s) => !validPrice(wanted.get(s.id) ?? NaN));
  if (unpriced) return refuse(`Indiquez le prix de la nuit pour ${unpriced.name}, en euros, sans centimes.`);

  const [own, before] = await Promise.all([nightPrices(year), getReveillonSettings(year)]);
  const onSale = body.onSale === true;
  const night = calendarDay(reveillonNight(year));
  await db.$transaction(async (tx) => {
    for (const s of suites) {
      const price = wanted.get(s.id)!;
      if (own.get(s.id) === price) continue;
      await paintRange(tx, { type: "suite", id: s.id }, night, night, { action: "price", price, label: REVEILLON_SEASON_LABEL });
    }
    await saveReveillonSettings(year, { onSale, seats, soireeOpen: body.soireeOpen === true, priceEur }, tx);
  }, { timeout: 30_000 });

  // Every public page carries the promotion: refresh them all only when the sale opens or closes.
  if (onSale !== before.settings.onSale) revalidateTag(REVEILLON_SALE_TAG, { expire: 0 });
  revalidateLocalized(REVEILLON_PATH);
  return NextResponse.json(await overview(year));
}
