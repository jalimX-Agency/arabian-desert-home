/**
 * Payment policy since 30 November 2026: a request is confirmed by a 50 % advance (see
 * DEPOSIT_RATE), which is never refunded if the guest cancels. Safe for the browser.
 */
import { isReveillonPackage } from "@/lib/reveillon";

/** Requests made before this keep the terms they were made under (free cancellation of tents). */
const SINCE = Date.UTC(2026, 10, 30);

/** Whether the advance of this reservation is non-refundable. New Year's Eve always was. */
export function depositIsNonRefundable(
  createdAt: string | Date,
  items: { serviceType?: string; experiences?: string | null; checkIn?: string | Date | null; checkOut?: string | Date | null }[] = [],
): boolean {
  return new Date(createdAt).getTime() >= SINCE || items.some((i) => isReveillonPackage(i));
}

type Lang = "fr" | "en" | "es" | "it";
const pick = <T,>(copy: Record<Lang, T>, lang: string): T => copy[(lang in copy ? lang : "fr") as Lang];

/** One short line, next to a price. */
const SHORT: Record<Lang, string> = {
  fr: "Acompte de 50 % non remboursable pour confirmer",
  en: "50% non-refundable advance to confirm",
  es: "Anticipo del 50 % no reembolsable para confirmar",
  it: "Acconto del 50% non rimborsabile per confermare",
};

/** What happens to a new request, before it is sent. */
const REQUEST: Record<Lang, string> = {
  fr: "Une fois votre demande acceptée, un acompte de 50 % par virement bancaire confirme la réservation. Il n'est pas remboursable en cas d'annulation ; le solde se règle sur place.",
  en: "Once your request is accepted, a 50% advance by bank transfer confirms the booking. It is not refundable if you cancel; the balance is paid on site.",
  es: "Una vez aceptada su solicitud, un anticipo del 50 % por transferencia bancaria confirma la reserva. No es reembolsable en caso de cancelación; el resto se paga en el lugar.",
  it: "Una volta accettata la richiesta, un acconto del 50% tramite bonifico bancario conferma la prenotazione. Non è rimborsabile in caso di cancellazione; il saldo si paga in loco.",
};

/** Reminder shown where the guest is about to pay or cancel. */
const NON_REFUNDABLE: Record<Lang, string> = {
  fr: "L'acompte de 50 % n'est pas remboursable en cas d'annulation.",
  en: "The 50% advance is not refundable if you cancel.",
  es: "El anticipo del 50 % no es reembolsable en caso de cancelación.",
  it: "L'acconto del 50% non è rimborsabile in caso di cancellazione.",
};

export const depositShortLabel = (lang: string) => pick(SHORT, lang);
export const depositRequestNote = (lang: string) => pick(REQUEST, lang);
export const depositNonRefundableNote = (lang: string) => pick(NON_REFUNDABLE, lang);
