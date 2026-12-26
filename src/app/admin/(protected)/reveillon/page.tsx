"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { statusColors, statusLabel } from "../reservations/_lib/reservation-utils";
import { PageHeader } from "@/components/admin/PageHeader";
import { formatMoney } from "@/lib/money";

interface Row {
  id: string;
  reservationId: string;
  kind: "soiree" | "tent";
  tent: string | null;
  name: string;
  phone: string;
  adults: number;
  children: number;
  quantity: number;
  status: string;
  amount: number;
  currency: string;
  createdAt: string;
}
interface Data {
  settings: { seats: number; soireeOpen: boolean };
  maxSeats: number;
  tents: { suiteId: string; name: string; left: number; priceEur: number }[];
  rows: Row[];
}

const card = "bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-2xl p-5 sm:p-6";
const people = (rows: Row[]) => rows.reduce((n, r) => n + r.adults + r.children, 0);

/** Control room of the New Year's Eve: soirée seats, sales switch, tents and who booked. */
export default function ReveillonAdminPage() {
  const [data, setData] = useState<Data | null>(null);
  const [seats, setSeats] = useState("");
  const [open, setOpen] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  function show(d: Data) {
    setData(d);
    setSeats(String(d.settings.seats));
    setOpen(d.settings.soireeOpen);
  }

  useEffect(() => {
    fetch("/api/admin/reveillon")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(show)
      .catch(() => setMessage({ ok: false, text: "Impossible de charger le réveillon. Rechargez la page." }));
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    const res = await fetch("/api/admin/reveillon", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seats: Number(seats), soireeOpen: open }),
    }).catch(() => null);
    setSaving(false);
    if (res?.ok) {
      show(await res.json());
      setMessage({ ok: true, text: "Enregistré. Le site est à jour d'ici une à deux minutes." });
    } else {
      const err = await res?.json().catch(() => null);
      setMessage({ ok: false, text: err?.error ?? "L'enregistrement a échoué." });
    }
  }

  if (!data) {
    return (
      <div className="p-4 sm:p-6 lg:p-8">
        <p className={`text-sm ${message ? "text-red-500" : "text-gray-400"}`} role="status">{message?.text ?? "Chargement…"}</p>
      </div>
    );
  }

  const soiree = data.rows.filter((r) => r.kind === "soiree");
  const tents = data.rows.filter((r) => r.kind === "tent");
  const taken = people(soiree);
  const confirmed = people(soiree.filter((r) => r.status === "confirmed"));
  const left = data.settings.seats - taken;

  const stats = [
    { label: "Places au total", value: data.settings.seats },
    { label: "Confirmées", value: confirmed },
    { label: "Non confirmées", value: taken - confirmed, hint: "En attente ou paiement non reçu" },
    { label: left < 0 ? "En trop" : "Restantes", value: Math.abs(left), hint: data.settings.soireeOpen ? undefined : "Vente fermée" },
  ];

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      <PageHeader title="Réveillon 31 décembre" description="Places de la soirée, vente en ligne et réservations de la nuit." />

      <dl className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {stats.map((s) => (
          <div key={s.label} className={card}>
            <dt className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-widest">{s.label}</dt>
            <dd className="text-3xl font-semibold tabular-nums mt-2 text-gray-900 dark:text-white">{s.value}</dd>
            {s.hint && <dd className="text-xs text-gray-400 mt-1">{s.hint}</dd>}
          </div>
        ))}
      </dl>

      <form onSubmit={save} className={`${card} space-y-5`}>
        <div>
          <label htmlFor="seats" className="block text-sm font-semibold text-gray-900 dark:text-white mb-1.5">Places pour la soirée seule</label>
          <input
            id="seats" type="number" inputMode="numeric" min={0} max={data.maxSeats} step={1} required
            value={seats} onChange={(e) => setSeats(e.target.value)}
            className="w-32 bg-gray-50 dark:bg-white/5 border border-gray-300 dark:border-white/10 rounded-lg px-3 py-2.5 text-base tabular-nums focus:outline-none focus:border-amber-500"
          />
          <p className="text-xs text-gray-400 mt-1.5">Les personnes qui dorment sous la tente ne sont pas comptées dans ces places.</p>
        </div>
        <label className="flex items-start gap-3 cursor-pointer">
          <input type="checkbox" checked={open} onChange={(e) => setOpen(e.target.checked)} className="mt-0.5 h-5 w-5 accent-primary" />
          <span>
            <span className="block text-sm font-medium text-gray-900 dark:text-white">Vente de la soirée ouverte</span>
            <span className="block text-xs text-gray-400">Décochez pour afficher « complet » sur le site.</span>
          </span>
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={saving} className="min-h-11 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold px-6 rounded-lg text-sm transition-colors cursor-pointer disabled:opacity-50">
            {saving ? "Enregistrement…" : "Enregistrer"}
          </button>
          {message && <p role="status" className={`text-sm ${message.ok ? "text-green-600 dark:text-green-400" : "text-red-500"}`}>{message.text}</p>}
        </div>
      </form>

      <section className={card}>
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
          <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Tentes pour la nuit du 31</h2>
          <Link href="/admin/tarifs-saisonniers" className="text-sm text-amber-600 dark:text-amber-400 hover:underline">Prix et nombre de tentes →</Link>
        </div>
        <ul className="divide-y divide-gray-100 dark:divide-white/10">
          {data.tents.map((t) => (
            <li key={t.suiteId} className="flex flex-wrap justify-between gap-2 py-2.5 text-sm">
              <span>{t.name}</span>
              <span className="text-gray-500 dark:text-gray-400 tabular-nums">{formatMoney(t.priceEur)} € · {t.left > 0 ? `${t.left} libre${t.left > 1 ? "s" : ""}` : "complet"}</span>
            </li>
          ))}
        </ul>
      </section>

      <List title={`Soirée seule (${taken} pers.)`} rows={soiree} empty="Aucune réservation de soirée pour le moment." />
      <List title={`Sous la tente (${people(tents)} pers.)`} rows={tents} empty="Aucune tente réservée pour cette nuit." />
    </div>
  );
}

function List({ title, rows, empty }: { title: string; rows: Row[]; empty: string }) {
  return (
    <section className={card}>
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
        <h2 className="text-sm font-semibold text-gray-900 dark:text-white">{title}</h2>
        <Link href="/admin/reservations" className="text-sm text-amber-600 dark:text-amber-400 hover:underline">Gérer les réservations →</Link>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-gray-400">{empty}</p>
      ) : (
        <ul className="divide-y divide-gray-100 dark:divide-white/10">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-sm">
              <div className="min-w-0 flex-1 basis-48">
                <Link href={`/admin/reservations?id=${r.reservationId}`} className="font-medium text-gray-900 dark:text-white break-words hover:underline underline-offset-2">{r.name}</Link>
                <p className="text-xs text-gray-400">
                  {r.phone && <a href={`tel:${r.phone}`} className="hover:underline">{r.phone}</a>}
                  {r.tent && ` · ${r.quantity > 1 ? `${r.quantity} × ` : ""}${r.tent}`}
                </p>
              </div>
              <span className="tabular-nums">{r.adults} ad.{r.children > 0 && ` + ${r.children} enf.`}</span>
              <span className="tabular-nums text-gray-500 dark:text-gray-400">{formatMoney(r.amount)} {r.currency === "EUR" ? "€" : r.currency}</span>
              <span className={`text-xs px-2.5 py-1 rounded-full border ${statusColors[r.status] ?? ""}`}>{statusLabel[r.status] ?? r.status}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
