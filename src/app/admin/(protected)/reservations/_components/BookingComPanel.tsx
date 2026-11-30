"use client";

import { useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { Building2, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MoneyInput } from "@/components/admin/MoneyInput";
import { formatMoney, roundMoney } from "@/lib/money";

/**
 * Shown on a Booking.com reservation: record in one click what the guest paid to Booking
 * (no email is sent), and enter the commission Booking keeps.
 */
export function BookingComPanel({ reservationId, currency, total, balance, commission, rate, receivedAt, onChanged }: {
  reservationId: string;
  currency: string;
  total: number;
  balance: number;
  commission: number | null;
  rate: number | null;
  receivedAt: string | null;
  onChanged: () => void;
}) {
  const [value, setValue] = useState(commission ?? 0);
  const [busy, setBusy] = useState<"payment" | "commission" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function send(kind: "payment" | "commission", request: () => Promise<Response>) {
    setBusy(kind);
    setError(null);
    try {
      const res = await request();
      if (!res.ok) setError((await res.json().catch(() => ({}))).error ?? "L'enregistrement a échoué.");
      else onChanged();
    } catch {
      setError("L'enregistrement a échoué.");
    }
    setBusy(null);
  }

  function recordGuestPayment() {
    const body = new FormData();
    body.set("amount", String(balance));
    body.set("method", "booking_com");
    body.set("paidAt", format(new Date(), "yyyy-MM-dd"));
    body.set("note", "Payé en ligne à Booking.com");
    body.set("sendEmail", "false");
    return send("payment", () => fetch(`/api/admin/reservations/${reservationId}/payments`, { method: "POST", body }));
  }

  const saveCommission = (amount: number) =>
    send("commission", () =>
      fetch("/api/admin/booking-payouts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: reservationId, commission: amount }),
      }),
    );

  const proposal = rate ? roundMoney((total * rate) / 100) : null;

  return (
    <div className="rounded-lg border border-indigo-200 dark:border-indigo-500/20 bg-indigo-50/60 dark:bg-indigo-500/10 p-3 space-y-3">
      <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
        <Building2 className="w-3.5 h-3.5" /> Paiement Booking.com
      </p>

      {balance > 0 ? (
        <div className="space-y-1">
          <Button size="sm" onClick={recordGuestPayment} disabled={busy !== null} className="cursor-pointer text-xs">
            {busy === "payment" && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Le client a payé Booking : {formatMoney(balance)} {currency}
          </Button>
          <p className="text-[11px] text-gray-500 dark:text-white/50">
            Aucun email au client. Sans cet enregistrement, la fiche indique « Paiement sur place ».
          </p>
        </div>
      ) : (
        <p className="text-xs text-green-700 dark:text-green-400 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5" /> Réglé par le client : rien à encaisser sur place.
        </p>
      )}

      <div className="flex flex-wrap items-end gap-2">
        <label className="text-[11px] text-gray-500 dark:text-white/50">
          Commission Booking ({currency})
          <MoneyInput value={value} onChange={setValue} aria-label="Commission Booking" className="mt-1 h-8 w-28 text-sm" />
        </label>
        <Button variant="outline" size="sm" onClick={() => saveCommission(value)} disabled={busy !== null} className="cursor-pointer text-xs">
          {busy === "commission" && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Enregistrer
        </Button>
        {proposal !== null && commission === null && (
          <button type="button" onClick={() => setValue(proposal)} className="text-[11px] underline text-indigo-700 dark:text-indigo-300 cursor-pointer pb-2">
            Calculer à {formatMoney(rate!)} % ({formatMoney(proposal)})
          </button>
        )}
      </div>

      <p className="text-[11px] text-gray-500 dark:text-white/50">
        Montant exact : « Commission estimée » sur la page de la réservation dans l’extranet Booking.
      </p>

      <p className="text-xs text-gray-700 dark:text-white/70">
        {commission === null
          ? "Commission non renseignée : le net attendu est inconnu."
          : <>Net attendu de Booking : <strong>{formatMoney(roundMoney(total - commission))} {currency}</strong>{receivedAt ? ` · reçu le ${receivedAt.split("-").reverse().join("/")}` : " · pas encore reçu"}</>}
        {" "}
        <Link href="/admin/parametres?tab=booking" className="underline">Versements Booking</Link>
      </p>
      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  );
}
