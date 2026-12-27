"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { format } from "date-fns";
import {
  Booking,
  ReservationGroup,
  groupBookings,
  earliestDate,
  bookingsToCsv,
  sortGroups,
  isGroupPast,
  matchesStatus,
  CONFIRMED_PAID,
  CONFIRMED_UNPAID,
  type SortMode,
  type TimeFilter,
} from "./_lib/reservation-utils";
import { ReservationActions, ReservationToolbar } from "./_components/ReservationToolbar";
import { ReservationTable } from "./_components/ReservationTable";
import { ReservationCalendar } from "./_components/ReservationCalendar";
import { ReservationDetailSheet } from "./_components/ReservationDetailSheet";
import { NewReservationDialog } from "./_components/NewReservationDialog";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { useStatusChange } from "./_components/useStatusChange";
import { PageHeader } from "@/components/admin/PageHeader";
import { refreshAdminCounts } from "@/lib/admin-counts";
import { reservationReference } from "@/lib/deposit";
import { QuickFilters } from "./_components/QuickFilters";
import { DayPlanCard } from "@/components/admin/DayPlanCard";
import { parseISODay } from "@/lib/tent-stay";

export default function ReservationsPage() {
  return <Suspense><Reservations /></Suspense>;
}

function Reservations() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [exportingPdf, setExportingPdf] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [serviceFilter, setServiceFilter] = useState("all");
  const [channelFilter, setChannelFilter] = useState("all");
  const [timeFilter, setTimeFilter] = useState<TimeFilter>("all");
  const [sortMode, setSortMode] = useState<SortMode>("reservationDate");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [view, setView] = useState<"table" | "calendar">("table");

  const [selected, setSelected] = useState<ReservationGroup | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [newDialogOpen, setNewDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ReservationGroup | null>(null);

  async function load() {
    const res = await fetch("/api/admin/bookings");
    if (res.ok) {
      const fresh: Booking[] = await res.json();
      setBookings(fresh);
      // Keep the open sheet in step (e.g. statuses after "Valider l'acompte et confirmer").
      setSelected((prev) => {
        if (!prev) return prev;
        const items = fresh.filter((b) => (b.reservation?.id ?? b.id) === prev.id);
        // Only when a status moved: replacing the group resets unsaved edits in the sheet.
        const changed = items.length > 0 && items.some((b) => prev.items.find((p) => p.id === b.id)?.status !== b.status);
        return changed ? { ...prev, items } : prev;
      });
    }
    else toast.error("Les réservations n'ont pas pu être chargées. Rechargez la page.");
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  // Links from the home page and the menu: ?status=pending filters, ?id=… opens a reservation.
  const router = useRouter();
  const params = useSearchParams();
  const linkedId = params.get("id");
  const linkedStatus = params.get("status");
  useEffect(() => {
    if (linkedStatus) { clearFilters(); setStatusFilter(linkedStatus); }
  }, [linkedStatus]);
  useEffect(() => {
    if (!linkedId || loading) return;
    const group = groupBookings(bookings).find((g) => g.id === linkedId);
    if (group) setSelected(group);
    else toast.error("Cette réservation n'existe plus.");
    // The link is used up: closing the panel must not leave the page pointing at it.
    router.replace("/admin/reservations", { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkedId, loading]);

  const { requestStatus, savingIds, dialog: statusDialog } = useStatusChange(async (group, status) => {
    await load();
    setSelected((prev) =>
      prev && prev.id === group.id
        ? { ...prev, items: prev.items.map((b) => ({ ...b, status })) }
        : prev
    );
  });

  async function confirmDelete(group: ReservationGroup) {
    const results = await Promise.all(
      group.items.map((b) =>
        fetch(`/api/admin/bookings/${b.id}`, { method: "DELETE" }).then((r) => r.ok, () => false)),
    );
    const { firstName, lastName } = group.items[0];
    if (results.every(Boolean)) {
      toast.success(`Réservation de ${firstName} ${lastName} supprimée.`);
      setSelected((prev) => (prev && prev.id === group.id ? null : prev));
    } else {
      toast.error("La suppression a échoué ou est incomplète. Vérifiez la réservation et réessayez.");
    }
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(group.id);
      return next;
    });
    refreshAdminCounts();
    await load();
  }

  function clearFilters() {
    setSearch("");
    setStatusFilter("all");
    setServiceFilter("all");
    setChannelFilter("all");
    setTimeFilter("all");
    setSortMode("reservationDate");
    setDateFrom("");
    setDateTo("");
  }

  // ── Filtering ──────────────────────────────────────────────────────────
  const searchLower = search.trim().toLowerCase();
  const filtered = bookings.filter((b) => {
    if (!matchesStatus(b, statusFilter)) return false;
    if (serviceFilter !== "all" && b.serviceType !== serviceFilter) return false;
    if (channelFilter !== "all" && (b.reservation?.channel ?? "website") !== channelFilter) return false;
    if (searchLower) {
      const haystack = `${b.firstName} ${b.lastName} ${b.email} ${b.phone ?? ""} ${reservationReference(b.reservation?.id ?? b.id)}`.toLowerCase();
      if (!haystack.includes(searchLower)) return false;
    }
    if (sortMode === "range" && (dateFrom || dateTo)) {
      const d = earliestDate(b);
      if (!d) return false;
      // Both sides are local calendar days (earliestDate gives the day at local midnight).
      const fromDay = parseISODay(dateFrom);
      const toDay = parseISODay(dateTo);
      if (fromDay && d < fromDay) return false;
      if (toDay && d > toDay) return false;
    }
    return true;
  });

  const groupsAllTime = groupBookings(filtered);
  const groups = sortGroups(
    timeFilter === "all"
      ? groupsAllTime
      : groupsAllTime.filter((g) => (timeFilter === "past" ? isGroupPast(g) : !isGroupPast(g))),
    sortMode
  );

  const allFilteredSelected = groups.length > 0 && groups.every((g) => selectedIds.has(g.id));
  const someFilteredSelected = groups.some((g) => selectedIds.has(g.id));

  function toggleOne(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAllFiltered() {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) groups.forEach((g) => next.delete(g.id));
      else groups.forEach((g) => next.add(g.id));
      return next;
    });
  }

  function downloadCsv(rows: Booking[]) {
    if (rows.length === 0) return;
    const csv = bookingsToCsv(rows);
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `reservations-${format(new Date(), "yyyy-MM-dd")}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async function downloadPdf(rows: Booking[], scope: "selection" | "filtered") {
    if (rows.length === 0 || exportingPdf) return;
    setExportingPdf(true);
    try {
      const res = await fetch("/api/admin/reservations/export-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingIds: rows.map((b) => b.id), scope }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        toast.error(data.error ?? "La génération du PDF a échoué.");
        return;
      }
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `reservations-${format(new Date(), "yyyy-MM-dd")}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setExportingPdf(false);
    }
  }

  const hasFilters = !!searchLower || [statusFilter, serviceFilter, channelFilter, timeFilter].some((v) => v !== "all")
    || (sortMode === "range" && !!(dateFrom || dateTo));

  const selectedRows = () => bookings.filter((b) => selectedIds.has(b.reservation?.id ?? b.id));

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      <PageHeader title="Réservations">
        <ReservationActions
          view={view}
          onViewChange={setView}
          selectedCount={selectedIds.size}
          onExportSelected={() => downloadCsv(selectedRows())}
          onExportAllFiltered={() => downloadCsv(filtered)}
          onExportSelectedPdf={() => downloadPdf(selectedRows(), "selection")}
          onExportAllFilteredPdf={() => downloadPdf(filtered, "filtered")}
          exportingPdf={exportingPdf}
          onNewReservation={() => setNewDialogOpen(true)}
        />
      </PageHeader>

      <DayPlanCard defaultOpen={false} />

      <QuickFilters
        bookings={bookings}
        rangeFrom={sortMode === "range" ? dateFrom : ""}
        rangeTo={sortMode === "range" ? dateTo : ""}
        pendingActive={statusFilter === "pending"}
        reviewActive={statusFilter === "payment_review"}
        confirmedActive={timeFilter === "upcoming" && [CONFIRMED_PAID, CONFIRMED_UNPAID].includes(statusFilter) ? statusFilter : null}
        onRange={(r) => { setSortMode("range"); setDateFrom(r.from); setDateTo(r.to); setStatusFilter("all"); setTimeFilter("all"); }}
        onPending={() => { setStatusFilter("pending"); setDateFrom(""); setDateTo(""); setSortMode("checkin"); setTimeFilter("all"); }}
        onReview={() => { setStatusFilter("payment_review"); setDateFrom(""); setDateTo(""); setSortMode("checkin"); setTimeFilter("all"); }}
        onConfirmed={(filter) => { setStatusFilter(filter); setDateFrom(""); setDateTo(""); setSortMode("checkin"); setTimeFilter("upcoming"); }}
        onClear={clearFilters}
      />

      <ReservationToolbar
        search={search}
        onSearchChange={setSearch}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        serviceFilter={serviceFilter}
        onServiceFilterChange={setServiceFilter}
        channelFilter={channelFilter}
        onChannelFilterChange={setChannelFilter}
        timeFilter={timeFilter}
        onTimeFilterChange={setTimeFilter}
        sortMode={sortMode}
        onSortModeChange={setSortMode}
        dateFrom={dateFrom}
        onDateFromChange={setDateFrom}
        dateTo={dateTo}
        onDateToChange={setDateTo}
      />

      {!loading && (
        <p className="flex flex-wrap items-center gap-x-3 text-sm text-gray-500 dark:text-white/60" aria-live="polite">
          <span>{groups.length} réservation{groups.length > 1 ? "s" : ""}</span>
          {selectedIds.size > 0 && (
            <span>
              {selectedIds.size} sélectionnée{selectedIds.size > 1 ? "s" : ""} ·{" "}
              <button onClick={() => setSelectedIds(new Set())} className="underline underline-offset-2 cursor-pointer">Désélectionner</button>
            </span>
          )}
          {hasFilters && <button onClick={clearFilters} className="underline underline-offset-2 cursor-pointer">Effacer les filtres</button>}
        </p>
      )}

      {view === "calendar" ? (
        <ReservationCalendar bookings={filtered} groups={groups} onSelect={setSelected} />
      ) : (
        <ReservationTable
          groups={groups}
          loading={loading}
          filtered={hasFilters}
          onClearFilters={clearFilters}
          selectedIds={selectedIds}
          savingIds={savingIds}
          onToggleOne={toggleOne}
          onToggleAll={toggleAllFiltered}
          allSelected={allFilteredSelected}
          someSelected={someFilteredSelected}
          onRowClick={setSelected}
          onStatusChange={requestStatus}
          onDelete={setDeleteTarget}
        />
      )}

      <ReservationDetailSheet
        group={selected}
        onOpenChange={(open) => !open && setSelected(null)}
        onStatusChange={requestStatus}
        onSaved={() => { refreshAdminCounts(); return load(); }}
        statusSaving={selected ? savingIds.has(selected.id) : false}
      />

      <NewReservationDialog
        open={newDialogOpen}
        onOpenChange={setNewDialogOpen}
        onCreated={() => { refreshAdminCounts(); return load(); }}
      />

      {statusDialog}

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Supprimer cette réservation ?"
        description={
          deleteTarget
            ? `${deleteTarget.items[0].firstName} ${deleteTarget.items[0].lastName}, ${deleteTarget.items.length} prestation${deleteTarget.items.length > 1 ? "s" : ""}. La suppression est définitive et n'envoie aucun email. Pour prévenir le client, passez plutôt la réservation en « Annulée ».`
            : ""
        }
        confirmLabel="Supprimer"
        destructive
        onConfirm={() => {
          if (deleteTarget) confirmDelete(deleteTarget);
        }}
      />
    </div>
  );
}
