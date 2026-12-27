"use client";

import { Search, Table2, CalendarDays, Download, Plus, ChevronDown, Loader2, FileText, FileSpreadsheet } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import {
  statusOptions,
  statusLabel,
  confirmedFilterLabel,
  serviceTypeOptions,
  serviceTypeLabel,
  CHANNELS,
  channelLabel,
  type SortMode,
  type TimeFilter,
  timeFilterOptions,
} from "../_lib/reservation-utils";

const SORT_MODE_LABEL: Record<SortMode, string> = {
  checkin: "Tri : date d'arrivée",
  reservationDate: "Tri : plus récentes",
  range: "Entre deux dates…",
};

const TIME_FILTER_LABEL: Record<TimeFilter, string> = {
  all: "Toutes les dates",
  upcoming: "À venir",
  past: "Passées",
};

interface ReservationToolbarProps {
  search: string;
  onSearchChange: (v: string) => void;
  statusFilter: string;
  onStatusFilterChange: (v: string) => void;
  serviceFilter: string;
  onServiceFilterChange: (v: string) => void;
  channelFilter: string;
  onChannelFilterChange: (v: string) => void;
  timeFilter: TimeFilter;
  onTimeFilterChange: (v: TimeFilter) => void;
  sortMode: SortMode;
  onSortModeChange: (v: SortMode) => void;
  dateFrom: string;
  onDateFromChange: (v: string) => void;
  dateTo: string;
  onDateToChange: (v: string) => void;
}

