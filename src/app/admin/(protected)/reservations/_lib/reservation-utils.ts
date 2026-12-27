import { localDay } from "@/lib/calendar-day";
import { format } from "date-fns";
import { sumMoney } from "@/lib/money";
import { fr } from "date-fns/locale";
import { addDaysISO, toISODay } from "@/lib/tent-stay";
import { reservationReference } from "@/lib/deposit";

export interface Booking {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string | null;
  serviceType: string;
  suiteId?: string | null;
  activityId?: string | null;
  dayPassId?: string | null;
  suite?: { name: string } | null;
  activity?: { name: string } | null;
  dayPass?: { name: string } | null;
  checkIn?: string | null;
  checkOut?: string | null;
  date?: string | null;
  quantity: number;
  guests: number;
  children: number;
  experiences?: string | null;
  specialReqs?: string | null;
  /** Free line (serviceType "custom"): its own label, no catalogue link. */
  label?: string | null;
  status: string;
  totalAmount: number;
  currency: string;
  createdAt: string;
  reservation?: {
    id: string;
    accessToken: string;
    totalAmount: number;
    currency: string;
    channel: string;
    lang?: string;
    reviewRequestSentAt?: string | null;
    /** Total received so far (advance payments), in the reservation's currency. */
    paid?: number;
    _count: { items: number };
  } | null;
}

export interface ReservationGroup {
  id: string;
  items: Booking[];
}

/** Life of a request: pending → awaiting_payment (advance asked) → payment_review (guest sent the proof) → confirmed. */
export const statusOptions = ["pending", "awaiting_payment", "payment_review", "confirmed", "cancelled"];
export const statusLabel: Record<string, string> = {
  pending: "En attente",
  awaiting_payment: "Acompte attendu",
  payment_review: "Paiement à vérifier",
  confirmed: "Confirmée",
  cancelled: "Annulée",
};
export const statusColors: Record<string, string> = {
  pending: "bg-yellow-50 dark:bg-yellow-500/10 text-yellow-700 dark:text-yellow-400 border-yellow-200 dark:border-yellow-500/20",
  awaiting_payment: "bg-orange-50 dark:bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-200 dark:border-orange-500/20",
  payment_review: "bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-500/20",
  confirmed: "bg-green-50 dark:bg-green-500/10 text-green-700 dark:text-green-400 border-green-200 dark:border-green-500/20",
  cancelled: "bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-400 border-red-200 dark:border-red-500/20",
};

/** A confirmed reservation reads differently once money was received for it. */
export const CONFIRMED_PAID = "confirmed_paid";
export const CONFIRMED_UNPAID = "confirmed_unpaid";
/** Everything still waiting for something: an answer, an advance or a check. */
export const TODO = "todo";
export const confirmedFilterLabel: Record<string, string> = {
  [CONFIRMED_PAID]: "Confirmée, acompte reçu",
  [CONFIRMED_UNPAID]: "Confirmée, sans acompte",
};

const hasPayment = (b: Booking) => (b.reservation?.paid ?? 0) > 0;

/** Whether a line passes the status filter, the two kinds of confirmed included. */
export function matchesStatus(b: Booking, filter: string): boolean {
  if (filter === "all") return true;
  if (filter === CONFIRMED_PAID) return b.status === "confirmed" && hasPayment(b);
  if (filter === CONFIRMED_UNPAID) return b.status === "confirmed" && !hasPayment(b);
  if (filter === TODO) return ["pending", "awaiting_payment", "payment_review"].includes(b.status);
  return b.status === filter;
}

/** Status colours: solid green once an advance was received, dashed outline while nothing was. */
export function statusTone(b: Booking): string {
  if (b.status !== "confirmed") return statusColors[b.status] ?? "";
  return hasPayment(b)
    ? "bg-green-700 dark:bg-green-700 text-white border-green-700 [&_svg]:!text-white"
    : "bg-white dark:bg-transparent text-green-800 dark:text-green-400 border-dashed border-green-600 dark:border-green-500";
}

export const serviceTypeOptions = ["suite", "activity", "daypass", "custom"];
export const serviceTypeLabel: Record<string, string> = {
  suite: "Tente",
  activity: "Activité",
  daypass: "Day Pass",
  custom: "Prestation",
};
export const serviceTypeBadge: Record<string, string> = {
  custom: "bg-gray-50 dark:bg-white/5 text-gray-600 dark:text-white/60",
  suite: "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400",
  activity: "bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400",
  daypass: "bg-green-50 dark:bg-green-500/10 text-green-700 dark:text-green-400",
};

