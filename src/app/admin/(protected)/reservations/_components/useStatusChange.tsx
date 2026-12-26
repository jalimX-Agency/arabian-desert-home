"use client";

import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { refreshAdminCounts } from "@/lib/admin-counts";
import { OTA_CHANNELS, channelLabel, groupChannel, statusLabel, type ReservationGroup } from "../_lib/reservation-utils";

/** What the guest receives when a status is applied, or null when no email leaves. */
function guestEmail(group: ReservationGroup, status: string): string | null {
  if (status === "confirmed") return "un email de confirmation avec sa fiche PDF";
  if (status === "awaiting_payment") return "un email demandant l'acompte de 50 %, avec vos coordonnées bancaires";
  if (status === "cancelled" && !OTA_CHANNELS.includes(groupChannel(group))) return "un email d'annulation";
  return null;
}

const TITLE: Record<string, string> = {
  confirmed: "Confirmer cette réservation ?",
  awaiting_payment: "Demander l'acompte ?",
  cancelled: "Annuler cette réservation ?",
};
const ACTION: Record<string, string> = {
  confirmed: "Confirmer et envoyer",
  awaiting_payment: "Demander l'acompte",
  cancelled: "Annuler la réservation",
};

/**
 * Changes a reservation's status, for the list, the detail panel and the calendar. A status that
 * emails the guest or frees the dates is confirmed first: an email cannot be taken back.
 */
export function useStatusChange(onChanged: (group: ReservationGroup, status: string) => void | Promise<void>) {
  const [ask, setAsk] = useState<{ group: ReservationGroup; status: string } | null>(null);
  const [savingIds, setSavingIds] = useState<Set<string>>(new Set());

  async function apply(group: ReservationGroup, status: string) {
    setSavingIds((prev) => new Set(prev).add(group.id));
    try {
      const res = await fetch(`/api/admin/reservations/${group.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        // e.g. asking for an advance that is already paid: the status did not change.
        const data = await res.json().catch(() => ({}));
        toast.error(data.error ?? "Le changement de statut a échoué.");
        return;
      }
      const { firstName, lastName } = group.items[0];
      toast.success(`${firstName} ${lastName} : ${statusLabel[status] ?? status}`, {
        description: guestEmail(group, status) ? "L'email part au client." : undefined,
      });
      refreshAdminCounts();
      await onChanged(group, status);
    } catch {
      toast.error("Erreur réseau : le statut n'a pas changé.");
    } finally {
      setSavingIds((prev) => {
        const next = new Set(prev);
        next.delete(group.id);
        return next;
      });
    }
  }

  function requestStatus(group: ReservationGroup, status: string) {
    if (group.items.every((b) => b.status === status)) return;
    if (TITLE[status]) setAsk({ group, status });
    else void apply(group, status);
  }

  const guest = ask?.group.items[0];
  const email = ask && guestEmail(ask.group, ask.status);
  const channel = ask ? groupChannel(ask.group) : "";
  const dialog = (
    <ConfirmDialog
      open={ask !== null}
      onOpenChange={(open) => !open && setAsk(null)}
      title={ask ? TITLE[ask.status] : ""}
      description={
        ask && guest && (
          <>
            {email
              ? <>{guest.firstName} {guest.lastName} recevra {email} à <strong className="break-all">{guest.email}</strong>.</>
              : <>Aucun email n&apos;est envoyé : {channelLabel[channel] ?? channel} prévient ses clients.</>}
            {ask.status === "cancelled" && " Les dates redeviennent libres à la vente."}
          </>
        )
      }
      confirmLabel={ask ? ACTION[ask.status] : ""}
      cancelLabel="Retour"
      destructive={ask?.status === "cancelled"}
      onConfirm={() => ask && void apply(ask.group, ask.status)}
    />
  );

  return { requestStatus, savingIds, dialog };
}
