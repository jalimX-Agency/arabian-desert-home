"use client";

import { useState } from "react";
import { BedDouble, Loader2, Lock, Unlock, RotateCcw, Tag } from "lucide-react";
import { DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { parseISODay } from "@/lib/tent-stay";
import type { Cell, Row } from "./types";

/** Price, capacity and closure of the selected items over a date range. */
export function EditPanel({
  rows, fromDay, toDay, firstCell, booked, onSaved,
}: {
  rows: Row[];
  fromDay: string;
  toDay: string;
  firstCell: Cell;
  booked: boolean;
  onSaved: () => void;
}) {
  const [start, setStart] = useState(fromDay);
  const [end, setEnd] = useState(toDay);
  const [price, setPrice] = useState(String(firstCell.price));
  const [priceLabel, setPriceLabel] = useState(firstCell.season ?? "");
  const [closeLabel, setCloseLabel] = useState("");
  const [units, setUnits] = useState(String(firstCell.capacity ?? ""));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  const currencies = [...new Set(rows.map((r) => r.currency))];
  const dayCount = Math.round((parseISODay(end)!.getTime() - parseISODay(start)!.getTime()) / 86_400_000) + 1;
  const allTents = rows.every((r) => r.type === "suite");
  const mostTaken = Math.max(0, ...rows.flatMap((r) => r.cells.map((c) => c.taken)));

  async function send(action: "price" | "reset" | "close" | "open" | "capacity" | "capacityReset") {
    setError("");
    if (end < start) return setError("La date de fin est avant la date de début.");
    if (action === "price" && !(Number(price) > 0)) return setError("Indiquez un prix.");
    if (action === "capacity" && !(units !== "" && Number(units) >= 0)) return setError("Indiquez le nombre de tentes (0 ou plus).");
    setBusy(action);
    try {
      const res = await fetch("/api/admin/calendar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          from: start,
          to: end,
          targets: rows.map((r) => ({ type: r.type, id: r.id })),
          price: Number(price),
          units: Number(units),
          label: action === "close" ? closeLabel : priceLabel,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "L'enregistrement a échoué.");
        return;
      }
      onSaved();
    } catch {
      setError("Erreur réseau.");
    } finally {
      setBusy(null);
    }
  }

  const btn = "inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors disabled:opacity-50 cursor-pointer";
  const spin = (k: string, icon: React.ReactNode) => (busy === k ? <Loader2 className="w-4 h-4 animate-spin" /> : icon);

  return (
    <div className="space-y-5">
      <DialogHeader>
        <DialogTitle>{rows.length === 1 ? rows[0].name : `${rows.length} éléments`}</DialogTitle>
        <DialogDescription>
          {dayCount} jour{dayCount > 1 ? "s" : ""}{rows.length > 1 ? ` · ${rows.map((r) => r.name).join(", ")}` : ""}
        </DialogDescription>
      </DialogHeader>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label className="text-xs text-gray-400 mb-1 block">Du</Label>
          <Input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
        </div>
        <div>
          <Label className="text-xs text-gray-400 mb-1 block">Au (inclus)</Label>
          <Input type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} />
        </div>
      </div>

      <section className="space-y-3 rounded-xl border border-gray-200 dark:border-white/10 p-3.5">
        <h3 className="text-xs font-semibold uppercase tracking-widest text-gray-500">Prix</h3>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label className="text-xs text-gray-400 mb-1 block">Prix {currencies.length === 1 ? `(${currencies[0]})` : ""}{rows[0]?.type === "suite" ? " / nuit" : " / pers."}</Label>
            <Input type="number" min={1} value={price} onChange={(e) => setPrice(e.target.value)} />
          </div>
          <div>
            <Label className="text-xs text-gray-400 mb-1 block">Nom du tarif (facultatif)</Label>
            <Input value={priceLabel} onChange={(e) => setPriceLabel(e.target.value)} placeholder="Haute saison, Noël…" />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => send("price")} disabled={!!busy} className={`${btn} bg-primary hover:bg-primary/90 text-primary-foreground`}>
            {spin("price", <Tag className="w-4 h-4" />)} Appliquer ce prix
          </button>
          <button onClick={() => send("reset")} disabled={!!busy} className={`${btn} border border-gray-200 dark:border-white/10 hover:bg-gray-50 dark:hover:bg-white/5`}>
            {spin("reset", <RotateCcw className="w-4 h-4" />)} Prix de base
          </button>
        </div>
      </section>

      {allTents && (
        <section className="space-y-3 rounded-xl border border-gray-200 dark:border-white/10 p-3.5">
          <h3 className="text-xs font-semibold uppercase tracking-widest text-gray-500">Capacité (nombre de tentes)</h3>
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-40">
              <Label className="text-xs text-gray-400 mb-1 block">Tentes disponibles</Label>
              <Input type="number" min={0} max={50} value={units} onChange={(e) => setUnits(e.target.value)} />
            </div>
            <button onClick={() => send("capacity")} disabled={!!busy} className={`${btn} bg-blue-600 hover:bg-blue-500 text-white`}>
              {spin("capacity", <BedDouble className="w-4 h-4" />)} Appliquer cette capacité
            </button>
            <button onClick={() => send("capacityReset")} disabled={!!busy} className={`${btn} border border-gray-200 dark:border-white/10 hover:bg-gray-50 dark:hover:bg-white/5`}>
              {spin("capacityReset", <RotateCcw className="w-4 h-4" />)} Capacité de base
            </button>
          </div>
          <p className="text-xs text-gray-500">
            {rows.length === 1 ? `Capacité de base : ${rows[0].units} tente${(rows[0].units ?? 0) > 1 ? "s" : ""}. ` : ""}
            0 = plus aucune tente de ce type à vendre sur ces dates.
            {units !== "" && Number(units) < mostTaken ? ` ⚠ Jusqu'à ${mostTaken} tente(s) déjà réservée(s) sur ces dates : réduire la capacité n'annule pas ces réservations.` : ""}
          </p>
        </section>
      )}

      <section className="space-y-3 rounded-xl border border-gray-200 dark:border-white/10 p-3.5">
        <h3 className="text-xs font-semibold uppercase tracking-widest text-gray-500">Fermeture</h3>
        <div>
          <Label className="text-xs text-gray-400 mb-1 block">Motif (facultatif)</Label>
          <Input value={closeLabel} onChange={(e) => setCloseLabel(e.target.value)} placeholder="Travaux, complet, privatisation…" />
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => send("close")} disabled={!!busy} className={`${btn} bg-red-600 hover:bg-red-500 text-white`}>
            {spin("close", <Lock className="w-4 h-4" />)} Fermer ces dates
          </button>
          <button onClick={() => send("open")} disabled={!!busy} className={`${btn} border border-green-300 dark:border-green-500/40 text-green-700 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-500/10`}>
            {spin("open", <Unlock className="w-4 h-4" />)} Ouvrir ces dates
          </button>
        </div>
      </section>

      {booked && (
        <p className="text-xs text-amber-700 dark:text-amber-400">
          Des réservations existent déjà sur ces dates : un nouveau prix ne les change pas, et une fermeture ne les annule pas.
        </p>
      )}
      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  );
}