export const CHANNELS = ["website", "email", "whatsapp", "booking.com", "expedia", "trip.com"] as const;
export type Channel = (typeof CHANNELS)[number];

export const channelLabel: Record<string, string> = {
  website: "Site web",
  email: "Email",
  whatsapp: "WhatsApp",
  "booking.com": "Booking.com",
  expedia: "Expedia",
  "trip.com": "Trip.com",
};
export const channelBadgeColor: Record<string, string> = {
  website: "bg-gray-100 dark:bg-white/10 text-gray-600 dark:text-white/60",
  email: "bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400",
  whatsapp: "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  "booking.com": "bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
  expedia: "bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
  "trip.com": "bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
};

export function getServiceName(b: Booking): string {
  const base =
    b.serviceType === "suite" ? b.suite?.name ?? "—" :
    b.serviceType === "activity" ? b.activity?.name ?? "—" :
    b.serviceType === "daypass" ? b.dayPass?.name ?? "—" :
    b.serviceType === "custom" ? b.label || "Prestation" : "—";
  return b.quantity > 1 ? `${base} × ${b.quantity}` : base;
}

export function formatDateCellText(b: Booking): string {
  if (b.serviceType === "suite" && b.checkIn && b.checkOut) {
    return `${format(localDay(b.checkIn), "d MMM", { locale: fr })} → ${format(localDay(b.checkOut), "d MMM yyyy", { locale: fr })}`;
  }
  if (b.date) return format(localDay(b.date), "d MMM yyyy", { locale: fr });
  return "—";
}

/** The earliest relevant date for a booking item — used to sort/display the reservation's nearest date. */
export function earliestDate(b: Booking): Date | null {
  if (b.checkIn) return localDay(b.checkIn);
  if (b.date) return localDay(b.date);
  return null;
}

/** Groups line-item bookings back into one reservation per customer submission. */
export function groupBookings(bookings: Booking[]): ReservationGroup[] {
  const map = new Map<string, Booking[]>();
  for (const b of bookings) {
    const key = b.reservation?.id ?? b.id;
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(b);
  }
  // Oldest line first: a line added later must not make the reservation look newly received.
  return Array.from(map.entries()).map(([id, items]) => ({ id, items: items.sort((a, b) => a.createdAt.localeCompare(b.createdAt)) }));
}

export function groupTotalAmount(g: ReservationGroup): number {
  return g.items[0]?.reservation?.totalAmount ?? sumMoney(g.items.map((b) => b.totalAmount));
}

/** How much of a reservation has been paid: nothing yet, an advance, or everything. */
export type PaymentState = "none" | "partial" | "paid";

export function groupPayment(g: ReservationGroup): { state: PaymentState; paid: number; balance: number } {
  const paid = g.items[0]?.reservation?.paid ?? 0;
  const total = groupTotalAmount(g);
  const balance = Math.max(0, Math.round((total - paid) * 100) / 100);
  return { state: paid <= 0 ? "none" : balance > 0 ? "partial" : "paid", paid, balance };
}

export function groupChannel(g: ReservationGroup): string {
  return g.items[0]?.reservation?.channel ?? "website";
}

export function groupNearestDate(g: ReservationGroup): Date | null {
  const dates = g.items.map(earliestDate).filter((d): d is Date => d !== null);
  if (dates.length === 0) return null;
  return new Date(Math.min(...dates.map((d) => d.getTime())));
}

export function groupReservationDate(g: ReservationGroup): Date {
  return new Date(g.items[0].createdAt);
}

export const periodLabel = {
  all: "Toutes les dates",
  upcoming: "À venir",
  today: "Aujourd'hui",
  tomorrow: "Demain",
  week: "7 prochains jours",
  month: "D'ici la fin du mois",
  past: "Passées",
  range: "Choisir des dates…",
};
export type Period = keyof typeof periodLabel;

export interface ListFilters {
  search: string;
  status: string;
  service: string;
  channel: string;
  period: Period;
  from: string;
  to: string;
  sort: SortMode;
}
export const NO_FILTERS: ListFilters = {
  search: "", status: "all", service: "all", channel: "all", period: "all", from: "", to: "", sort: "reservationDate",
};

/** First and last day of a period (empty = open), or null when it is not made of days. */
function periodDays(f: ListFilters): [string, string] | null {
  const today = toISODay(new Date());
  switch (f.period) {
    case "today": return [today, today];
    case "tomorrow": return [addDaysISO(today, 1), addDaysISO(today, 1)];
    case "week": return [today, addDaysISO(today, 6)];
    case "month": return [today, toISODay(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0))];
    case "range": return f.from || f.to ? [f.from, f.to] : null;
    default: return null;
  }
}

