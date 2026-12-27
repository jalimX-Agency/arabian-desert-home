"use client";

import { addDaysISO, toISODay } from "@/lib/tent-stay";
import { localDay } from "@/lib/calendar-day";
import { CONFIRMED_PAID, CONFIRMED_UNPAID, groupBookings, isGroupPast, matchesStatus, type Booking } from "../_lib/reservation-utils";

export interface QuickRange {
  key: string;
  from: string;
  to: string;
}

/** One-tap shortcuts above the list: the next days (by arrival / activity date) and the
 *  requests still waiting for an answer, each with how many reservations it holds. */
export function QuickFilters({
  bookings,
  rangeFrom,
  rangeTo,
  pendingActive,
  reviewActive,
  confirmedActive,
  onRange,
  onPending,
  onReview,
  onConfirmed,
  onClear,
}: {
  bookings: Booking[];
  /** The list's current date range (empty when it is not filtered by dates). */
  rangeFrom: string;
  rangeTo: string;
  pendingActive: boolean;
  /** "Paiements à vérifier": guests who sent the proof of their advance. */
  reviewActive: boolean;
  /** Which upcoming confirmed reservations are listed: with or without an advance. */
  confirmedActive: string | null;
  onRange: (r: QuickRange) => void;
  onPending: () => void;
  onReview: () => void;
  onConfirmed: (filter: string) => void;
  onClear: () => void;
}) {
  const today = toISODay(new Date());
  const monthEnd = toISODay(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0));
  const ranges: (QuickRange & { label: string })[] = [
    { key: "today", label: "Aujourd'hui", from: today, to: today },
    { key: "tomorrow", label: "Demain", from: addDaysISO(today, 1), to: addDaysISO(today, 1) },
    { key: "week", label: "7 prochains jours", from: today, to: addDaysISO(today, 6) },
    { key: "month", label: "Ce mois-ci", from: today, to: monthEnd },
  ];

  const active = ranges.find((r) => r.from === rangeFrom && r.to === rangeTo)?.key ?? null;

  const live = bookings.filter((b) => b.status !== "cancelled");
  const countIn = (from: string, to: string) =>
    new Set(
      live
        .filter((b) => {
          const d = b.checkIn ?? b.date;
          if (!d) return false;
          const key = toISODay(localDay(d));
          return key >= from && key <= to;
        })
        .map((b) => b.reservation?.id ?? b.id),
    ).size;
  const countStatus = (status: string) => new Set(live.filter((b) => b.status === status).map((b) => b.reservation?.id ?? b.id)).size;
  const pending = countStatus("pending");
  const toReview = countStatus("payment_review");
  const upcoming = (filter: string) => groupBookings(live.filter((b) => matchesStatus(b, filter))).filter((g) => !isGroupPast(g)).length;
  const confirmed = [
    { filter: CONFIRMED_UNPAID, label: "Confirmées sans acompte" },
    { filter: CONFIRMED_PAID, label: "Confirmées avec acompte" },
  ];

  const chip = (on: boolean) =>
    `inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 px-3 min-h-9 rounded-full text-xs font-medium cursor-pointer transition-colors ${
      on ? "bg-primary text-primary-foreground" : "bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 text-gray-600 dark:text-white/70 hover:border-amber-400"
    }`;
  const badge = (n: number, on: boolean) => (
    <span className={`min-w-[18px] px-1 rounded-full text-[10px] ${on ? "bg-white/25" : "bg-gray-100 dark:bg-white/10"}`}>{n}</span>
  );

  return (
    <div className="-mx-4 flex items-center gap-2 overflow-x-auto [scrollbar-width:none] px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
      {ranges.map((r) => {
        const on = active === r.key;
        return (
          <button key={r.key} onClick={() => (on ? onClear() : onRange(r))} className={chip(on)}>
            {r.label} {badge(countIn(r.from, r.to), on)}
          </button>
        );
      })}
      <button onClick={pendingActive ? onClear : onPending} className={chip(pendingActive)}>
        En attente de confirmation {badge(pending, pendingActive)}
      </button>
      {confirmed.map(({ filter, label }) => {
        const on = confirmedActive === filter;
        return (
          <button key={filter} onClick={() => (on ? onClear() : onConfirmed(filter))} className={chip(on)}>
            {label} {badge(upcoming(filter), on)}
          </button>
        );
      })}
      {(toReview > 0 || reviewActive) && (
        <button onClick={reviewActive ? onClear : onReview} className={chip(reviewActive)}>
          Paiements à vérifier {badge(toReview, reviewActive)}
        </button>
      )}
    </div>
  );
}
