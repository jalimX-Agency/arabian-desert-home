"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { Loader2, Mail, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { formatMoney } from "@/lib/money";
import { parseISODay } from "@/lib/tent-stay";
import type { LateDeposit } from "@/lib/late-deposits";
import { useStatusChange } from "@/app/admin/(protected)/reservations/_components/useStatusChange";
import type { Booking } from "@/app/admin/(protected)/reservations/_lib/reservation-utils";

const inDays = (n: number) => (n < 0 ? "séjour déjà commencé" : n === 0 ? "arrive aujourd'hui" : n === 1 ? "arrive demain" : `arrive dans ${n} jours`);
const waiting = (n: number) => `En attente depuis ${n} jour${n > 1 ? "s" : ""}`;

/** Accepted reservations that block places without an advance: remind the guest, or free the places. */
export function LateDepositsCard({ rows, onChanged }: { rows: LateDeposit[]; onChanged: () => void }) {
  const { requestStatus, savingIds, dialog } = useStatusChange(onChanged);
  const [ask, setAsk] = useState<LateDeposit | null>(null);
  const [sendingId, setSendingId] = useState<string | null>(null);

  async function sendEmail(r: LateDeposit) {
    setSendingId(r.id);
    try {
      const res = await fetch(`/api/admin/reservations/${r.id}/deposit-reminder`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return void toast.error(data.error ?? "L'envoi de l'email a échoué.");
      toast.success(`Relance envoyée à ${r.firstName} ${r.lastName}`);
      onChanged();
    } catch {
      toast.error("Erreur réseau : vérifiez la liste avant de renvoyer.");
    } finally {
      setSendingId(null);
    }
  }

  return (
    <>
      {rows.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-amber-300 bg-white dark:border-amber-500/40 dark:bg-white/5">
          <div className="border-b border-gray-100 px-5 py-4 dark:border-white/10">
            <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Acomptes en retard ({rows.length})</h2>
            <p className="mt-0.5 text-sm text-gray-600 dark:text-white/60">Ces réservations gardent des places sans avoir payé. Relancez le client par WhatsApp ou email, ou annulez pour libérer les places.</p>
          </div>
          <ul className="divide-y divide-gray-100 dark:divide-white/5">
            {rows.map((r) => {
              const soon = r.daysToArrival !== null && r.daysToArrival <= 3;
              return (
                <li key={r.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3.5">
                  <div className="min-w-0 flex-1 basis-56">
                    <Link href={`/admin/reservations?id=${r.id}`} className="text-sm font-medium text-gray-900 underline-offset-2 hover:underline dark:text-white">
                      {r.firstName} {r.lastName}
                    </Link>
                    <p className="line-clamp-1 text-xs text-gray-600 dark:text-white/60">
                      {r.day && `${format(parseISODay(r.day)!, "d MMM yyyy", { locale: fr })} · `}{r.service}{r.otherLines > 0 && ` + ${r.otherLines}`}
                    </p>
                    <p className="text-xs text-gray-600 dark:text-white/60">
                      {waiting(r.waitingDays)}
                      {r.daysToArrival !== null && <span className={soon ? "font-medium text-red-600 dark:text-red-400" : ""}>, {inDays(r.daysToArrival)}</span>}
                    </p>
                    {r.emailedAt && (
                      <p className="text-xs text-gray-600 dark:text-white/60">Relancé par email le {format(new Date(r.emailedAt), "d MMM 'à' HH:mm", { locale: fr })}</p>
                    )}
                  </div>
                  <p className="text-sm font-medium tabular-nums text-gray-900 dark:text-white">
                    {formatMoney(r.due)} {r.currency}
                    <span className="block text-xs font-normal text-gray-600 dark:text-white/60">acompte à recevoir</span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {r.whatsapp && (
                      <Button asChild variant="outline" size="sm" className="min-h-9">
                        <a href={r.whatsapp} target="_blank" rel="noopener noreferrer" aria-label={`Relancer ${r.firstName} ${r.lastName} sur WhatsApp`}>
                          <MessageCircle className="h-4 w-4" /> WhatsApp
                        </a>
                      </Button>
                    )}
                    <Button
                      variant="outline" size="sm" disabled={sendingId !== null} onClick={() => setAsk(r)}
                      aria-label={`Relancer ${r.firstName} ${r.lastName} par email`} className="min-h-9 cursor-pointer"
                    >
                      {sendingId === r.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />} Email
                    </Button>
                    <Button
                      variant="ghost" size="sm" disabled={savingIds.has(r.id)}
                      aria-label={`Annuler la réservation de ${r.firstName} ${r.lastName}`}
                      onClick={() => requestStatus({ id: r.id, items: [{ firstName: r.firstName, lastName: r.lastName, email: r.email, status: "awaiting_payment", reservation: { channel: r.channel } } as Booking] }, "cancelled")}
                      className="min-h-9 cursor-pointer text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-500/10"
                    >
                      Annuler
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {dialog}
      <ConfirmDialog
        open={ask !== null}
        onOpenChange={(open) => !open && setAsk(null)}
        title="Relancer par email ?"
        description={ask && (
          <>
            {ask.firstName} {ask.lastName} recevra un rappel de l&apos;acompte de {formatMoney(ask.due)} {ask.currency} à <strong className="break-all">{ask.email}</strong>.
            {ask.emailedAt && ` Dernière relance : ${format(new Date(ask.emailedAt), "d MMM 'à' HH:mm", { locale: fr })}.`}
          </>
        )}
        confirmLabel="Envoyer la relance"
        cancelLabel="Retour"
        onConfirm={() => ask && void sendEmail(ask)}
      />
    </>
  );
}
