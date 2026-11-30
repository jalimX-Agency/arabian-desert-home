"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/admin/MoneyInput";
import { formatMoney, roundMoney, sumMoney } from "@/lib/money";
import type { PayoutRow } from "@/lib/booking-payouts";

const shortDay = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const monthLabel = (m: string) => format(new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1), "MMMM yyyy", { locale: fr });
const shiftMonth = (m: string, by: number) => format(new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + by, 1), "yyyy-MM");

/** "1 200 EUR + 3 000 MAD": currencies are never added together. */
function totals(rows: PayoutRow[], pick: (r: PayoutRow) => number | null): string {
  const currencies = [...new Set(rows.map((r) => r.currency))];
  if (currencies.length === 0) return "0";
  return currencies
    .map((c) => `${formatMoney(sumMoney(rows.filter((r) => r.currency === c).map((r) => pick(r) ?? 0)))} ${c}`)
    .join(" + ");
}

/**
 * Monthly reconciliation of Booking.com payouts: for the stays that ended in the month,
 * what guests paid, what Booking keeps, what it must wire, and whether the money arrived.
 */
export function BookingPayouts() {
  const [data, setData] = useState<{ rows: PayoutRow[]; rate: number | null } | null>(null);
  const [month, setMonth] = useState(() => format(new Date(), "yyyy-MM"));
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [receivedOn, setReceivedOn] = useState(() => format(new Date(), "yyyy-MM-dd"));
  const [rateText, setRateText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/booking-payouts");
    if (!res.ok) return setError("Impossible de charger les versements.");
    const next = await res.json();
    setData(next);
    setRateText(next.rate ? String(next.rate).replace(".", ",") : "");
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function patch(body: object): Promise<boolean> {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/admin/booking-payouts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) setError((await res.json().catch(() => ({}))).error ?? "L'enregistrement a échoué.");
    await load();
    setBusy(false);
    return res.ok;
  }

  const rows = useMemo(() => data?.rows.filter((r) => r.departure.startsWith(month)) ?? [], [data, month]);
  const overdue = useMemo(() => data?.rows.filter((r) => r.departure.slice(0, 7) < month && !r.receivedAt) ?? [], [data, month]);
  const pending = rows.filter((r) => !r.receivedAt);
  const chosen = rows.filter((r) => selected.has(r.id));
  const withoutCommission = pending.filter((r) => r.commission === null);
  const rate = data?.rate ?? null;

  function toggle(ids: string[], on: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
      return next;
    });
  }

  function changeMonth(next: string) {
    setMonth(next);
    setSelected(new Set());
    setError(null);
  }

  /** Fills the missing commissions of the month with the default percentage. */
  async function applyRate() {
    if (!rate) return;
    for (const r of withoutCommission) {
      if (!(await patch({ id: r.id, commission: roundMoney((r.gross * rate) / 100) }))) break;
    }
  }

  async function markReceived() {
    if (await patch({ ids: chosen.map((r) => r.id), received: receivedOn })) setSelected(new Set());
  }

  const card = "bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-2xl p-4";

  return (
    <div>
      <h2 className="text-sm font-semibold text-gray-900 dark:text-white mb-1">Versements Booking</h2>
      <p className="text-sm text-gray-400 mb-6">
        Les séjours terminés dans le mois : ce que le client a payé, la commission, le net que Booking doit virer. Comparez avec le relevé Booking. Pour la commission, recopiez « Commission estimée » depuis la page de la réservation sur Booking : elle ne porte pas sur la taxe de séjour, le pourcentage ci-dessous n’est qu’une approximation.
      </p>

      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => changeMonth(shiftMonth(month, -1))} aria-label="Mois précédent" className="cursor-pointer">
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <p className="text-sm font-medium capitalize w-36 text-center text-gray-900 dark:text-white">{monthLabel(month)}</p>
          <Button variant="outline" size="sm" onClick={() => changeMonth(shiftMonth(month, 1))} aria-label="Mois suivant" className="cursor-pointer">
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
        <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-white/50">
          <label htmlFor="rate">Commission habituelle (%)</label>
          <Input id="rate" value={rateText} onChange={(e) => setRateText(e.target.value)} inputMode="decimal" className="h-8 w-20" placeholder="ex. 15" />
          <Button variant="outline" size="sm" disabled={busy} onClick={() => patch({ rate: Number(rateText.replace(",", ".")) })} className="cursor-pointer text-xs">
            Enregistrer
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        {[
          ["Payé par les clients", totals(rows, (r) => r.gross)],
          ["Commission Booking", totals(rows, (r) => r.commission)],
          ["Net encore attendu", totals(pending, (r) => r.net)],
          ["Net reçu", totals(rows.filter((r) => r.receivedAt), (r) => r.net)],
        ].map(([label, value]) => (
          <div key={label} className={card}>
            <p className="text-[10px] uppercase tracking-widest text-gray-400">{label}</p>
            <p className="text-lg font-semibold text-gray-900 dark:text-white mt-1">{value}</p>
          </div>
        ))}
      </div>

      {overdue.length > 0 && (
        <button type="button" onClick={() => changeMonth(overdue[0].departure.slice(0, 7))} className="block text-left text-sm text-amber-700 dark:text-amber-400 underline mb-3 cursor-pointer">
          {overdue.length} réservation{overdue.length > 1 ? "s" : ""} des mois précédents non reçue{overdue.length > 1 ? "s" : ""} — voir {monthLabel(overdue[0].departure.slice(0, 7))}
        </button>
      )}
      {withoutCommission.length > 0 && (
        <p className="text-sm text-amber-700 dark:text-amber-400 mb-3">
          {withoutCommission.length} sans commission : le net attendu est incomplet.{" "}
          {rate && (
            <button type="button" onClick={applyRate} disabled={busy} className="underline cursor-pointer">
              Appliquer {formatMoney(rate)} % à ces réservations
            </button>
          )}
        </p>
      )}
      {error && <p className="text-sm text-red-500 mb-3">{error}</p>}

      <div className={`${card} !p-0 overflow-x-auto`}>
        {!data ? (
          <p className="p-6 text-sm text-gray-400">Chargement…</p>
        ) : rows.length === 0 ? (
          <p className="p-6 text-sm text-gray-400">Aucun séjour Booking.com terminé ce mois-ci.</p>
        ) : (
          <table className="w-full text-sm min-w-[760px]">
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-widest text-gray-400 border-b border-gray-200 dark:border-white/10">
                <th className="p-3 w-8">
                  <input
                    type="checkbox"
                    aria-label="Tout sélectionner"
                    checked={pending.length > 0 && pending.every((r) => selected.has(r.id))}
                    onChange={(e) => toggle(pending.map((r) => r.id), e.target.checked)}
                  />
                </th>
                <th className="p-3">Client</th>
                <th className="p-3">Séjour</th>
                <th className="p-3 text-right">Payé</th>
                <th className="p-3">Commission</th>
                <th className="p-3 text-right">Net attendu</th>
                <th className="p-3">Versement</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-white/10 text-gray-700 dark:text-white/80">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="p-3">
                    {!r.receivedAt && (
                      <input type="checkbox" aria-label={`Sélectionner ${r.guest}`} checked={selected.has(r.id)} onChange={(e) => toggle([r.id], e.target.checked)} />
                    )}
                  </td>
                  <td className="p-3">
                    <p className="font-medium text-gray-900 dark:text-white">{r.guest}</p>
                    <p className="text-[11px] text-gray-400 font-mono">{r.reference}</p>
                    {!r.confirmed && <p className="text-[11px] text-amber-600">Non confirmée</p>}
                    {!r.guestPaymentRecorded && <p className="text-[11px] text-red-500">Paiement du client non enregistré</p>}
                  </td>
                  <td className="p-3 whitespace-nowrap">{shortDay(r.arrival)} → {shortDay(r.departure)}</td>
                  <td className="p-3 text-right whitespace-nowrap">{formatMoney(r.gross)} {r.currency}</td>
                  <td className="p-3">
                    <CommissionCell row={r} onSave={(value) => patch({ id: r.id, commission: value })} />
                  </td>
                  <td className="p-3 text-right whitespace-nowrap font-medium">{r.net === null ? "—" : `${formatMoney(r.net)} ${r.currency}`}</td>
                  <td className="p-3 whitespace-nowrap">
                    {r.receivedAt ? (
                      <span className="text-green-700 dark:text-green-400">
                        Reçu le {shortDay(r.receivedAt)}{" "}
                        <button type="button" disabled={busy} onClick={() => patch({ ids: [r.id], received: null })} className="text-[11px] text-gray-400 underline cursor-pointer">
                          annuler
                        </button>
                      </span>
                    ) : (
                      <span className="text-gray-400">Attendu</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {chosen.length > 0 && (
        <div className={`${card} mt-4 flex flex-wrap items-center justify-between gap-3`}>
          <p className="text-sm text-gray-700 dark:text-white/80">
            {chosen.length} sélectionnée{chosen.length > 1 ? "s" : ""} · net <strong>{totals(chosen, (r) => r.net)}</strong>
          </p>
          <div className="flex items-center gap-2">
            <Input type="date" value={receivedOn} onChange={(e) => setReceivedOn(e.target.value)} className="h-9 w-40" aria-label="Date du virement" />
            <Button onClick={markReceived} disabled={busy || !receivedOn} className="cursor-pointer">
              {busy && <Loader2 className="w-4 h-4 animate-spin" />} Virement reçu
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Edits one commission in place; saved when the field is left, only if it changed. */
function CommissionCell({ row, onSave }: { row: PayoutRow; onSave: (value: number) => void }) {
  const [value, setValue] = useState(row.commission ?? 0);
  useEffect(() => setValue(row.commission ?? 0), [row.commission]);
  return (
    <div
      onBlur={() => {
        // An untouched empty field stays "not entered"; a typed 0 on an entered one is saved.
        if (value !== (row.commission ?? 0)) onSave(value);
      }}
    >
      <MoneyInput value={value} onChange={setValue} aria-label={`Commission ${row.guest}`} className="h-8 w-24 text-sm" />
    </div>
  );
}
