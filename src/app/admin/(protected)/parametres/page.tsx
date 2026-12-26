"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { bankWarnings } from "@/lib/bank-checks";
import { settingsCard, settingsInput, settingsLabel } from "./ui";

type Bank = { holder: string; bank: string; iban: string; rib: string; swift: string; note: string };
type Key = Exclude<keyof Bank, "note">;

const FIELDS: { key: Key; label: string; placeholder?: string; wide?: boolean; mono?: boolean }[] = [
  { key: "holder", label: "Titulaire du compte" },
  { key: "bank", label: "Banque" },
  { key: "rib", label: "RIB", placeholder: "24 chiffres", wide: true, mono: true },
  { key: "iban", label: "IBAN", placeholder: "MA64 …", wide: true, mono: true },
  { key: "swift", label: "Code SWIFT / BIC", placeholder: "8 ou 11 caractères", mono: true },
];

/** The bank account shown to a guest asked for an advance, with what the guest sees. */
export default function DepositSettingsPage() {
  const [saved, setSaved] = useState<Bank | null>(null);
  const [bank, setBank] = useState<Bank | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setFailed(false);
    const res = await fetch("/api/admin/settings/bank").catch(() => null);
    if (!res?.ok) return setFailed(true);
    const b: Bank = await res.json();
    setSaved(b);
    setBank(b);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const dirty = JSON.stringify(bank) !== JSON.stringify(saved);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    const res = await fetch("/api/admin/settings/bank", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(bank),
    }).catch(() => null);
    setSaving(false);
    if (!res?.ok) return setError(res ? "L'enregistrement a échoué." : "Erreur réseau : vérifiez votre connexion et réessayez.");
    const b: Bank = await res.json();
    setSaved(b);
    setBank(b);
    toast.success("Coordonnées bancaires enregistrées.");
  }

  if (!bank || !saved) {
    return (
      <div className={`${settingsCard} text-sm text-gray-500`} role="status">
        {failed ? <>Le chargement a échoué. <Button variant="outline" size="sm" onClick={() => void load()} className="ml-2 cursor-pointer">Réessayer</Button></> : "Chargement…"}
      </div>
    );
  }

  const warnings: Partial<Record<Key, string>> = bankWarnings(bank);
  const usable = !!(saved.iban || saved.rib);

  return (
    <div className="space-y-6">
      {!usable && (
        <p className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          Sans IBAN ni RIB, un client à qui vous demandez un acompte ne sait pas où payer.
        </p>
      )}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <form onSubmit={save} className={settingsCard}>
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">Compte bancaire pour les acomptes</h2>
          <p className="mt-1 mb-6 text-sm text-gray-500 dark:text-gray-400">Le client le voit sur sa page de réservation dès que vous passez sa demande en « Acompte attendu ».</p>
          <div className="grid gap-5 sm:grid-cols-2">
            {FIELDS.map((f) => (
              <div key={f.key} className={f.wide ? "sm:col-span-2" : ""}>
                <label htmlFor={f.key} className={settingsLabel}>{f.label}</label>
                <input
                  id={f.key} value={bank[f.key]} placeholder={f.placeholder} maxLength={120} autoComplete="off" spellCheck={false}
                  aria-describedby={warnings[f.key] ? `${f.key}-warning` : undefined}
                  onChange={(e) => setBank({ ...bank, [f.key]: e.target.value })}
                  className={`${settingsInput} ${f.mono ? "font-mono" : ""}`}
                />
                {warnings[f.key] && <p id={`${f.key}-warning`} className="mt-1.5 text-sm text-amber-800 dark:text-amber-300">{warnings[f.key]}</p>}
              </div>
            ))}
            <div className="sm:col-span-2">
              <label htmlFor="note" className={settingsLabel}>Message au client (facultatif)</label>
              <textarea
                id="note" value={bank.note} rows={3} maxLength={500}
                placeholder="Ex. Merci d'indiquer la référence de réservation dans le motif du virement."
                onChange={(e) => setBank({ ...bank, note: e.target.value })}
                className={`${settingsInput} h-auto resize-y py-2.5`}
              />
            </div>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-gray-100 dark:border-gray-800 pt-5">
            <Button type="submit" disabled={saving || !dirty} className="min-h-11 cursor-pointer">
              {saving && <Loader2 className="h-4 w-4 animate-spin" />} Enregistrer
            </Button>
            {dirty && <Button type="button" variant="outline" disabled={saving} onClick={() => { setBank(saved); setError(""); }} className="min-h-11 cursor-pointer">Annuler</Button>}
            {error ? <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>
              : dirty && <p className="text-sm text-gray-500 dark:text-gray-400">Modifications non enregistrées.</p>}
          </div>
        </form>

        <aside className={settingsCard}>
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">Ce que voit le client</h2>
          {bank.iban || bank.rib ? (
            <dl className="mt-4 divide-y divide-gray-100 dark:divide-gray-800 text-sm">
              {(["holder", "bank", "iban", "rib", "swift"] as Key[]).filter((k) => bank[k]).map((k) => {
                const f = FIELDS.find((x) => x.key === k)!;
                return (
                  <div key={k} className="py-2.5">
                    <dt className="text-xs text-gray-500 dark:text-gray-400">{f.label}</dt>
                    <dd className={`mt-0.5 break-all text-gray-900 dark:text-gray-100 ${f.mono ? "font-mono" : ""}`}>{bank[k]}</dd>
                  </div>
                );
              })}
              <div className="py-2.5">
                <dt className="text-xs text-gray-500 dark:text-gray-400">Référence</dt>
                <dd className="mt-0.5 text-gray-500 dark:text-gray-400">Celle de sa réservation, ajoutée automatiquement</dd>
              </div>
            </dl>
          ) : <p className="mt-3 text-sm text-gray-500 dark:text-gray-400">Aucune coordonnée tant que l&apos;IBAN et le RIB sont vides.</p>}
          {bank.note && <p className="mt-3 whitespace-pre-line text-sm text-gray-600 dark:text-gray-300">{bank.note}</p>}
        </aside>
      </div>
    </div>
  );
}
