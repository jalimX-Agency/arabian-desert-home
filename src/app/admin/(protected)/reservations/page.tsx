"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { format } from "date-fns";
import {
  Booking,
  ReservationGroup,
  groupBookings,
  bookingsToCsv,
  filterGroups,
  NO_FILTERS,
  type ListFilters,
} from "./_lib/reservation-utils";
import { ActiveFilters, ExportMenu, NewReservationButton, ReservationTabs, ReservationToolbar } from "./_components/ReservationToolbar";
import { ReservationTable } from "./_components/ReservationTable";
import { ReservationDetailSheet } from "./_components/ReservationDetailSheet";
import { NewReservationDialog } from "./_components/NewReservationDialog";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { useStatusChange } from "./_components/useStatusChange";
import { PageHeader } from "@/components/admin/PageHeader";
import { refreshAdminCounts } from "@/lib/admin-counts";

export default function ReservationsPage() {
  return <Suspense><Reservations /></Suspense>;
}

function Reservations() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [exportingPdf, setExportingPdf] = useState(false);

  const [filters, setFilters] = useState<ListFilters>(NO_FILTERS);
  const changeFilters = (patch: Partial<ListFilters>) => setFilters((f) => ({ ...f, ...patch }));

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
    if (linkedStatus) setFilters({ ...NO_FILTERS, status: linkedStatus });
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

  const clearFilters = () => setFilters(NO_FILTERS);

  const allGroups = groupBookings(bookings);
  const groups = filterGroups(allGroups, filters);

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

  const hasFilters = !!filters.search.trim() || [filters.status, filters.service, filters.channel, filters.period].some((v) => v !== "all");
  const shownRows = () => groups.flatMap((g) => g.items);
  const selectedRows = () => allGroups.filter((g) => selectedIds.has(g.id)).flatMap((g) => g.items);

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-4">
      <PageHeader title="Réservations">
        <ExportMenu label="Exporter" busy={exportingPdf} onCsv={() => downloadCsv(shownRows())} onPdf={() => downloadPdf(shownRows(), "filtered")} />
        <NewReservationButton onClick={() => setNewDialogOpen(true)} />
      </PageHeader>

      <ReservationTabs filters={filters} onChange={changeFilters} count={(status) => filterGroups(allGroups, { ...filters, status }).length} />
      <ReservationToolbar filters={filters} onChange={changeFilters} />

      {!loading && (
        <div className="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-2 text-sm text-gray-600 dark:text-white/60">
          {selectedIds.size > 0 ? (
            <>
              <span className="font-medium text-gray-900 dark:text-white">{selectedIds.size} sélectionnée{selectedIds.size > 1 ? "s" : ""}</span>
              <ExportMenu label="Exporter la sélection" busy={exportingPdf} onCsv={() => downloadCsv(selectedRows())} onPdf={() => downloadPdf(selectedRows(), "selection")} />
              <button onClick={() => setSelectedIds(new Set())} className="underline underline-offset-2 cursor-pointer">Désélectionner</button>
            </>
          ) : (
            <>
              <span aria-live="polite">{groups.length} réservation{groups.length > 1 ? "s" : ""}</span>
              <ActiveFilters filters={filters} onChange={changeFilters} />
              {hasFilters && <button onClick={clearFilters} className="underline underline-offset-2 cursor-pointer">Tout effacer</button>}
            </>
          )}
        </div>
      )}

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
      />

      <ReservationDetailSheet
        group={selected}
        onOpenChange={(open) => !open && setSelected(null)}
        onStatusChange={requestStatus}
        onSaved={() => { refreshAdminCounts(); return load(); }}
        onDelete={setDeleteTarget}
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