/** The reservations that pass the filters, always with ALL their lines: one opened with only
 *  some of them would be saved with a wrong total. */
export function filterGroups(groups: ReservationGroup[], f: ListFilters): ReservationGroup[] {
  const search = f.search.trim().toLowerCase();
  const days = periodDays(f);
  const found = groups.filter((g) => {
    if (f.channel !== "all" && groupChannel(g) !== f.channel) return false;
    if (f.period === "past" && !isGroupPast(g)) return false;
    if (f.period === "upcoming" && isGroupPast(g)) return false;
    if (search) {
      const text = g.items.map((b) => `${b.firstName} ${b.lastName} ${b.email} ${b.phone ?? ""}`).join(" ");
      if (!`${text} ${reservationReference(g.id)}`.toLowerCase().includes(search)) return false;
    }
    return g.items.some((b) => {
      if (!matchesStatus(b, f.status)) return false;
      if (f.service !== "all" && b.serviceType !== f.service) return false;
      if (!days) return true;
      const date = earliestDate(b);
      if (!date) return false;
      const day = toISODay(date);
      return (!days[0] || day >= days[0]) && (!days[1] || day <= days[1]);
    });
  });
  const sorted = sortGroups(found, f.sort);
  // Past stays: the latest first.
  return f.period === "past" && f.sort === "checkin" ? sorted.reverse() : sorted;
}

/** True once the reservation's last day (departure or activity) is before today: guests still
 *  on site are not "past". A reservation with no date at all is never "past". */
export function isGroupPast(g: ReservationGroup): boolean {
  const days = g.items.flatMap((b) => [b.checkOut, b.checkIn, b.date]).filter((d): d is string => !!d);
  if (days.length === 0) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.max(...days.map((d) => localDay(d).getTime())) < today.getTime();
}

/** The line that names the reservation in a list: the tent if there is one. */
export function groupMainItem(g: ReservationGroup): Booking {
  return g.items.find((b) => b.serviceType === "suite") ?? g.items.find((b) => b.serviceType !== "custom") ?? g.items[0];
}

/** Booking platforms write to their own guests: no cancellation email from us. */
export const OTA_CHANNELS = ["booking.com", "expedia", "trip.com"];

export type SortMode = "reservationDate" | "checkin";

/** Orders reservations by soonest check-in, or by most recent submission — the list's default. */
export function sortGroups(groups: ReservationGroup[], sortMode: SortMode): ReservationGroup[] {
  const sorted = [...groups];
  if (sortMode === "checkin") {
    sorted.sort((a, b) => {
      const da = groupNearestDate(a);
      const db = groupNearestDate(b);
      if (!da && !db) return 0;
      if (!da) return 1;
      if (!db) return -1;
      return da.getTime() - db.getTime();
    });
  } else {
    sorted.sort((a, b) => groupReservationDate(b).getTime() - groupReservationDate(a).getTime());
  }
  return sorted;
}

function csvField(value: string | number): string {
  const s = String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function bookingsToCsv(bookings: Booking[]): string {
  const headers = [
    "Prénom", "Nom", "Email", "Téléphone", "Canal", "Service", "Prestation",
    "Arrivée", "Départ", "Date", "Adultes", "Enfants",
    "Expériences", "Demandes spéciales", "Statut", "Montant", "Devise", "Reçue le",
  ];
  const rows = bookings.map((b) => [
    b.firstName,
    b.lastName,
    b.email,
    b.phone ?? "",
    channelLabel[b.reservation?.channel ?? "website"] ?? "Site web",
    serviceTypeLabel[b.serviceType] ?? b.serviceType,
    getServiceName(b),
    b.checkIn ? format(localDay(b.checkIn), "yyyy-MM-dd") : "",
    b.checkOut ? format(localDay(b.checkOut), "yyyy-MM-dd") : "",
    b.date ? format(localDay(b.date), "yyyy-MM-dd") : "",
    b.guests,
    b.children,
    b.experiences ?? "",
    b.specialReqs ?? "",
    b.status,
    b.totalAmount,
    b.currency ?? "MAD",
    format(new Date(b.createdAt), "yyyy-MM-dd HH:mm"),
  ]);
  return [headers, ...rows].map((row) => row.map(csvField).join(",")).join("\n");
}
