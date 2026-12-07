"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { differenceInCalendarDays } from "date-fns";
import { CalendarDays, MessageSquareText, Phone, Users } from "lucide-react";
import { parseISODay } from "@/lib/tent-stay";
import { balanceDue } from "@/lib/payments";
import { barClass, channelOf, dayLabel, STATUS_STYLE, type Bar } from "./types";

export interface Hover {
  bar: Bar;
  rect: DOMRect;
}

const WIDTH = 300;
const money = (n: number, currency: string) => `${n.toLocaleString("fr-FR")} ${currency}`;

/** Details of a booking, floating under its bar (above it when there is no room). */
export function BookingHoverCard({ bar, rect, rowName }: Hover & { rowName?: string }) {
  const card = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    const height = card.current?.offsetHeight ?? 0;
    const below = rect.bottom + 8;
    const top = below + height <= window.innerHeight - 8 ? below : Math.max(8, rect.top - height - 8);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - WIDTH - 8));
    setPosition({ top, left });
  }, [bar.id, rect]);

  const stay = bar.row.startsWith("suite:");
  const nights = differenceInCalendarDays(parseISODay(bar.end)!, parseISODay(bar.start)!);
  const adults = bar.people - bar.children;
  const due = balanceDue(bar.total, bar.paid);
  const line = "flex items-start gap-2";
  const icon = "mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400";

  return createPortal(
    <div
      ref={card}
      role="tooltip"
      style={{ width: WIDTH, top: position?.top ?? 0, left: position?.left ?? 0, visibility: position ? "visible" : "hidden" }}
      className="pointer-events-none fixed z-50 overflow-hidden rounded-xl border border-gray-200 bg-white text-[13px] text-gray-700 shadow-2xl dark:border-white/10 dark:bg-[#1c1c1c] dark:text-white/80"
    >
      <div className={`px-3.5 py-2.5 ${barClass(bar)}`}>
        <p className="truncate text-[15px] font-semibold">{bar.guest}</p>
        <p className="text-xs opacity-90">{STATUS_STYLE[bar.status]?.label ?? bar.status} · {channelOf(bar.channel).label}</p>
      </div>
      <div className="space-y-1.5 px-3.5 py-3">
        <p className={line}>
          <CalendarDays className={icon} />
          <span>
            {stay ? `${dayLabel(bar.start, "EEE d MMM")} → ${dayLabel(bar.end, "EEE d MMM")} · ${nights} nuit${nights > 1 ? "s" : ""}` : dayLabel(bar.start, "EEEE d MMMM")}
          </span>
        </p>
        <p className={line}>
          <Users className={icon} />
          <span>
            {adults} adulte{adults > 1 ? "s" : ""}{bar.children ? ` · ${bar.children} enfant${bar.children > 1 ? "s" : ""}` : ""}
            <span className="block text-xs text-gray-400">{bar.quantity > 1 ? `×${bar.quantity} ` : ""}{bar.label || rowName}</span>
          </span>
        </p>
        {bar.phone && <p className={line}><Phone className={icon} /><span>{bar.phone}</span></p>}
        {bar.notes && <p className={line}><MessageSquareText className={icon} /><span className="line-clamp-3 break-words">{bar.notes}</span></p>}
      </div>
      <dl className="grid grid-cols-3 gap-2 border-t border-gray-100 px-3.5 py-2.5 tabular-nums dark:border-white/10">
        {[
          { label: "Total", value: money(bar.total, bar.totalCurrency), tone: "" },
          { label: "Payé", value: money(bar.paid, bar.totalCurrency), tone: bar.paid > 0 ? "text-green-600" : "" },
          { label: "Reste", value: money(due, bar.totalCurrency), tone: due > 0 ? "text-orange-600" : "text-green-600" },
        ].map((m) => (
          <div key={m.label}>
            <dt className="text-[11px] uppercase tracking-wide text-gray-400">{m.label}</dt>
            <dd className={`font-semibold ${m.tone}`}>{m.value}</dd>
          </div>
        ))}
      </dl>
      <p className="bg-gray-50 px-3.5 py-1.5 text-[11px] text-gray-400 dark:bg-white/5">Cliquez pour ouvrir la réservation</p>
    </div>,
    document.body,
  );
}
