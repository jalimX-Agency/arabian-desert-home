import { cache } from "react";
import { db } from "@/lib/db";
import { calendarDay } from "@/lib/calendar-day";
import { priceForDate } from "@/lib/seasonal-price";
import { suitesAvailability } from "@/lib/availability";
import { getReveillonSettings } from "@/lib/reveillon-settings";
import {
  SOIREE_CHILD_PERCENT, SOIREE_LABEL, isBeforeReveillon, reveillonCheckout, reveillonNight, reveillonYear, type ReveillonOffer,
} from "@/lib/reveillon";

/** Seats already taken for the soirée alone (adults + children of every live soirée line). */
export async function soireeSeatsTaken(year: number): Promise<number> {
  const rows = await db.booking.aggregate({
    where: { label: SOIREE_LABEL, date: calendarDay(reveillonNight(year)), status: { not: "cancelled" } },
    _sum: { guests: true, children: true },
  });
  return (rows._sum.guests ?? 0) + (rows._sum.children ?? 0);
}

/** What can still be booked for the night of 31 Dec of a year (the running one by default): soirée seats, tents left with their price, transport. */
export async function getReveillonOffer(year = reveillonYear()): Promise<ReveillonOffer> {
  const asOf = Date.now();
  const night = calendarDay(reveillonNight(year));
  const [suites, taken, transport, { settings }] = await Promise.all([
    db.suite.findMany({ orderBy: { order: "asc" }, include: { seasonalPrices: true } }),
    soireeSeatsTaken(year),
    db.transportOption.findFirst({ where: { active: true }, orderBy: { order: "asc" } }),
    getReveillonSettings(year),
  ]);
  const avail = await suitesAvailability(db as never, night, calendarDay(reveillonCheckout(year)), { suiteIds: suites.map((s) => s.id) });
  const left = new Map(avail.map((a) => [a.suiteId, a.left]));

  const ahead = year > reveillonYear() || isBeforeReveillon();

  return {
    year,
    asOf,
    soiree: { priceEur: settings.priceEur, childPercent: SOIREE_CHILD_PERCENT, seats: settings.seats, seatsLeft: settings.soireeOpen ? Math.max(0, settings.seats - taken) : 0 },
    tents: suites.map((s) => ({
      suiteId: s.id,
      slug: s.slug,
      name: s.name,
      nameEn: s.nameEn,
      nameEs: s.nameEs,
      nameIt: s.nameIt,
      image: s.image,
      maxGuests: s.maxGuests,
      priceEur: priceForDate(s.price, s.seasonalPrices, night),
      left: Math.max(0, left.get(s.id) ?? 0),
    })),
    transport: transport && transport.currency === "EUR" ? { id: transport.id, name: transport.name, priceEur: transport.price } : null,
    open: settings.onSale && ahead,
    notOnSale: !settings.onSale && ahead,
  };
}

/** Same, read once per render: a page needs it for its metadata and its content. */
export const getPageReveillonOffer = cache(() => getReveillonOffer());
