"use client";

import { useState } from "react";
import { format } from "date-fns";
import { Building2, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MoneyInput } from "@/components/admin/MoneyInput";
import { formatMoney, roundMoney } from "@/lib/money";
import { BOOKING_COMMISSION_PERCENT, BOOKING_PAYMENT_FEE_PERCENT, bookingCommission } from "@/lib/booking-commission";

/**
 * Shown on a Booking.com reservation: record in one click what the guest paid to Booking (no
 * email is sent), and see what Booking keeps, calculated unless typed by hand.
 */
export function BookingComPanel({ reservationId, currency, total, balance, commission, paidViaBooking, onChanged }: {
  reservationId: string;
  currency: string;
  total: number;
  balance: number;
  /** Typed by hand; null means calculated. */
  commission: number | null;
  paidViaBooking: boolean;
  onChanged: () => void;
}) {
  const calculated = bookingCommission(total, paidViaBooking);
  const amount = commission ?? calculated;
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(amount);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(request: () => Promise<Response>) {
    setBusy(true);
    setError(null);
    try {
      const res = await request();
      if (!res.ok) setError((await res.json().catch(() => ({}))).error ?? "L'enregistrement a échoué.");
      else {
        setEditing(false);
        onChanged();
      }
    } catch {
      setError("L'enregistrement a échoué.");
    }
    setBusy(false);
  }

  function recordGuestPayment() {
    const body = new FormData();
    body.set("amount", String(balance));
    body.set("method", "booking_com");
    body.set("paidAt", format(new Date(), "yyyy-MM-dd"));
    body.set("note", "Payé en ligne à Booking.com");
    body.set("sendEmail", "false");
    return send(() => fetch(`/api/admin/reservations/${reservationId}/payments`, { method: "POST", body }));
  }

  const saveCommission = (next: number | null) =>
    send(() =>
      fetch(`/api/admin/reservations/${reservationId}/commission`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ commission: next }),
      }),
    );

  const link = "underline cursor-pointer text-indigo-700 dark:text-indigo-300";

  return (
    <div className="rounded-lg border border-indigo-200 dark:border-indigo-500/20 bg-indigo-50/60 dark:bg-indigo-500/10 p-3 space-y-3">
      <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
        <Building2 className="w-3.5 h-3.5" /> Booking.com
      </p>

      {balance > 0 ? (
        <div className="space-y-1">
          <Button size="sm" onClick={recordGuestPayment} disabled={busy} className="cursor-pointer text-xs">
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Le client a payé Booking : {formatMoney(balance)} {currency}
          </Button>
          <p className="text-[11px] text-gray-500 dark:text-white/50">
            Seulement si la page Booking indique « Paiements par Booking.com ». Sinon le client paie sur place.
          </p>
        </div>
      ) : (
        <p className="text-xs text-green-700 dark:text-green-400 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5" /> Réglé par le client : rien à encaisser sur place.
        </p>
      )}

      <div className="text-xs text-gray-700 dark:text-white/70 space-y-1">
        <p>
          {paidViaBooking ? "Commission et frais" : "Commission"} : <strong>{formatMoney(amount)} {currency}</strong>
          {" · "}
          {paidViaBooking ? "net à recevoir" : "net après commission"} : <strong>{formatMoney(roundMoney(total - amount))} {currency}</strong>
        </p>
        <p className="text-[11px] text-gray-500 dark:text-white/50">
          {commission === null
            ? `Calcul automatique : ${BOOKING_COMMISSION_PERCENT} % hors taxe de séjour${paidViaBooking ? ` + ${BOOKING_PAYMENT_FEE_PERCENT} % de frais de paiement` : ""}.`
            : `Saisie à la main (calcul automatique : ${formatMoney(calculated)} ${currency}).`}
          {" "}
          {commission !== null && (
            <button type="button" className={link} disabled={busy} onClick={() => saveCommission(null)}>Revenir au calcul</button>
          )}
          {commission === null && !editing && (
            <button type="button" className={link} onClick={() => { setValue(amount); setEditing(true); }}>Corriger</button>
          )}
        </p>
        {editing && (
          <div className="flex items-center gap-2">
            <MoneyInput value={value} onChange={setValue} aria-label="Commission Booking" className="h-8 w-28 text-sm" />
            <Button variant="outline" size="sm" disabled={busy} onClick={() => saveCommission(value)} className="cursor-pointer text-xs">Enregistrer</Button>
          </div>
        )}
      </div>

      <p className="text-[11px] text-gray-500 dark:text-white/50">
        Annulation sur Booking : le site n&apos;est pas prévenu. Passez la réservation en « Annulée » ici pour libérer la tente
        (aucun email n&apos;est envoyé au client).
      </p>
      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  );
}
