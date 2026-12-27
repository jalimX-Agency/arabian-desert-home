import { NextRequest, NextResponse, after } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { db } from "@/lib/db";
import { priceCartItem, type CartItemInput, type PricedItem } from "@/lib/reservation-item";
import { calendarDay } from "@/lib/calendar-day";
import { sendReservationConfirmation, sendReservationConfirmedEmail, reservationManageUrl } from "@/lib/email";
import { buildFicheHtml, generateFichePdf } from "@/lib/fiche-pdf";
import { parseReservationLang } from "@/lib/reservation-lang";
import { roundMoney, sumMoney } from "@/lib/money";

export const maxDuration = 60;

type AdminItem = Omit<CartItemInput, "serviceType"> & {
  serviceType: CartItemInput["serviceType"] | "custom";
  customPrice?: boolean; totalAmount?: number; label?: string;
};

/** A free line (transfer, decoration…): typed by the admin, with no catalogue price. Kept out of
 *  priceCartItem, which the public site also uses. */
function freeLine(item: AdminItem, currency: string): PricedItem {
  const label = item.label?.trim().slice(0, 200);
  if (!label) throw new Error("Donnez un nom à chaque prestation.");
  return {
    serviceType: "custom", suiteId: null, activityId: null, dayPassId: null,
    checkIn: null, checkOut: null, date: item.date ? calendarDay(item.date) : null,
    quantity: Math.max(1, item.quantity ?? 1), guests: item.guests ?? 0, children: item.children ?? 0,
    experiences: null, totalAmount: roundMoney(Math.max(0, Number(item.totalAmount) || 0)), currency, label,
  };
}

/** Manual reservation creation for the admin panel — phone/WhatsApp/OTA bookings that
 *  didn't come through the public site's wizard. Reuses the same seasonal-aware
 *  pricing as the public /api/bookings route. */
export async function POST(req: NextRequest) {
  const deny = await requireAdmin();
  if (deny) return deny;

  const body = await req.json();
  const {
    firstName, lastName, email, phone, specialReqs, channel, status, notifyClient,
    currency: requestedCurrency, items, lang: rawLang,
  } = body as {
    firstName?: string; lastName?: string; email?: string; phone?: string;
    specialReqs?: string; channel?: string; status?: string; notifyClient?: boolean;
    currency?: string;
    items?: AdminItem[];
    /** Language of the guest's emails and fiche (fr | en | es | it). */
    lang?: string;
  };
  const lang = parseReservationLang(rawLang);

  if (!firstName || !lastName || !email || !phone) {
    return NextResponse.json({ error: "Des champs obligatoires sont vides." }, { status: 400 });
  }
  if (!Array.isArray(items) || items.length === 0) {
    return NextResponse.json({ error: "Ajoutez au moins une prestation." }, { status: 400 });
  }
  if (!channel) {
    return NextResponse.json({ error: "Choisissez le canal de la réservation." }, { status: 400 });
  }

  let priced;
  try {
    // Admin-recorded bookings (phone/WhatsApp/OTA) are allowed through a closed
    // period — the admin already knows what they're doing when entering one manually —
    // and can be recorded in a currency other than the catalog item's own.
    priced = await Promise.all(
      items.map((item) => item.serviceType === "custom"
        ? freeLine(item, requestedCurrency ?? "EUR")
        : priceCartItem({ ...item, serviceType: item.serviceType, allowClosedPeriod: true }))
    );
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Une prestation est incomplète." }, { status: 400 });
  }

  // Another currency than the catalogue's: 170 EUR must never be saved as 170 MAD.
  const typed = (i: number) => items[i].customPrice && Number.isFinite(items[i].totalAmount);
  if (requestedCurrency) {
    if (priced.some((p, i) => p.currency !== requestedCurrency && !typed(i))) {
      return NextResponse.json({ error: `Indiquez le prix de chaque prestation en ${requestedCurrency}.` }, { status: 400 });
    }
    priced.forEach((p) => { p.currency = requestedCurrency; });
  }

  // A price typed by the admin wins over the catalogue price: this route is admin-only,
  // and a negotiated or phone-quoted amount (often with cents, "1250,50") is the whole
  // point of recording a booking by hand. It used to be ignored and silently recomputed.
  priced.forEach((p, i) => {
    const manual = items[i];
    if (manual.customPrice && Number.isFinite(manual.totalAmount) && (manual.totalAmount as number) >= 0) {
      p.totalAmount = roundMoney(manual.totalAmount as number);
    }
  });

  const totalAmount = sumMoney(priced.map((p) => p.totalAmount));
  const currency = priced[0].currency;
  const bookingStatus = status === "confirmed" ? "confirmed" : "pending";

  const reservation = await db.reservation.create({
    data: {
      firstName, lastName, email, phone,
      specialReqs: specialReqs || null,
      channel,
      totalAmount,
      currency,
      lang,
      items: {
        create: priced.map((p) => ({
          firstName, lastName, email, phone,
          serviceType: p.serviceType,
          suiteId: p.suiteId,
          activityId: p.activityId,
          dayPassId: p.dayPassId,
          checkIn: p.checkIn,
          checkOut: p.checkOut,
          date: p.date,
          quantity: p.quantity,
          guests: p.guests,
          children: p.children,
          experiences: p.experiences,
          label: p.label ?? null,
          specialReqs: specialReqs || null,
          totalAmount: p.totalAmount,
          currency: p.currency,
          status: bookingStatus,
        })),
      },
    },
    include: {
      items: { include: { suite: true, activity: true, dayPass: true } },
    },
  });

  // PDF generation (cold Chromium boot) can take longer than the edge/proxy holds a
  // request open, so it runs after the response is sent — same fix as the confirm-status route.
  if (notifyClient) {
    after(async () => {
      try {
        if (bookingStatus === "confirmed") {
          const reservationRef = `ADH-${reservation.id.slice(-8).toUpperCase()}`;
          const html = buildFicheHtml({ reservationRef, items: reservation.items, totalAmount, currency, lang });
          const pdf = await generateFichePdf(html);
          await sendReservationConfirmedEmail(email, firstName, reservation.items, totalAmount, currency, pdf, reservationManageUrl(reservation.accessToken), lang);
        } else {
          await sendReservationConfirmation(email, firstName, reservation.items, totalAmount, currency, reservationManageUrl(reservation.accessToken), lang);
        }
      } catch (err) {
        console.error("Failed to notify client for manual reservation:", err);
      }
    });
  }

  return NextResponse.json({ success: true, reservation }, { status: 201 });
}
