"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Lock } from "lucide-react";
import { GROUPS, barClass, channelOf, dayLabel, isWeekend, keyOf, type Bar, type CalendarData, type Row } from "./types";
import { BookingHoverCard, type Hover } from "./BookingHoverCard";

export interface Selection { rowA: number; dayA: number; rowB: number; dayB: number }
export type Field = "price" | "capacity";
interface Editing { row: number; day: number; field: Field }

interface Props {
  data: CalendarData;
  rows: Row[];
  today: string;
  colWidth: number;
  showPrices: boolean;
  selection: Selection | null;
  onSelect: (s: Selection | null) => void;
  /** A drag (or a shift-click) is finished: open the edit window. */
  onSelectionDone: () => void;
  onInlineSave: (row: Row, day: string, field: Field, value: number) => Promise<void>;
  onOpenBooking: (bar: Bar) => void;
}

const LABEL_WIDTH = 170;
const border = "border-b border-r border-gray-100 dark:border-white/5";
const stickyLabel = "sticky left-0 z-20 bg-white dark:bg-[#141414] border-b border-r border-gray-200 dark:border-white/10";
const groupCell = "bg-gray-100 dark:bg-[#1f1f1f]";

/** Puts bookings that share nights on separate lines. */
function lanes(bars: Bar[], days: string[]) {
  const first = days[0];
  const index = new Map(days.map((d, i) => [d, i]));
  const at = (day: string) => (day < first ? 0 : index.get(day) ?? days.length);
  const placed = bars
    .map((bar) => ({ bar, from: at(bar.start), to: at(bar.end) }))
    .filter((p) => p.to > p.from)
    .sort((a, b) => a.from - b.from || b.to - a.to);
  const result: (typeof placed)[] = [];
  for (const p of placed) {
    const lane = result.find((l) => l[l.length - 1].to <= p.from);
    if (lane) lane.push(p);
    else result.push([p]);
  }
  return result;
}

