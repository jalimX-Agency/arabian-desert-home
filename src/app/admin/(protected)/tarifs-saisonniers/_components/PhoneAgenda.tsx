"use client";

import { useState } from "react";
import { Lock } from "lucide-react";
import { barClass, channelOf, dayLabel, isWeekend, keyOf, type Bar, type CalendarData, type Row } from "./types";

interface Props {
  data: CalendarData;
  rows: Row[];
  today: string;
  onEdit: (row: number, fromDay: number, toDay: number) => void;
  onOpenBooking: (bar: Bar) => void;
}

/** One item at a time, one line per day: tap a day, then another, to edit the range. */
export function PhoneAgenda({ data, rows, today, onEdit, onOpenBooking }: Props) {
  const others = data.bookings.some((b) => b.row === "other");
  const [picked, setPicked] = useState("");
  const [range, setRange] = useState<{ a: number; b: number } | null>(null);
  const current = (picked === "other" && others) || rows.some((r) => keyOf(r) === picked) ? picked : rows[0] ? keyOf(rows[0]) : "other";
  const index = rows.findIndex((r) => keyOf(r) === current);
  const row = index >= 0 ? rows[index] : null;
  const bars = data.bookings.filter((b) => b.row === current);
  const low = range ? Math.min(range.a, range.b) : -1;
  const high = range ? Math.max(range.a, range.b) : -1;
  const first = Math.max(0, data.days.indexOf(today));

  const chip = (key: string, name: string) => (
    <button
      key={key}
      type="button"
      onClick={() => { setPicked(key); setRange(null); }}
      className={`shrink-0 min-h-[40px] rounded-full px-3.5 text-sm font-medium ${current === key ? "bg-primary text-primary-foreground" : "bg-gray-100 dark:bg-white/10"}`}
    >
      {name}
    </button>
  );

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <div className="flex min-w-0 gap-2 overflow-x-auto pb-1">
        {rows.map((r) => chip(keyOf(r), r.name))}
        {others && chip("other", "Soirées, transferts…")}
      </div>
      <ul className="rounded-2xl border border-gray-200 dark:border-white/10 divide-y divide-gray-100 dark:divide-white/5 bg-white dark:bg-white/[0.02]">
        {data.days.map((day, d) => {
          if (d < first) return null;
          const here = bars.filter((b) => b.start <= day && day < b.end);
          if (!row && !here.length) return null;
          const cell = row?.cells[d];
          const left = cell && cell.capacity !== null ? cell.capacity - cell.taken : null;
          return (
            <li key={day} className={`flex gap-3 px-3 py-2 ${d >= low && d <= high ? "bg-blue-100 dark:bg-blue-500/25" : isWeekend(day) ? "bg-gray-50 dark:bg-white/[0.04]" : ""}`}>
              <button
                type="button"
                disabled={!row}
                onClick={() => setRange((r) => (!r || r.a !== r.b ? { a: d, b: d } : { a: r.a, b: d }))}
                className={`w-12 shrink-0 self-start min-h-[44px] rounded-lg py-1 text-center leading-tight ${day === today ? "bg-primary text-primary-foreground" : "bg-gray-100 dark:bg-white/10"}`}
              >
                <span className="block text-[11px] capitalize">{dayLabel(day, "EEE")}</span>
                <span className="block text-base font-semibold">{dayLabel(day, "d")}</span>
                <span className="block text-[10px] uppercase">{dayLabel(day, "MMM")}</span>
              </button>
              <div className="min-w-0 flex-1 space-y-1 self-center">
                {here.map((b) => (
                  <button key={b.id} type="button" onClick={() => onOpenBooking(b)} className={`block w-full min-h-[40px] rounded-lg px-2.5 py-1 text-left ${barClass(b)}`}>
                    <span className="block truncate text-sm font-semibold">{channelOf(b.channel).mark} · {b.guest}</span>
                    <span className="block truncate text-xs opacity-90">
                      {b.quantity > 1 ? `×${b.quantity} · ` : ""}{b.people} pers.{b.label ? ` · ${b.label}` : ""}{row?.type === "suite" ? ` · départ ${dayLabel(b.end, "d MMM")}` : ""}
                    </span>
                  </button>
                ))}
                {cell?.closed ? (
                  <p className="flex items-center gap-1 text-sm font-semibold text-red-600"><Lock className="w-3.5 h-3.5" />Fermé{cell.closure ? ` — ${cell.closure}` : ""}</p>
                ) : left !== null ? (
                  <p className={`text-xs ${left <= 0 ? "text-red-600 font-semibold" : "text-gray-400"}`}>{left <= 0 ? "Complet" : `${left} libre${left > 1 ? "s" : ""}`}</p>
                ) : !here.length ? <p className="text-xs text-gray-400">Aucune réservation</p> : null}
              </div>
              {cell && <p className={`shrink-0 self-center text-sm font-semibold tabular-nums ${cell.season ? "text-amber-600" : ""}`}>{cell.price}</p>}
            </li>
          );
        })}
      </ul>
      {range && row && (
        <div className="sticky bottom-3 flex items-center gap-2 rounded-2xl bg-gray-900 text-white p-2 pl-4 shadow-xl">
          <p className="flex-1 min-w-0 truncate text-sm">{high - low + 1} jour{high > low ? "s" : ""} · {row.name}</p>
          <button type="button" onClick={() => setRange(null)} className="min-h-[40px] px-3 text-sm">Annuler</button>
          <button type="button" onClick={() => { onEdit(index, low, high); setRange(null); }} className="min-h-[40px] rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground cursor-pointer">Modifier</button>
        </div>
      )}
    </div>
  );
}
