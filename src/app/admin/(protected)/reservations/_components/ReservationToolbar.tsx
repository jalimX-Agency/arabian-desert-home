"use client";

import { ChevronDown, Download, FileSpreadsheet, FileText, Loader2, Plus, Search, SlidersHorizontal, X } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import {
  CHANNELS, CONFIRMED_PAID, CONFIRMED_UNPAID, TODO,
  channelLabel, confirmedFilterLabel, periodLabel, serviceTypeLabel, serviceTypeOptions, statusLabel, statusOptions,
  type ListFilters, type Period, type SortMode,
} from "../_lib/reservation-utils";

const TABS = [
  { key: "all", label: "Toutes" },
  { key: TODO, label: "À traiter" },
  { key: CONFIRMED_UNPAID, label: "Confirmées sans acompte" },
  { key: CONFIRMED_PAID, label: "Confirmées avec acompte" },
  { key: "cancelled", label: "Annulées" },
];

const SORT_LABEL: Record<SortMode, string> = { reservationDate: "Plus récentes d'abord", checkin: "Date d'arrivée" };

const field = "bg-white dark:bg-white/5";
const dateInput = `h-9 min-w-0 flex-1 rounded-lg border border-gray-200 dark:border-white/10 px-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/40 ${field}`;

interface FiltersProps {
  filters: ListFilters;
  onChange: (patch: Partial<ListFilters>) => void;
}

/** One row of tabs: where each reservation stands, with what the current search and period hold. */
export function ReservationTabs({ filters, onChange, count }: FiltersProps & { count: (status: string) => number }) {
  return (
    <div className="-mx-4 overflow-x-auto border-b border-gray-200 px-4 [scrollbar-width:none] dark:border-white/10 sm:mx-0 sm:px-0">
      <div className="flex gap-5" role="group" aria-label="État des réservations">
        {TABS.map((t) => {
          const on = filters.status === t.key;
          return (
            <button
              key={t.key}
              onClick={() => onChange({ status: t.key })}
              aria-pressed={on}
              className={`-mb-px flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 text-sm transition-colors cursor-pointer ${
                on
                  ? "border-primary font-semibold text-gray-900 dark:text-white"
                  : "border-transparent text-gray-600 hover:text-gray-900 dark:text-white/60 dark:hover:text-white"
              }`}
            >
              {t.label}
              <span className="text-xs font-normal tabular-nums text-gray-500 dark:text-white/50">{count(t.key)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Search and period always in view; what is used less often sits behind "Filtres". */
export function ReservationToolbar({ filters, onChange }: FiltersProps) {
  // A status that has no tab of its own (links from the home page use them).
  const exactStatus = TABS.some((t) => t.key === filters.status) ? "all" : filters.status;
  const active = [exactStatus, filters.service, filters.channel].filter((v) => v !== "all").length;

  return (
    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
      <div className="relative col-span-2 sm:w-80">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
        <input
          type="search"
          value={filters.search}
          onChange={(e) => onChange({ search: e.target.value })}
          placeholder="Nom, email, téléphone, réf."
          aria-label="Rechercher une réservation"
          className={`h-9 w-full rounded-lg border border-gray-200 pl-9 pr-3 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-amber-500/40 dark:border-white/10 dark:text-white ${field}`}
        />
      </div>

      <Select
        value={filters.period}
        // Looking at days: the next arrival first. Back to everything: the latest request first.
        onValueChange={(v) => onChange({ period: v as Period, sort: v === "all" ? "reservationDate" : "checkin" })}
      >
        <SelectTrigger aria-label="Période" className={`w-full sm:w-48 ${field}`}><SelectValue /></SelectTrigger>
        <SelectContent>
          {Object.entries(periodLabel).map(([k, label]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}
        </SelectContent>
      </Select>

      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" className={`cursor-pointer font-normal ${field}`}>
            <SlidersHorizontal className="h-4 w-4" />
            Filtres{active > 0 && ` (${active})`}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-72 space-y-3">
          <Choice label="Statut précis" value={exactStatus} onChange={(status) => onChange({ status })}
            options={[["all", "Tous les statuts"], ...statusOptions.filter((s) => s !== "cancelled").map((s): [string, string] => [s, statusLabel[s]])]} />
          <Choice label="Service" value={filters.service} onChange={(service) => onChange({ service })}
            options={[["all", "Tous les services"], ...serviceTypeOptions.map((s): [string, string] => [s, serviceTypeLabel[s]])]} />
          <Choice label="Canal" value={filters.channel} onChange={(channel) => onChange({ channel })}
            options={[["all", "Tous les canaux"], ...CHANNELS.map((c): [string, string] => [c, channelLabel[c]])]} />
          <Choice label="Trier par" value={filters.sort} onChange={(sort) => onChange({ sort: sort as SortMode })}
            options={Object.entries(SORT_LABEL)} />
        </PopoverContent>
      </Popover>

      {filters.period === "range" && (
        <div className="col-span-2 flex items-center gap-2 text-sm text-gray-500">
          <input type="date" value={filters.from} aria-label="Du" onChange={(e) => onChange({ from: e.target.value })} className={dateInput} />
          <span>au</span>
          <input type="date" value={filters.to} aria-label="Au" onChange={(e) => onChange({ to: e.target.value })} className={dateInput} />
        </div>
      )}
    </div>
  );
}

function Choice({ label, value, onChange, options }: {
  label: string; value: string; onChange: (v: string) => void; options: [string, string][];
}) {
  return (
    <div>
      <p className="mb-1 text-xs text-gray-500 dark:text-white/60">{label}</p>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger aria-label={label} className="w-full"><SelectValue /></SelectTrigger>
        <SelectContent>
          {options.map(([k, text]) => <SelectItem key={k} value={k}>{text}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}

/** The filters hidden behind "Filtres", each removable in one click. */
export function ActiveFilters({ filters, onChange }: FiltersProps) {
  const chips = [
    !TABS.some((t) => t.key === filters.status) && { label: confirmedFilterLabel[filters.status] ?? statusLabel[filters.status] ?? filters.status, clear: { status: "all" } },
    filters.service !== "all" && { label: serviceTypeLabel[filters.service] ?? filters.service, clear: { service: "all" } },
    filters.channel !== "all" && { label: channelLabel[filters.channel] ?? filters.channel, clear: { channel: "all" } },
  ].filter((c) => c !== false);
  return chips.map((c) => (
    <button
      key={c.label}
      onClick={() => onChange(c.clear)}
      aria-label={`Retirer le filtre ${c.label}`}
      className="inline-flex min-h-8 items-center gap-1 rounded-full bg-amber-50 px-3 text-xs font-medium text-amber-800 hover:bg-amber-100 dark:bg-amber-500/10 dark:text-amber-300 cursor-pointer"
    >
      {c.label} <X className="h-3 w-3" />
    </button>
  ));
}

export function ExportMenu({ label, busy, onCsv, onPdf }: { label: string; busy: boolean; onCsv: () => void; onPdf: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" disabled={busy} className="cursor-pointer">
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
          {busy ? "Génération du PDF…" : label}
          <ChevronDown className="h-3 w-3" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={onPdf} className="cursor-pointer"><FileText className="h-3.5 w-3.5" /> PDF à imprimer</DropdownMenuItem>
        <DropdownMenuItem onClick={onCsv} className="cursor-pointer"><FileSpreadsheet className="h-3.5 w-3.5" /> Tableau (CSV)</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function NewReservationButton({ onClick }: { onClick: () => void }) {
  return <Button onClick={onClick} className="cursor-pointer"><Plus className="h-3.5 w-3.5" /> Nouvelle réservation</Button>;
}