export function CalendarGrid({ data, rows, today, colWidth, showPrices, selection, onSelect, onSelectionDone, onInlineSave, onOpenBooking }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLTableSectionElement>(null);
  const press = useRef<{ row: number; day: number; field: Field | null; moved: boolean } | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [saving, setSaving] = useState<{ key: string; value: number } | null>(null);
  const [maxHeight, setMaxHeight] = useState<number>();
  const days = data.days;
  const [hover, setHover] = useState<Hover | null>(null);

  // The box takes the rest of the screen, so both scrollbars are always in view.
  useLayoutEffect(() => {
    const fit = () => {
      if (!box.current) return;
      const top = Math.min(box.current.getBoundingClientRect().top + window.scrollY, window.innerHeight * 0.45);
      setMaxHeight(window.innerHeight - top - 16);
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  // Today is the first column after the labels when a period is shown.
  useEffect(() => {
    const i = days.indexOf(today);
    if (box.current) box.current.scrollLeft = i > 0 ? i * colWidth : 0;
  }, [days[0], colWidth]); // eslint-disable-line react-hooks/exhaustive-deps

  // A plain mouse wheel over the dates moves sideways (React's onWheel cannot preventDefault).
  useEffect(() => {
    const el = head.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (!box.current || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      box.current.scrollLeft += e.deltaY;
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);

  useEffect(() => {
    const up = () => {
      const p = press.current;
      press.current = null;
      if (!p) return;
      if (!p.moved && p.field) {
        onSelect(null);
        setEditing({ row: p.row, day: p.day, field: p.field });
      } else {
        onSelectionDone();
      }
    };
    window.addEventListener("pointerup", up);
    return () => window.removeEventListener("pointerup", up);
  }, [onSelect, onSelectionDone]);

  function down(e: React.PointerEvent, row: number, day: number, field: Field | null) {
    if (e.button !== 0 || (e.target as HTMLElement).tagName === "INPUT") return;
    e.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur(); // saves an open price field
    if (e.shiftKey && selection) {
      onSelect({ ...selection, rowB: row, dayB: day });
      onSelectionDone();
      return;
    }
    press.current = { row, day, field, moved: false };
    onSelect({ rowA: row, dayA: day, rowB: row, dayB: day });
  }

  function enter(row: number, day: number) {
    const p = press.current;
    if (!p || (p.row === row && p.day === day && !p.moved)) return;
    p.moved = true;
    onSelect({ rowA: p.row, dayA: p.day, rowB: row, dayB: day });
  }

  const selected = (r: number, d: number) =>
    !!selection &&
    r >= Math.min(selection.rowA, selection.rowB) && r <= Math.max(selection.rowA, selection.rowB) &&
    d >= Math.min(selection.dayA, selection.dayB) && d <= Math.max(selection.dayA, selection.dayB);

  function tone(r: number, d: number, closed: boolean, season: boolean) {
    if (selected(r, d)) return "bg-blue-100 dark:bg-blue-500/25";
    if (closed) return "bg-red-50 dark:bg-red-500/10";
    if (season) return "bg-amber-50 dark:bg-amber-500/10";
    if (days[d] === today) return "bg-amber-500/10";
    return isWeekend(days[d]) ? "bg-gray-50 dark:bg-white/[0.03]" : "";
  }

  async function commit(input: HTMLInputElement, row: Row, r: number, d: number, field: Field, current: number, nextDay: number | null) {
    if (input.dataset.done) return;
    input.dataset.done = "1";
    const value = Number(input.value);
    setEditing(nextDay !== null && nextDay >= 0 && nextDay < days.length ? { row: r, day: nextDay, field } : null);
    const valid = input.value !== "" && Number.isInteger(value) && (field === "price" ? value > 0 && value <= 100000 : value >= 0 && value <= 50);
    if (!valid || value === current) return;
    setSaving({ key: `${keyOf(row)}:${d}:${field}`, value });
    await onInlineSave(row, days[d], field, value);
    setSaving(null);
  }

  /** The value of a price or capacity cell, or the field typed into it. */
  function value(row: Row, r: number, d: number, field: Field, current: number, shown: React.ReactNode) {
    if (editing && editing.row === r && editing.day === d && editing.field === field) {
      return (
        <input
          key={`${r}-${d}-${field}`}
          autoFocus
          inputMode="numeric"
          defaultValue={current}
          aria-label={`${field === "price" ? "Prix" : "Nombre de tentes"} ${row.name} ${days[d]}`}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={(e) => commit(e.currentTarget, row, r, d, field, current, null)}
          onKeyDown={(e) => {
            if (e.key === "Escape") { e.currentTarget.dataset.done = "1"; setEditing(null); }
            if (e.key === "Enter") commit(e.currentTarget, row, r, d, field, current, null);
            if (e.key === "Tab") { e.preventDefault(); commit(e.currentTarget, row, r, d, field, current, d + (e.shiftKey ? -1 : 1)); }
          }}
          className="w-full h-6 rounded border border-blue-500 bg-white dark:bg-black text-center text-[13px] outline-none"
        />
      );
    }
    if (saving?.key === `${keyOf(row)}:${d}:${field}`) return <span className="animate-pulse text-blue-600">{saving.value}</span>;
    return shown;
  }

  /** One line of bookings; empty nights can be dragged over like the price cells. */
  function laneCells(line: ReturnType<typeof lanes>[number], r: number | null, row: Row | null) {
    const cells: React.ReactNode[] = [];
    for (let d = 0; d < days.length; d++) {
      const hit = line.find((p) => p.from === d);
      if (hit) {
        const b = hit.bar;
        cells.push(
          <td key={d} colSpan={hit.to - hit.from} className={`p-0.5 ${border}`}>
            <button
              type="button"
              onClick={() => { setHover(null); onOpenBooking(b); }}
              onPointerEnter={(e) => { if (e.pointerType === "mouse") setHover({ bar: b, rect: e.currentTarget.getBoundingClientRect() }); }}
              onPointerLeave={() => setHover(null)}
              onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) setHover({ bar: b, rect: e.currentTarget.getBoundingClientRect() }); }}
              onBlur={() => setHover(null)}
              aria-label={`Réservation de ${b.guest}`}
              className={`block w-full h-10 rounded-md px-1.5 text-left leading-tight cursor-pointer hover:brightness-110 overflow-hidden ${barClass(b)}`}
            >
              <span className="flex items-center gap-1 text-[12px] font-semibold">
                <span className={`shrink-0 rounded px-1 text-[9px] ${b.channel === "booking.com" ? "bg-[#003580] text-white" : "bg-black/20"}`}>{channelOf(b.channel).mark}</span>
                <span className="min-w-0 truncate">{b.guest}</span>
              </span>
              <span className="block text-[10px] opacity-90 truncate">
                {b.quantity > 1 ? `×${b.quantity} · ` : ""}{b.people} p.{b.label ? ` · ${b.label}` : ""}
              </span>
            </button>
          </td>,
        );
        d = hit.to - 1;
        continue;
      }
      const cell = row?.cells[d];
      cells.push(
        <td
          key={d}
          onPointerDown={r === null ? undefined : (e) => down(e, r, d, null)}
          onPointerEnter={r === null ? undefined : () => enter(r, d)}
          title={cell?.closed ? `Fermé${cell.closure ? ` — ${cell.closure}` : ""}` : undefined}
          className={`h-11 ${border} ${r === null ? "" : `cursor-pointer ${tone(r, d, !!cell?.closed, false)}`}`}
        >
          {cell?.closed && <span className="flex items-center justify-center gap-1 text-[10px] font-semibold text-red-600 dark:text-red-400"><Lock className="w-3 h-3" />Fermé</span>}
        </td>,
      );
    }
    return cells;
  }

  function itemRows(row: Row, r: number) {
    const stay = row.type === "suite";
    const found = lanes(data.bookings.filter((b) => b.row === keyOf(row)), days);
    // A tent always keeps a bookings line; an activity gets one only when booked (or when prices are hidden).
    const booked = !found.length && (stay || !showPrices) ? [[]] : found;
    const span = booked.length + (showPrices ? 1 : 0) + (stay ? 1 : 0);
    const label = (
      <td rowSpan={span} className={`${stickyLabel} px-3 py-1.5 align-top border-b-gray-300 dark:border-b-white/20`}>
        <div className="font-medium text-[13px] leading-tight truncate" title={row.name}>{row.name}</div>
        <div className="text-[11px] text-gray-400">Base {row.basePrice} {row.currency}{row.units !== null ? ` · ${row.units} tente${row.units > 1 ? "s" : ""}` : ""}</div>
      </td>
    );
    const lines = booked.map((line, i) => <tr key={`${keyOf(row)}-lane${i}`}>{i === 0 && label}{laneCells(line, r, row)}</tr>);
    if (showPrices) {
      lines.push(
        <tr key={`${keyOf(row)}-price`}>
          {booked.length === 0 && label}
          {row.cells.map((c, d) => (
            <td
              key={d}
              onPointerDown={(e) => down(e, r, d, "price")}
              onPointerEnter={() => enter(r, d)}
              title={c.season ? `Tarif « ${c.season} »` : "Prix de base"}
              className={`h-8 px-0.5 text-center text-[13px] tabular-nums font-semibold cursor-pointer ${border} ${tone(r, d, c.closed, !!c.season)} ${c.season ? "text-amber-700 dark:text-amber-400" : "text-gray-700 dark:text-white/80"}`}
            >
              {value(row, r, d, "price", c.price, c.price)}
            </td>
          ))}
        </tr>,
      );
    }
    if (stay) {
      lines.push(
        <tr key={`${keyOf(row)}-free`}>
          {row.cells.map((c, d) => {
            const left = (c.capacity ?? 0) - c.taken;
            return (
              <td
                key={d}
                onPointerDown={(e) => down(e, r, d, "capacity")}
                onPointerEnter={() => enter(r, d)}
                title={`${c.taken}/${c.capacity} tente(s) réservée(s)${c.capacityCustom ? " · capacité modifiée" : ""}\nCliquez pour changer le nombre de tentes`}
                className={`h-7 text-center text-[11px] cursor-pointer border-b-2 border-b-gray-300 dark:border-b-white/20 border-r border-r-gray-100 dark:border-r-white/5 ${tone(r, d, c.closed, false)} ${left < 0 ? "ring-2 ring-inset ring-red-600 text-red-600 font-bold" : left === 0 ? "text-red-600 font-semibold" : "text-gray-500"}`}
              >
                {value(row, r, d, "capacity", c.capacity ?? 0, <>{c.closed ? "—" : left <= 0 ? "complet" : `${left} libre${left > 1 ? "s" : ""}`}{c.capacityCustom ? " ✎" : ""}</>)}
              </td>
            );
          })}
        </tr>,
      );
    }
    return lines;
  }

  const groupRow = (key: string, title: string) => (
    <tr key={key}>
      <td className={`sticky left-0 z-20 ${groupCell} px-3 py-1 text-[11px] uppercase tracking-widest font-semibold text-gray-500`}>{title}</td>
      <td colSpan={days.length} className={groupCell} />
    </tr>
  );

  const others = lanes(data.bookings.filter((b) => b.row === "other"), days);
  const tents = data.rows.filter((r) => r.type === "suite");
  const arrow = "absolute top-1/2 z-40 flex h-9 w-9 items-center justify-center rounded-full border border-gray-200 dark:border-white/10 bg-white/95 dark:bg-gray-900/95 shadow cursor-pointer";

  return (
    <div className="relative min-w-0">
      <button type="button" aria-label="Semaine précédente" className={arrow} style={{ left: LABEL_WIDTH + 4 }} onClick={() => box.current?.scrollBy({ left: -7 * colWidth, behavior: "smooth" })}><ChevronLeft className="w-4 h-4" /></button>
      <button type="button" aria-label="Semaine suivante" className={`${arrow} right-4`} onClick={() => box.current?.scrollBy({ left: 7 * colWidth, behavior: "smooth" })}><ChevronRight className="w-4 h-4" /></button>
      <div ref={box} style={{ maxHeight }} onScroll={() => setHover(null)} className="min-w-0 overflow-auto select-none rounded-2xl border border-gray-200 dark:border-white/10 bg-white dark:bg-[#141414]">
        <table className="border-separate border-spacing-0 table-fixed" style={{ width: LABEL_WIDTH + days.length * colWidth }}>
          <colgroup>
            <col style={{ width: LABEL_WIDTH }} />
            {days.map((d) => <col key={d} style={{ width: colWidth }} />)}
          </colgroup>
          <thead ref={head}>
            <tr>
              <th className={`${stickyLabel} top-0 !z-30 px-3 text-left text-xs font-medium text-gray-500 capitalize`}>{dayLabel(days[0], "MMMM yyyy")}</th>
              {days.map((d) => (
                <th
                  key={d}
                  className={`sticky top-0 z-20 py-1 text-xs font-normal border-b border-gray-200 dark:border-white/10 ${
                    d === today ? "bg-primary text-primary-foreground" : isWeekend(d) ? "bg-gray-100 dark:bg-[#202020]" : "bg-white dark:bg-[#141414] text-gray-500"
                  }`}
                >
                  <div className="capitalize">{dayLabel(d, "EEE")}</div>
                  <div className="text-sm font-semibold">{dayLabel(d, d.endsWith("-01") ? "d MMM" : "d")}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {GROUPS.filter((g) => rows.some((r) => r.type === g.type)).flatMap((g) => [
              groupRow(g.type, g.label),
              ...rows.flatMap((row, r) => (row.type === g.type ? itemRows(row, r) : [])),
            ])}
            {others.length > 0 && groupRow("other-title", "Autres")}
            {others.map((line, i) => (
              <tr key={`other-${i}`}>
                {i === 0 && <td rowSpan={others.length} className={`${stickyLabel} px-3 py-1.5 align-top text-[13px] font-medium`}>Soirées, transferts…</td>}
                {laneCells(line, null, null)}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td className={`${stickyLabel} bottom-0 !z-30 border-t px-3 py-1.5 text-[11px] font-semibold text-gray-500`}>Tentes occupées</td>
              {days.map((d, i) => {
                const taken = tents.reduce((n, t) => n + t.cells[i].taken, 0);
                const total = tents.reduce((n, t) => n + (t.cells[i].closed ? 0 : t.cells[i].capacity ?? 0), 0);
                return (
                  <td key={d} className={`sticky bottom-0 z-20 text-center text-xs tabular-nums bg-gray-50 dark:bg-[#1a1a1a] border-t border-gray-200 dark:border-white/10 ${total > 0 && taken >= total ? "font-bold text-red-600" : taken ? "font-semibold" : "text-gray-400"}`}>
                    {taken}/{total}
                  </td>
                );
              })}
            </tr>
          </tfoot>
        </table>
      </div>
      {hover && <BookingHoverCard {...hover} rowName={data.rows.find((r) => keyOf(r) === hover.bar.row)?.name} />}
    </div>
  );
}
