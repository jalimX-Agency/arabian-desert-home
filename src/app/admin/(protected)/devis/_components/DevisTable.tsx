"use client";

import { localDay } from "@/lib/calendar-day";

import { format } from "date-fns";
import { formatMoney } from "@/lib/money";
import { fr } from "date-fns/locale";
import { Loader2, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChannelBadge } from "../../reservations/_components/ChannelBadge";
import {
  devisClientName, devisStatusColors, devisStatusLabel, effectiveStatus, isExpired, type Devis,
} from "../_lib/devis-utils";

interface DevisTableProps {
  rows: Devis[];
  loading: boolean;
  /** True when quotes exist but the filters hide them. */
  filtered: boolean;
  onNew: () => void;
  onClearFilters: () => void;
  onRowClick: (devis: Devis) => void;
}

export function DevisTable({ rows, loading, filtered, onRowClick, onNew, onClearFilters }: DevisTableProps) {
  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-gray-400">
        <Loader2 className="w-5 h-5 animate-spin" />
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center px-6 py-16 text-center text-gray-400 gap-2 rounded-2xl border border-gray-200 dark:border-white/10 bg-white dark:bg-white/[0.02]">
        <FileText className="w-6 h-6" />
        <p className="text-sm text-gray-600 dark:text-white/70">
          {filtered ? "Aucun devis ne correspond à ces filtres." : "Aucun devis pour le moment. Préparez-en un et envoyez-le par email ou WhatsApp."}
        </p>
        {filtered
          ? <Button variant="outline" size="sm" onClick={onClearFilters} className="mt-1 cursor-pointer">Effacer les filtres</Button>
          : <Button size="sm" onClick={onNew} className="mt-1 cursor-pointer">Créer un devis</Button>}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-gray-200 dark:border-white/10 overflow-hidden bg-white dark:bg-white/[0.02]">
      <ul className="divide-y divide-gray-100 dark:divide-white/5 md:hidden">
        {rows.map((d) => {
          const status = effectiveStatus(d);
          return (
            <li key={d.id}>
              <button onClick={() => onRowClick(d)} className="flex w-full items-start justify-between gap-3 px-4 py-3.5 text-left cursor-pointer">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-gray-900 dark:text-white">{devisClientName(d)}</span>
                  {d.title && <span className="block truncate text-xs text-gray-500 dark:text-white/60">{d.title}</span>}
                  <span className={`block text-xs ${isExpired(d) ? "text-red-600 dark:text-red-400" : "text-gray-500 dark:text-white/60"}`}>
                    {`${d.reference} · valable jusqu'au ${format(localDay(d.validUntil), "d MMM yyyy", { locale: fr })}`}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <span className="text-sm font-medium tabular-nums">{formatMoney(d.totalAmount)} {d.currency}</span>
                  <span className={`rounded-full border px-2 py-0.5 text-xs ${devisStatusColors[status]}`}>{devisStatusLabel[status]}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 dark:border-white/10 text-xs text-gray-500 dark:text-white/60">
              <th className="text-left font-medium px-4 py-3">Référence</th>
              <th className="text-left font-medium px-4 py-3">Client</th>
              <th className="text-left font-medium px-4 py-3">Objet</th>
              <th className="text-left font-medium px-4 py-3">Créé le</th>
              <th className="text-left font-medium px-4 py-3">Valable jusqu&apos;au</th>
              <th className="text-center font-medium px-4 py-3">Lignes</th>
              <th className="text-right font-medium px-4 py-3">Montant</th>
              <th className="text-left font-medium px-4 py-3">Statut</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => {
              const status = effectiveStatus(d);
              const expired = isExpired(d);
              return (
                <tr
                  key={d.id}
                  onClick={() => onRowClick(d)}
                  className="border-b border-gray-100 dark:border-white/5 last:border-0 hover:bg-gray-50 dark:hover:bg-white/[0.03] cursor-pointer transition-colors"
                >
                  <td className="px-4 py-3 font-medium text-amber-600 dark:text-amber-400 whitespace-nowrap">{d.reference}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-gray-900 dark:text-white">{devisClientName(d)}</div>
                    <div className="text-xs text-gray-400 flex items-center gap-2">
                      {d.company ? `${d.company} · ` : ""}{d.email}
                      <ChannelBadge channel={d.channel} />
                    </div>
                  </td>
                  <td className="px-4 py-3 text-gray-500 dark:text-white/60 max-w-[220px] truncate">{d.title ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-500 dark:text-white/60 whitespace-nowrap">
                    {format(new Date(d.createdAt), "d MMM yyyy", { locale: fr })}
                  </td>
                  <td className={`px-4 py-3 whitespace-nowrap ${expired ? "text-red-500" : "text-gray-500 dark:text-white/60"}`}>
                    {format(localDay(d.validUntil), "d MMM yyyy", { locale: fr })}
                  </td>
                  <td className="px-4 py-3 text-center text-gray-500 dark:text-white/60">{d.items.length}</td>
                  <td className="px-4 py-3 text-right font-medium whitespace-nowrap">
                    {formatMoney(d.totalAmount)} {d.currency}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-block text-xs px-2.5 py-1 rounded-full border ${devisStatusColors[status]}`}>
                      {devisStatusLabel[status]}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