export function ReservationToolbar({
  search,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  serviceFilter,
  onServiceFilterChange,
  channelFilter,
  onChannelFilterChange,
  timeFilter,
  onTimeFilterChange,
  sortMode,
  onSortModeChange,
  dateFrom,
  onDateFromChange,
  dateTo,
  onDateToChange,
}: ReservationToolbarProps) {
  return (
    <div className="grid grid-cols-2 gap-2 md:flex md:flex-wrap md:items-center">
        <div className="relative col-span-2">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Nom, email, téléphone, réf."
            aria-label="Rechercher une réservation"
            className="w-full pl-8 pr-3 h-9 rounded-lg text-sm bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-amber-500/40 md:w-60"
          />
        </div>

        <Select value={statusFilter} onValueChange={onStatusFilterChange}>
          <SelectTrigger size="sm" className="text-xs w-full md:w-52 bg-white dark:bg-white/5">
            <SelectValue placeholder="Statut" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous les statuts</SelectItem>
            {statusOptions.flatMap((s) => [
              <SelectItem key={s} value={s}>{s === "confirmed" ? "Confirmée (toutes)" : statusLabel[s] ?? s}</SelectItem>,
              ...(s === "confirmed" ? Object.entries(confirmedFilterLabel).map(([k, label]) => <SelectItem key={k} value={k}>{label}</SelectItem>) : []),
            ])}
          </SelectContent>
        </Select>

        <Select value={serviceFilter} onValueChange={onServiceFilterChange}>
          <SelectTrigger size="sm" className="text-xs w-full md:w-36 bg-white dark:bg-white/5">
            <SelectValue placeholder="Service" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous les services</SelectItem>
            {serviceTypeOptions.map((s) => (
              <SelectItem key={s} value={s}>{serviceTypeLabel[s] ?? s}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={channelFilter} onValueChange={onChannelFilterChange}>
          <SelectTrigger size="sm" className="text-xs w-full md:w-36 bg-white dark:bg-white/5">
            <SelectValue placeholder="Canal" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous les canaux</SelectItem>
            {CHANNELS.map((c) => (
              <SelectItem key={c} value={c}>{channelLabel[c]}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={timeFilter} onValueChange={(v) => onTimeFilterChange(v as TimeFilter)}>
          <SelectTrigger size="sm" className="text-xs w-full md:w-36 bg-white dark:bg-white/5">
            <SelectValue placeholder="Échéance" />
          </SelectTrigger>
          <SelectContent>
            {timeFilterOptions.map((f) => (
              <SelectItem key={f} value={f}>{TIME_FILTER_LABEL[f]}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={sortMode} onValueChange={(v) => onSortModeChange(v as SortMode)}>
          <SelectTrigger size="sm" className="text-xs w-full md:w-44 bg-white dark:bg-white/5">
            <SelectValue placeholder="Trier par" />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(SORT_MODE_LABEL) as SortMode[]).map((m) => (
              <SelectItem key={m} value={m}>{SORT_MODE_LABEL[m]}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        {sortMode === "range" && (
          <div className="col-span-2 flex items-center gap-1.5 text-xs text-gray-400">
            <input
              type="date"
              value={dateFrom}
              aria-label="Du"
              onChange={(e) => onDateFromChange(e.target.value)}
              className="px-2 py-1.5 rounded-lg text-xs bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/40"
            />
            <span>→</span>
            <input
              type="date"
              value={dateTo}
              aria-label="Au"
              onChange={(e) => onDateToChange(e.target.value)}
              className="px-2 py-1.5 rounded-lg text-xs bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/40"
            />
          </div>
        )}
    </div>
  );
}

interface ReservationActionsProps {
  view: "table" | "calendar";
  onViewChange: (v: "table" | "calendar") => void;
  selectedCount: number;
  onExportSelected: () => void;
  onExportAllFiltered: () => void;
  onExportSelectedPdf: () => void;
  onExportAllFilteredPdf: () => void;
  exportingPdf: boolean;
  onNewReservation: () => void;
}

/** Buttons of the page header: list / calendar, export, new reservation. */
export function ReservationActions({
  view,
  onViewChange,
  selectedCount,
  onExportSelected,
  onExportAllFiltered,
  onExportSelectedPdf,
  onExportAllFilteredPdf,
  exportingPdf,
  onNewReservation,
}: ReservationActionsProps) {
  return (
    <>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-gray-100 dark:bg-white/5">
            <button
              onClick={() => onViewChange("table")}
              aria-pressed={view === "table"}
              className={`flex items-center gap-1.5 px-3 h-7 rounded-md text-sm transition-colors cursor-pointer ${
                view === "table"
                  ? "bg-white dark:bg-white/10 text-gray-900 dark:text-white shadow-sm"
                  : "text-gray-500 dark:text-white/40 hover:text-gray-900 dark:hover:text-white"
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              Liste
            </button>
            <button
              onClick={() => onViewChange("calendar")}
              aria-pressed={view === "calendar"}
              className={`flex items-center gap-1.5 px-3 h-7 rounded-md text-sm transition-colors cursor-pointer ${
                view === "calendar"
                  ? "bg-white dark:bg-white/10 text-gray-900 dark:text-white shadow-sm"
                  : "text-gray-500 dark:text-white/40 hover:text-gray-900 dark:hover:text-white"
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              Calendrier
            </button>
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" disabled={exportingPdf} className="cursor-pointer">
                {exportingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                {exportingPdf ? "Génération du PDF…" : "Exporter"}
                <ChevronDown className="w-3 h-3" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-[230px]">
              <DropdownMenuLabel className="text-xs text-gray-500">CSV</DropdownMenuLabel>
              <DropdownMenuItem onClick={onExportAllFiltered} className="cursor-pointer">
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Tout (filtré)
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onExportSelected} disabled={selectedCount === 0} className="cursor-pointer">
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Sélection{selectedCount > 0 ? ` (${selectedCount})` : ""}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-xs text-gray-500">PDF (tableau paysage)</DropdownMenuLabel>
              <DropdownMenuItem onClick={onExportAllFilteredPdf} disabled={exportingPdf} className="cursor-pointer">
                <FileText className="w-3.5 h-3.5" />
                Tout (filtré)
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onExportSelectedPdf} disabled={selectedCount === 0 || exportingPdf} className="cursor-pointer">
                <FileText className="w-3.5 h-3.5" />
                Sélection{selectedCount > 0 ? ` (${selectedCount})` : ""}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Button onClick={onNewReservation} className="cursor-pointer">
            <Plus className="w-3.5 h-3.5" />
            Nouvelle réservation
          </Button>
    </>
  );
}
