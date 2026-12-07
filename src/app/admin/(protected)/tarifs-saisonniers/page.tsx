"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2, Plus } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useIsMobile } from "@/hooks/use-mobile";
import { addDaysISO, toISODay } from "@/lib/tent-stay";
import { CalendarGrid, type Field, type Selection } from "./_components/CalendarGrid";
import { PhoneAgenda } from "./_components/PhoneAgenda";
import { EditPanel } from "./_components/EditPanel";
import { GROUPS, STATUS_STYLE, type Bar, type CalendarData, type ItemType, type Row } from "./_components/types";
import { ReservationDetailSheet } from "../reservations/_components/ReservationDetailSheet";
import { NewReservationDialog } from "../reservations/_components/NewReservationDialog";
import { groupBookings, type ReservationGroup } from "../reservations/_lib/reservation-utils";

const DAYS = 62;
const STEP = 28;
const PAST = 2; // yesterday's departures stay visible

export default function CalendarPage() {
  const today = toISODay(new Date());
  const isMobile = useIsMobile();
  const [from, setFrom] = useState(() => addDaysISO(today, -PAST));
  const [data, setData] = useState<CalendarData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<ItemType | "all">("all");
  const [wide, setWide] = useState(false);
  const [showPrices, setShowPrices] = useState(true);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [booking, setBooking] = useState<ReservationGroup | null>(null);
  const [statusSaving, setStatusSaving] = useState(false);
  const [newOpen, setNewOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/calendar?from=${from}&days=${DAYS}`);
      if (res.ok) { setData(await res.json()); setError(""); }
      else setError("Le calendrier n'a pas pu être chargé.");
    } catch {
      setError("Erreur réseau.");
    } finally {
      setLoading(false);
    }
  }, [from]);

  useEffect(() => { load(); }, [load]);

  const rows = useMemo(() => (data?.rows ?? []).filter((r) => filter === "all" || r.type === filter), [data, filter]);
  const done = useCallback(() => setPanelOpen(true), []);

  async function inlineSave(row: Row, day: string, field: Field, value: number) {
    const action = field === "price"
      ? (value === row.basePrice ? "reset" : "price")
      : (value === row.units ? "capacityReset" : "capacity");
    const res = await fetch("/api/admin/calendar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, from: day, to: day, targets: [{ type: row.type, id: row.id }], price: value, units: value }),
    }).catch(() => null);
    if (!res?.ok) {
      const body = await res?.json().catch(() => ({}));
      setError(body?.error ?? "L'enregistrement a échoué.");
      return;
    }
    await load();
  }

  async function findReservation(groupId: string) {
    const res = await fetch("/api/admin/bookings");
    if (!res.ok) return null;
    return groupBookings(await res.json()).find((g) => g.id === groupId) ?? null;
  }

  async function openBooking(bar: Bar) {
    setLoading(true);
    const group = await findReservation(bar.groupId).catch(() => null);
    setLoading(false);
    if (group) setBooking(group);
    else setError("Réservation introuvable.");
  }

  async function reloadBooking() {
    await load();
    if (!booking) return;
    const fresh = await findReservation(booking.id);
    // Only when a status moved: replacing the group resets unsaved edits in the sheet.
    if (fresh?.items.some((b) => booking.items.find((p) => p.id === b.id)?.status !== b.status)) setBooking(fresh);
  }

  async function updateStatus(group: ReservationGroup, status: string) {
    setStatusSaving(true);
    try {
      const res = await fetch(`/api/admin/reservations/${group.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        window.alert(body.error ?? "Le changement de statut a échoué.");
        return;
      }
      setBooking({ ...group, items: group.items.map((b) => ({ ...b, status })) });
      await load();
    } finally {
      setStatusSaving(false);
    }
  }

  function move(next: string) {
    setSelection(null);
    setFrom(next);
  }

  const bounds = selection && {
    r0: Math.min(selection.rowA, selection.rowB),
    r1: Math.max(selection.rowA, selection.rowB),
    d0: Math.min(selection.dayA, selection.dayB),
    d1: Math.max(selection.dayA, selection.dayB),
  };
  const ready = data && bounds && rows[bounds.r1] && data.days[bounds.d1];
  const button = "min-h-[36px] rounded-lg border border-gray-200 dark:border-white/10 px-3 text-sm hover:bg-gray-50 dark:hover:bg-white/5 cursor-pointer";
  const pill = (on: boolean) => `min-h-[32px] px-3 rounded-full text-xs font-medium cursor-pointer ${on ? "bg-amber-500 text-white" : "bg-gray-100 dark:bg-white/10 text-gray-600 dark:text-white/70"}`;

  return (
    <div className="p-3 sm:p-4 lg:p-6 grid grid-cols-[minmax(0,1fr)] gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Calendrier &amp; tarifs</h1>
        <button onClick={() => setNewOpen(true)} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 px-4 text-sm font-semibold text-white cursor-pointer">
          <Plus className="w-4 h-4" /> Nouvelle réservation
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => move(addDaysISO(from, -STEP))} className={button} aria-label="Période précédente"><ChevronLeft className="w-4 h-4" /></button>
        <button onClick={() => move(addDaysISO(today, -PAST))} className={button}>Aujourd&apos;hui</button>
        <button onClick={() => move(addDaysISO(from, STEP))} className={button} aria-label="Période suivante"><ChevronRight className="w-4 h-4" /></button>
        <input type="date" onChange={(e) => e.target.value && move(addDaysISO(e.target.value, -PAST))} className={`${button} bg-transparent`} aria-label="Aller à la date" />
        {loading && <Loader2 className="w-4 h-4 animate-spin text-gray-400" />}
        {([{ type: "all", label: "Tout" }, ...GROUPS] as { type: ItemType | "all"; label: string }[]).map((g) => (
          <button key={g.type} onClick={() => { setSelection(null); setFilter(g.type); }} className={pill(filter === g.type)}>{g.label}</button>
        ))}
        {!isMobile && (
          <>
            <span className="mx-1 h-5 w-px bg-gray-200 dark:bg-white/10" />
            <button onClick={() => setWide((w) => !w)} className={pill(wide)}>Colonnes larges</button>
            <button onClick={() => { setSelection(null); setShowPrices((p) => !p); }} className={pill(!showPrices)}>Masquer les prix</button>
          </>
        )}
      </div>

      {error && <p role="alert" className="rounded-lg bg-red-50 dark:bg-red-500/10 px-3 py-2 text-sm text-red-600">{error}</p>}

      {!data ? (
        <div className="p-10 text-center text-sm text-gray-400">Chargement du calendrier…</div>
      ) : isMobile ? (
        <PhoneAgenda
          data={data}
          rows={rows}
          today={today}
          onOpenBooking={openBooking}
          onEdit={(row, a, b) => { setSelection({ rowA: row, dayA: a, rowB: row, dayB: b }); setPanelOpen(true); }}
        />
      ) : (
        <CalendarGrid
          data={data}
          rows={rows}
          today={today}
          colWidth={wide ? 120 : 86}
          showPrices={showPrices}
          selection={selection}
          onSelect={setSelection}
          onSelectionDone={done}
          onInlineSave={inlineSave}
          onOpenBooking={openBooking}
        />
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
        {Object.entries(STATUS_STYLE).map(([k, s]) => (
          <span key={k} className="inline-flex items-center gap-1.5"><span className={`h-3 w-3 rounded ${s.className}`} />{s.label}</span>
        ))}
        <span>{isMobile ? "Touchez une date, puis une autre, pour modifier une période." : "Cliquez un prix ou « libres » pour le modifier ; glissez sur les cases pour une période (prix, capacité, fermeture)."}</span>
      </div>

      <Dialog open={panelOpen && !!ready} onOpenChange={(open) => { if (!open) { setPanelOpen(false); setSelection(null); } }}>
        <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
          {ready && (
            <EditPanel
              key={`${bounds.r0}-${bounds.r1}-${bounds.d0}-${bounds.d1}-${from}`}
              rows={rows.slice(bounds.r0, bounds.r1 + 1)}
              fromDay={data.days[bounds.d0]}
              toDay={data.days[bounds.d1]}
              firstCell={rows[bounds.r0].cells[bounds.d0]}
              booked={rows.slice(bounds.r0, bounds.r1 + 1).some((r) => r.cells.slice(bounds.d0, bounds.d1 + 1).some((c) => c.taken > 0))}
              onSaved={() => { setPanelOpen(false); setSelection(null); load(); }}
            />
          )}
        </DialogContent>
      </Dialog>

      <ReservationDetailSheet
        group={booking}
        onOpenChange={(open) => !open && setBooking(null)}
        onStatusChange={updateStatus}
        onSaved={reloadBooking}
        statusSaving={statusSaving}
      />
      <NewReservationDialog open={newOpen} onOpenChange={setNewOpen} onCreated={load} />
    </div>
  );
}
