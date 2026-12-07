import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { parseISODay } from "@/lib/tent-stay";
import type { CalendarBooking, CalendarCell, CalendarItemType, CalendarRow } from "@/lib/availability-calendar";

export type Cell = CalendarCell;
export type Row = CalendarRow;
export type Bar = CalendarBooking;
export type ItemType = CalendarItemType;
export interface CalendarData {
  days: string[];
  rows: Row[];
  bookings: Bar[];
}

export const GROUPS: { type: ItemType; label: string }[] = [
  { type: "suite", label: "Tentes" },
  { type: "activity", label: "Activités" },
  { type: "dayPass", label: "Day Pass" },
];

export const keyOf = (r: Pick<Row, "type" | "id">) => `${r.type}:${r.id}`;
export const dayLabel = (iso: string, pattern: string) => format(parseISODay(iso)!, pattern, { locale: fr });
export const isWeekend = (iso: string) => [0, 6].includes(parseISODay(iso)!.getDay());

export const STATUS_STYLE: Record<string, { label: string; className: string }> = {
  pending: { label: "En attente", className: "bg-amber-400 text-amber-950" },
  awaiting_payment: { label: "Paiement attendu", className: "bg-orange-500 text-white" },
  payment_review: { label: "Paiement à vérifier", className: "bg-violet-600 text-white" },
  confirmed: { label: "Confirmée", className: "bg-green-600 text-white" },
};
export const barClass = (b: Bar) => (STATUS_STYLE[b.status] ?? STATUS_STYLE.pending).className;

const CHANNEL_MARK: Record<string, { mark: string; label: string }> = {
  website: { mark: "W", label: "Site" },
  email: { mark: "@", label: "E-mail" },
  whatsapp: { mark: "WA", label: "WhatsApp" },
  "booking.com": { mark: "B.", label: "Booking.com" },
  expedia: { mark: "Ex", label: "Expedia" },
  "trip.com": { mark: "Tr", label: "Trip.com" },
};
export const channelOf = (c: string) => CHANNEL_MARK[c] ?? { mark: "?", label: c };

export function barTitle(b: Bar): string {
  return [
    `${b.guest} — ${channelOf(b.channel).label}`,
    STATUS_STYLE[b.status]?.label ?? b.status,
    b.label,
    `${dayLabel(b.start, "d MMM")} → ${dayLabel(b.end, "d MMM")}`,
    `${b.quantity > 1 ? `×${b.quantity} · ` : ""}${b.people} pers. · ${b.amount} ${b.currency}`,
    "Cliquez pour ouvrir",
  ].filter(Boolean).join("\n");
}
