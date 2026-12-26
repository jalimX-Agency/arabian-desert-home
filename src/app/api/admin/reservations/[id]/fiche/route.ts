import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { db } from "@/lib/db";
import { buildFicheHtml, generateFichePdf, type FicheLang } from "@/lib/fiche-pdf";
import { parseReservationLang } from "@/lib/reservation-lang";
import { reservationPaid } from "@/lib/payments";

export const maxDuration = 60;

const include = { suite: true, activity: true, dayPass: true } as const;
const VALID_LANGS: FicheLang[] = ["fr", "en", "es", "it"];

/** Generates the fiche PDF on demand so the admin can preview or download it
 *  without waiting for a status change / confirmation email to trigger it.
 *  Pass ?lang=en|es|it to export in another language — defaults to the reservation's own. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const deny = await requireAdmin();
  if (deny) return deny;
  const { id } = await params;
  const langParam = req.nextUrl.searchParams.get("lang");
  // No explicit ?lang= → the language the guest booked in (legacy single bookings: French).
  const stored = await db.reservation.findUnique({ where: { id }, select: { lang: true, discount: true, discountNote: true } });
  const lang: FicheLang = VALID_LANGS.includes(langParam as FicheLang) ? (langParam as FicheLang) : parseReservationLang(stored?.lang);

  const byReservation = await db.booking.findMany({
    where: { reservationId: id },
    include,
    orderBy: { createdAt: "asc" },
  });
  const items = byReservation.length > 0
    ? byReservation
    : await db.booking.findMany({ where: { id }, include });

  if (items.length === 0) {
    return NextResponse.json({ error: "Réservation introuvable." }, { status: 404 });
  }

  const discount = stored?.discount ?? 0;
  const totalAmount = Math.max(0, items.reduce((sum, b) => sum + b.totalAmount, 0) - discount);
  const currency = items[0].currency;
  const reservationRef = `ADH-${id.slice(-8).toUpperCase()}`;

  const paidAmount = await reservationPaid(id);
  const html = buildFicheHtml({ reservationRef, items, totalAmount, currency, lang, paidAmount, discount, discountNote: stored?.discountNote });
  const pdf = await generateFichePdf(html);

  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="Fiche-de-reservation-${reservationRef}-${lang}.pdf"`,
    },
  });
}
