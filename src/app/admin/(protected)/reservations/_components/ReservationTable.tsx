"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarSearch, Trash2 } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import {
  ReservationGroup,
  statusOptions,
  statusLabel,
  statusTone,
  serviceTypeLabel,
  serviceTypeBadge,
  getServiceName,
  formatDateCellText,
  groupTotalAmount,
  groupPayment,
  groupChannel,
  groupMainItem,
  isGroupPast,
} from "../_lib/reservation-utils";
import { ChannelBadge } from "./ChannelBadge";
import { formatMoney } from "@/lib/money";

/** Rows drawn at once; the rest comes with "Afficher plus". */
const PAGE = 50;

interface ReservationTableProps {
  groups: ReservationGroup[];
  loading: boolean;
  /** True when a search or filter hides reservations. */
  filtered: boolean;
  onClearFilters: () => void;
  selectedIds: Set<string>;
  savingIds: Set<string>;
  onToggleOne: (id: string) => void;
  onToggleAll: () => void;
  allSelected: boolean;
  someSelected: boolean;
  onRowClick: (g: ReservationGroup) => void;
  onStatusChange: (g: ReservationGroup, status: string) => void;
  onDelete: (g: ReservationGroup) => void;
}

function StatusSelect({ g, saving, onChange, className = "" }: {
  g: ReservationGroup; saving: boolean; onChange: (status: string) => void; className?: string;
}) {
  const status = g.items[0].status;
  const same = g.items.every((b) => b.status === status);
  return (
    <Select value={same ? status : "mixed"} onValueChange={onChange} disabled={saving}>
      <SelectTrigger
        size="sm"
        aria-label={`Statut de la réservation de ${g.items[0].firstName} ${g.items[0].lastName}`}
        className={`text-xs border ${same ? statusTone(g.items[0]) : "border-gray-200 dark:border-white/20 text-gray-600 dark:text-white/70"} disabled:opacity-50 disabled:cursor-wait ${className}`}
      >
        <SelectValue>
          {!same ? "Statuts différents" : status !== "confirmed" ? statusLabel[status] ?? status
            : { none: "Confirmée, sans acompte", partial: "Confirmée, acompte reçu", paid: "Confirmée, payée" }[groupPayment(g).state]}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {!same && <SelectItem value="mixed" disabled>Statuts différents</SelectItem>}
        {statusOptions.map((s) => <SelectItem key={s} value={s}>{statusLabel[s] ?? s}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

function Payment({ g }: { g: ReservationGroup }) {
  const pay = groupPayment(g);
  const currency = g.items[0].currency ?? "MAD";
  if (pay.state === "none") {
    // Only worth saying once confirmed: before that, no advance is expected yet.
    return g.items[0].status === "confirmed" ? <span className="block text-xs font-medium text-amber-800 dark:text-amber-400">Rien reçu</span> : null;
  }
  return pay.state === "paid" ? (
    <span className="block text-xs font-medium text-green-700 dark:text-green-400">Payé</span>
  ) : (
    <>
      <span className="block text-xs font-medium text-green-700 dark:text-green-400">Reçu {formatMoney(pay.paid)} {currency}</span>
      <span className="block text-xs text-gray-500 dark:text-white/60">Reste {formatMoney(pay.balance)} {currency}</span>
    </>
  );
}

function people(g: ReservationGroup) {
  // Lines of one reservation are the same party: the biggest line is the group.
  const adults = Math.max(...g.items.map((b) => b.guests));
  const children = Math.max(...g.items.map((b) => b.children));
  return { adults, children, text: [adults > 0 && `${adults} ad.`, children > 0 && `${children} enf.`].filter(Boolean).join(" + ") };
}

function Service({ g }: { g: ReservationGroup }) {
  const main = groupMainItem(g);
  const others = g.items.filter((b) => b !== main);
  return (
    <>
      <p className="text-gray-900 dark:text-white line-clamp-2">
        {main.serviceType !== "custom" && (
          <span className={`mr-1.5 inline-block rounded-full px-2 py-0.5 align-middle text-xs font-medium ${serviceTypeBadge[main.serviceType] ?? ""}`}>
            {serviceTypeLabel[main.serviceType] ?? main.serviceType}
          </span>
        )}
        {getServiceName(main)}
      </p>
      {others.length > 0 && (
        <p className="mt-0.5 text-xs text-gray-500 dark:text-white/50 line-clamp-1" title={others.map(getServiceName).join(", ")}>
          + {others.map(getServiceName).join(", ")}
        </p>
      )}
    </>
  );
}

export function ReservationTable({
  groups, loading, filtered, onClearFilters, selectedIds, savingIds, onToggleOne, onToggleAll,
  allSelected, someSelected, onRowClick, onStatusChange, onDelete,
}: ReservationTableProps) {
  const selectAllRef = useRef<HTMLInputElement>(null);
  const [limit, setLimit] = useState(PAGE);

  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = someSelected && !allSelected;
  }, [someSelected, allSelected, loading]);

  const box = "bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-2xl";
  const check = "w-4 h-4 accent-primary cursor-pointer";

  if (loading) {
    return (
      <div className={`${box} divide-y divide-gray-100 dark:divide-white/5`} role="status" aria-label="Chargement des réservations">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex items-center gap-6 px-5 py-5">
            <div className="h-4 w-40 rounded bg-gray-200 dark:bg-white/10 animate-pulse" />
            <div className="h-4 flex-1 rounded bg-gray-100 dark:bg-white/5 animate-pulse" />
            <div className="h-7 w-32 rounded-lg bg-gray-200 dark:bg-white/10 animate-pulse" />
          </div>
        ))}
      </div>
    );
  }

  if (groups.length === 0) {
    return (
      <div className={`${box} flex flex-col items-center gap-3 px-6 py-14 text-center`}>
        <CalendarSearch className="h-6 w-6 text-gray-400" />
        <p className="text-sm text-gray-600 dark:text-white/70">
          {filtered ? "Aucune réservation ne correspond à ces filtres." : "Aucune réservation pour le moment."}
        </p>
        {filtered && <Button variant="outline" size="sm" onClick={onClearFilters} className="cursor-pointer">Effacer les filtres</Button>}
      </div>
    );
  }

  const shown = groups.slice(0, limit);

  return (
    <div className="space-y-3">
      {/* Phone: one card per reservation, nothing to scroll sideways */}
      <ul className="space-y-2 md:hidden">
        {shown.map((g) => {
          const b = g.items[0];
          return (
            <li key={g.id} className={`${box} p-4 ${isGroupPast(g) ? "opacity-70" : ""}`}>
              <button onClick={() => onRowClick(g)} className="block w-full text-left cursor-pointer">
                <span className="flex items-start justify-between gap-3">
                  <span className="font-medium text-gray-900 dark:text-white">{b.firstName} {b.lastName}</span>
                  <span className="shrink-0 text-right text-sm font-medium text-gray-900 dark:text-white tabular-nums">
                    {formatMoney(groupTotalAmount(g))} {b.currency ?? "MAD"}
                    <Payment g={g} />
                  </span>
                </span>
                <span className="mt-1 block text-sm text-gray-600 dark:text-white/70">
                  {formatDateCellText(groupMainItem(g))}{people(g).text && ` · ${people(g).text}`}
                </span>
                <span className="mt-1 block text-sm"><Service g={g} /></span>
              </button>
              <div className="mt-3 flex items-center justify-between gap-2">
                <StatusSelect g={g} saving={savingIds.has(g.id)} onChange={(s) => onStatusChange(g, s)} />
                <ChannelBadge channel={groupChannel(g)} />
              </div>
            </li>
          );
        })}
      </ul>

      <div className={`${box} hidden overflow-x-auto md:block`}>
        <table className="w-full min-w-[56rem] text-sm">
          <thead>
            <tr className="border-b border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-transparent text-left text-xs text-gray-500 dark:text-white/50">
              <th className="w-10 px-4 py-3">
                <input ref={selectAllRef} type="checkbox" checked={allSelected} onChange={onToggleAll} aria-label="Tout sélectionner" className={check} />
              </th>
              <th className="px-4 py-3 font-medium">Client</th>
              <th className="px-4 py-3 font-medium">Dates</th>
              <th className="px-4 py-3 font-medium">Prestations</th>
              <th className="px-4 py-3 font-medium">Pers.</th>
              <th className="px-4 py-3 text-right font-medium">Montant</th>
              <th className="px-4 py-3 font-medium">Statut</th>
              <th className="px-2 py-3"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {shown.map((g) => {
              const b = g.items[0];
              const past = isGroupPast(g);
              const name = `${b.firstName} ${b.lastName}`;
              return (
                <tr
                  key={g.id}
                  onClick={() => onRowClick(g)}
                  className={`border-b border-gray-100 last:border-0 dark:border-white/5 hover:bg-gray-50 dark:hover:bg-white/[0.03] transition-colors cursor-pointer ${past ? "opacity-70" : ""}`}
                >
                  <td className="px-4 py-3.5" onClick={(e) => e.stopPropagation()}>
                    <input type="checkbox" checked={selectedIds.has(g.id)} onChange={() => onToggleOne(g.id)} aria-label={`Sélectionner la réservation de ${name}`} className={check} />
                  </td>
                  <td className="max-w-[220px] px-4 py-3.5">
                    <button className="block max-w-full truncate text-left font-medium text-gray-900 dark:text-white hover:underline underline-offset-2 cursor-pointer">{name}</button>
                    <div className="mt-1"><ChannelBadge channel={groupChannel(g)} /></div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-gray-900 dark:text-white">
                    {formatDateCellText(groupMainItem(g))}
                    {past && <span className="block text-xs text-gray-500 dark:text-white/50">Passée</span>}
                  </td>
                  <td className="max-w-[260px] px-4 py-3.5"><Service g={g} /></td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-gray-600 dark:text-white/70">{people(g).text}</td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right font-medium text-gray-900 dark:text-white tabular-nums">
                    {formatMoney(groupTotalAmount(g))} {b.currency ?? "MAD"}
                    <Payment g={g} />
                  </td>
                  <td className="px-4 py-3.5" onClick={(e) => e.stopPropagation()}>
                    <StatusSelect g={g} saving={savingIds.has(g.id)} onChange={(s) => onStatusChange(g, s)} className="w-[208px]" />
                  </td>
                  <td className="px-2 py-3.5" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => onDelete(g)}
                      aria-label={`Supprimer la réservation de ${name}`}
                      title="Supprimer"
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {groups.length > limit && (
        <div className="text-center">
          <Button variant="outline" onClick={() => setLimit((n) => n + PAGE)} className="cursor-pointer">
            Afficher plus ({groups.length - limit})
          </Button>
        </div>
      )}
    </div>
  );
}
