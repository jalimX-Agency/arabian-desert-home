import { calendarDay } from "@/lib/calendar-day";
import { NextRequest, NextResponse, after } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { db } from "@/lib/db";
import { sendReservationConfirmedEmail, reservationManageUrl } from "@/lib/email";
import { buildFicheHtml, generateFichePdf } from "@/lib/fiche-pdf";
import { parseReservationLang } from "@/lib/reservation-lang";
import { roundMoney, sumMoney } from "@/lib/money";
import { reservationPaid } from "@/lib/payments";

export const maxDuration = 60;

const include = { suite: true, activity: true, dayPass: true } as const;

interface EditItem {
  id?: string;
  _delete?: boolean;
  serviceType: "suite" | "activity" | "daypass" | "custom";
  label?: string | null;
  suiteId?: string | null;
  activityId?: string | null;
  dayPassId?: string | null;
  checkIn?: string | null;
  checkOut?: string | null;
  date?: string | null;
  quantity?: number;
  guests: number;
  children: number;
  totalAmount: number;
  currency?: string;
  /** Tents only: the guest's wishes and the New Year's Eve package note. */
  experiences?: string | null;
}

interface EditBody {
  contact: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    specialReqs?: string | null;
    channel: string;
    /** Language of the guest's emails and fiche (fr | en | es | it). */
    lang?: string;
  };
  items: EditItem[];
  /** false: save quietly, no email to the guest. Defaults to sending (older clients). */
  notifyClient?: boolean;
}

/** Full-detail edit of a reservation — contact info, per-item dates/guests/price, add/remove items.
 *  Distinct from the status-only PATCH on the parent route, which stays untouched for the quick
 *  inline status change. Saving keeps the reservation's status; the updated fiche is emailed only
 *  when the reservation is confirmed, because that email says so. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const deny = await requireAdmin();
  if (deny) return deny;
  const { id } = await params;
  const body = (await req.json()) as EditBody;
  const { contact, items } = body;

  if (!contact.firstName || !contact.lastName || !contact.email || !contact.phone) {
    return NextResponse.json({ error: "Indiquez le prénom, le nom, l'email et le téléphone du client." }, { status: 400 });
  }
  if (!Array.isArray(items) || items.filter((i) => !i._delete).length === 0) {
    return NextResponse.json({ error: "Ajoutez au moins une prestation." }, { status: 400 });
  }

  if (items.some((i) => !i._delete && i.serviceType === "suite" && (!i.checkIn || !i.checkOut || calendarDay(i.checkOut) <= calendarDay(i.checkIn)))) {
    return NextResponse.json({ error: "Le départ doit être après l'arrivée." }, { status: 400 });
  }

  const lang = parseReservationLang(contact.lang);
  const currency = items.find((i) => !i._delete)?.currency ?? "MAD";
  const subtotal = sumMoney(items.filter((i) => !i._delete).map((i) => i.totalAmount));
  // The discount survives an edit of the lines, capped at the new subtotal if lines were removed.
  const existing = await db.reservation.findUnique({ where: { id }, select: { discount: true, discountNote: true } });
  const lines = await db.booking.findMany({ where: { reservationId: id }, select: { status: true }, orderBy: { createdAt: "asc" } });
  // Added lines join the reservation in the status it already has.
  const status = lines.find((l) => l.status !== "cancelled")?.status ?? lines[0]?.status ?? "pending";
  const discount = Math.min(existing?.discount ?? 0, subtotal);
  const totalAmount = roundMoney(subtotal - discount);

  await db.$transaction(async (tx) => {
    await tx.reservation.update({
      where: { id },
      data: {
        firstName: contact.firstName,
        lastName: contact.lastName,
        email: contact.email,
        phone: contact.phone,
        specialReqs: contact.specialReqs || null,
        channel: contact.channel,
        lang,
        totalAmount,
        discount,
        currency,
      },
    });

    for (const item of items) {
      if (item.id && item._delete) {
        await tx.booking.delete({ where: { id: item.id } });
        continue;
      }

      const data = {
        firstName: contact.firstName,
        lastName: contact.lastName,
        email: contact.email,
        phone: contact.phone,
        specialReqs: contact.specialReqs || null,
        serviceType: item.serviceType,
        suiteId: item.serviceType === "suite" ? item.suiteId ?? null : null,
        activityId: item.serviceType === "activity" ? item.activityId ?? null : null,
        dayPassId: item.serviceType === "daypass" ? item.dayPassId ?? null : null,
        label: item.serviceType === "custom" ? (item.label?.trim() || "Prestation") : null,
        checkIn: item.checkIn ? calendarDay(item.checkIn) : null,
        checkOut: item.checkOut ? calendarDay(item.checkOut) : null,
        date: item.date ? calendarDay(item.date) : null,
        quantity: Math.max(1, item.quantity ?? 1),
        guests: item.guests,
        children: item.children,
        totalAmount: roundMoney(item.totalAmount),
        currency: item.currency ?? "MAD",
        ...(item.serviceType === "suite" && item.experiences !== undefined ? { experiences: item.experiences?.slice(0, 500) || null } : {}),
      };

      if (item.id) {
        await tx.booking.update({ where: { id: item.id }, data });
      } else {
        await tx.booking.create({ data: { ...data, status, reservationId: id } });
      }
    }
  });

  const freshItems = await db.booking.findMany({
    where: { reservationId: id },
    include,
    orderBy: { createdAt: "asc" },
  });

  // PDF generation (cold Chromium boot) can take longer than the edge/proxy holds a
  // request open, so it runs after the response is sent — same fix as the confirm-status route.
  if (body.notifyClient !== false && freshItems.every((b) => b.status === "confirmed")) after(async () => {
    try {
      const reservationRef = `ADH-${id.slice(-8).toUpperCase()}`;
      const paidAmount = await reservationPaid(id);
      const html = buildFicheHtml({ reservationRef, items: freshItems, totalAmount, currency, lang, paidAmount, discount, discountNote: existing?.discountNote });
      const pdf = await generateFichePdf(html);
      const reservation = await db.reservation.findUnique({ where: { id }, select: { accessToken: true } });
      const manageUrl = reservation ? reservationManageUrl(reservation.accessToken) : null;
      await sendReservationConfirmedEmail(contact.email, contact.firstName, freshItems, totalAmount, currency, pdf, manageUrl, lang, discount);
    } catch (err) {
      console.error("Failed to send reservation-updated confirmation email:", err);
    }
  });

  return NextResponse.json({ items: freshItems });
}
