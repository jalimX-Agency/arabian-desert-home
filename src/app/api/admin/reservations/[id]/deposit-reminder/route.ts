import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { db } from "@/lib/db";
import { AWAITING_PAYMENT, depositDue, reservationReference } from "@/lib/deposit";
import { reservationManageUrl, sendDepositRequestEmail } from "@/lib/email";
import { checkEmailAddress } from "@/lib/email-check";
import { lastReminders, saveReminder } from "@/lib/late-deposits";
import { depositIsNonRefundable } from "@/lib/payment-policy";
import { reservationPaid } from "@/lib/payments";
import { parseReservationLang } from "@/lib/reservation-lang";

export const maxDuration = 30;

const HOUR = 3_600_000;

/** Emails the guest a reminder of the advance they still owe. The reservation itself does not change. */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const deny = await requireAdmin();
  if (deny) return deny;
  const { id } = await params;
  const refuse = (error: string, status = 400) => NextResponse.json({ error }, { status });

  const reservation = await db.reservation.findUnique({
    where: { id },
    include: { items: { include: { suite: true, activity: true, dayPass: true }, orderBy: { createdAt: "asc" } } },
  });
  if (!reservation) return refuse("Réservation introuvable.", 404);
  const items = reservation.items.filter((i) => i.status !== "cancelled");
  if (!items.some((i) => i.status === AWAITING_PAYMENT)) return refuse("Cette réservation n'attend plus d'acompte. Actualisez la page.", 409);
  const deposit = depositDue(reservation.totalAmount, await reservationPaid(id));
  if (deposit <= 0) return refuse("L'acompte est déjà reçu.", 409);

  // Two tabs or two admins: the guest must not get the same email twice in a row.
  const last = (await lastReminders([id])).get(id);
  if (last && Date.now() - Date.parse(last) < HOUR) return refuse("Un email de relance est déjà parti il y a moins d'une heure.", 409);

  const check = await checkEmailAddress(reservation.email);
  if (!check.ok) return refuse(check.message, 422);

  try {
    await sendDepositRequestEmail({
      to: reservation.email,
      firstName: reservation.firstName,
      lang: parseReservationLang(reservation.lang),
      items,
      currency: reservation.currency,
      reference: reservationReference(id),
      total: reservation.totalAmount,
      deposit,
      manageUrl: reservationManageUrl(reservation.accessToken),
      nonRefundable: depositIsNonRefundable(reservation.createdAt, items),
      reminder: true,
    });
  } catch (err) {
    console.error("[deposit-reminder] send failed", id, err);
    return refuse("L'envoi de l'email a échoué.", 502);
  }

  const sentAt = new Date().toISOString();
  // The email has left: failing to note it must not read as a failed send.
  await saveReminder(id, sentAt).catch((err) => console.error("[deposit-reminder] not noted", id, err));
  return NextResponse.json({ sentAt });
}
