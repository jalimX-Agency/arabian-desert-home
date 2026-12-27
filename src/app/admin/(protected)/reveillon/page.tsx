"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { statusColors, statusLabel } from "../reservations/_lib/reservation-utils";
import { toast } from "sonner";
import { CalendarDays, ExternalLink, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { PageHeader } from "@/components/admin/PageHeader";
import { formatMoney } from "@/lib/money";
import { REVEILLON_PATH } from "@/lib/reveillon";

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
  year: number;
  years: number[];
  currentYear: number;
  settings: { onSale: boolean; seats: number; soireeOpen: boolean; priceEur: number };
  saved: boolean;
  maxSeats: number;
  tents: { suiteId: string; name: string; left: number; priceEur: number }[];
  rows: Row[];
  uncounted: { id: string; reservationId: string; name: string; label: string; quantity: number; people: number }[];
}
interface Form { onSale: boolean; soireeOpen: boolean; seats: string; priceEur: string; tents: Record<string, string> }

const card = "bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-5 sm:p-6";
const inputClass = "h-11 w-full bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-lg px-3 text-base sm:text-sm tabular-nums text-gray-900 dark:text-gray-100 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30";
const people = (rows: Row[]) => rows.reduce((n, r) => n + r.adults + r.children, 0);

const formOf = (d: Data): Form => ({
  onSale: d.settings.onSale,
  soireeOpen: d.settings.soireeOpen,
  seats: String(d.settings.seats),
  priceEur: String(d.settings.priceEur),
  tents: Object.fromEntries(d.tents.map((t) => [t.suiteId, String(t.priceEur)])),
});

/** Control room of the New Year's Eve, one edition per year: sale, seats, prices and who booked. */
export default function ReveillonAdminPage() {
  const [data, setData] = useState<Data | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [askSale, setAskSale] = useState(false);
  const [leaveTo, setLeaveTo] = useState<number | null>(null);

  function show(d: Data) {
    setData(d);
    setForm(formOf(d));
    setError("");
  }

  const load = useCallback(async (year?: number) => {
    setLoading(true);
    const res = await fetch(`/api/admin/reveillon${year ? `?year=${year}` : ""}`).catch(() => null);
    if (res?.ok) show(await res.json());
    else if (year) toast.error("Impossible de charger cette année. Réessayez.");
    setLoadFailed(!res?.ok);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const dirty = !!data && !!form && JSON.stringify(form) !== JSON.stringify(formOf(data));
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function save() {
    if (!data || !form) return;
    setSaving(true);
    setError("");
    const res = await fetch("/api/admin/reveillon", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        year: data.year,
        onSale: form.onSale,
        soireeOpen: form.soireeOpen,
        seats: form.seats.trim() === "" ? null : Number(form.seats),
        priceEur: Number(form.priceEur),
        tents: Object.entries(form.tents).map(([suiteId, price]) => ({ suiteId, priceEur: Number(price) })),
      }),
    }).catch(() => null);
    setSaving(false);
    if (res?.ok) {
      show(await res.json());
      toast.success(`Réveillon ${data.year} enregistré. Le site est à jour d'ici quelques minutes.`);
    } else {
      const err = await res?.json().catch(() => null);
      setError(err?.error ?? (res ? "L'enregistrement a échoué." : "Erreur réseau : vérifiez votre connexion et réessayez."));
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!data || !form) return;
    if (form.onSale !== data.settings.onSale) setAskSale(true);
    else void save();
  }

  if (!data || !form) {
    return (
      <div className="p-4 sm:p-6 lg:p-8 space-y-6">
        <PageHeader title="Réveillon" />
        <div className={`${card} text-sm text-gray-500`} role="status">
          {loadFailed && !loading
            ? <>Impossible de charger le réveillon. <Button variant="outline" size="sm" onClick={() => void load()} className="ml-2 cursor-pointer">Réessayer</Button></>
            : "Chargement…"}
        </div>
      </div>
    );
  }

  const { year, currentYear } = data;
  const past = year < currentYear;
  const upcoming = year > currentYear;
  const soiree = data.rows.filter((r) => r.kind === "soiree");
  const tents = data.rows.filter((r) => r.kind === "tent");
  const taken = people(soiree);
  const confirmed = people(soiree.filter((r) => r.status === "confirmed"));
  const left = data.settings.seats - taken;
  const totals = new Map<string, number>();
  for (const r of data.rows) totals.set(r.currency, (totals.get(r.currency) ?? 0) + r.amount);

  const stats = [
    { label: "Soirée seule", value: `${taken} / ${data.settings.seats}`, hint: past ? "personnes" : left < 0 ? `${-left} en trop` : `${left} places restantes` },
    { label: "Confirmées", value: confirmed, hint: taken > confirmed ? `${taken - confirmed} non confirmées` : "personnes en soirée seule" },
    { label: "Sous la tente", value: people(tents), hint: "personnes cette nuit-là" },
    { label: "Montant réservé", value: [...totals].map(([c, v]) => `${formatMoney(v)} ${c === "EUR" ? "€" : c}`).join(" + ") || "0 €", hint: "séjours complets compris" },
  ];

  const state = past
    ? { text: "Terminé", tone: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300" }
    : !data.settings.onSale
      ? { text: data.saved ? "Fermé à la vente" : "À préparer", tone: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300" }
      : upcoming
        ? { text: `En ligne le 1er janvier ${year}`, tone: "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300" }
        : { text: "En vente sur le site", tone: "bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-400" };

  const toggles = [
    { key: "onSale" as const, title: "Réservation en ligne", on: upcoming ? `Le site l'ouvrira le 1er janvier ${year}.` : "La soirée et les tentes se réservent sur le site.", off: "Le site n'affiche ni prix ni formulaire, seulement WhatsApp." },
    { key: "soireeOpen" as const, title: "Soirée seule", on: "Vendue tant qu'il reste des places.", off: "Affichée « complet ». Les tentes restent en vente." },
  ];

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      <PageHeader title="Réveillon du 31 décembre" description="Une page par année : vente en ligne, places, prix et réservations de la nuit.">
        <Button variant="outline" asChild><a href={REVEILLON_PATH} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" /> Voir la page du site</a></Button>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Année" className="flex flex-wrap gap-1 rounded-xl bg-gray-200/70 dark:bg-gray-800 p-1">
          {data.years.map((y) => (
            <button
              key={y} type="button" aria-pressed={y === year} disabled={loading || saving}
              onClick={() => { if (y !== year) { if (dirty) setLeaveTo(y); else void load(y); } }}
              className={`min-h-10 rounded-lg px-4 text-sm font-medium tabular-nums transition-colors cursor-pointer disabled:cursor-wait ${y === year ? "bg-white text-gray-900 shadow-sm dark:bg-gray-950 dark:text-gray-100" : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"}`}
            >
              {y}
            </button>
          ))}
        </div>
        <span className={`rounded-full px-3 py-1 text-sm font-medium ${state.tone}`}>{state.text}</span>
        {loading && <Loader2 className="h-4 w-4 animate-spin text-gray-400" aria-label="Chargement" />}
      </div>

      {!past && !data.saved && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          {`Le réveillon ${year} n'est pas encore réglé. Les places et les prix ci-dessous viennent de l'année précédente : corrigez-les, puis enregistrez.`}
        </p>
      )}

      {(data.saved || data.rows.length > 0) && (
        <dl className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {stats.map((s) => (
            <div key={s.label} className={card}>
              <dt className="text-sm text-gray-500 dark:text-gray-400">{s.label}</dt>
              <dd className="mt-1 text-2xl font-semibold tabular-nums text-gray-900 dark:text-white">{s.value}</dd>
              <dd className="mt-1 text-xs text-gray-500 dark:text-gray-400">{s.hint}</dd>
            </div>
          ))}
        </dl>
      )}

      {past ? (
        <section className={card}>
          <h2 className="mb-3 text-base font-semibold text-gray-900 dark:text-white">Prix de {year}</h2>
          <ul className="divide-y divide-gray-100 dark:divide-gray-800 text-sm">
            <li className="flex justify-between gap-3 py-2.5"><span>Soirée seule, par adulte</span><span className="tabular-nums">{data.settings.priceEur} €</span></li>
            {data.tents.map((t) => <li key={t.suiteId} className="flex justify-between gap-3 py-2.5"><span>{t.name}</span><span className="tabular-nums">{t.priceEur} €</span></li>)}
          </ul>
        </section>
      ) : (
        <form onSubmit={submit} className={`${card} space-y-6`}>
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">Réglages {year}</h2>

          <div className="grid gap-3 lg:grid-cols-2">
            {toggles.map((t) => (
              <label key={t.key} className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-gray-200 dark:border-gray-800 p-4">
                <span>
                  <span className="block text-sm font-medium text-gray-900 dark:text-white">{t.title}</span>
                  <span className="mt-0.5 block text-sm text-gray-500 dark:text-gray-400">{form[t.key] ? t.on : t.off}</span>
                </span>
                <Switch checked={form[t.key]} onCheckedChange={(on) => setForm({ ...form, [t.key]: on })} aria-label={t.title} className="mt-0.5 cursor-pointer" />
              </label>
            ))}
          </div>

          <fieldset>
            <legend className="mb-3 text-sm font-medium text-gray-900 dark:text-white">Soirée seule, sans nuit au camp</legend>
            <div className="grid max-w-xl gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="seats" className="mb-1.5 block text-sm text-gray-700 dark:text-gray-300">Places</label>
                <input id="seats" type="number" inputMode="numeric" min={0} max={data.maxSeats} step={1} required value={form.seats} onChange={(e) => setForm({ ...form, seats: e.target.value })} className={inputClass} />
                <p className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">Sans compter les personnes qui dorment au camp.</p>
              </div>
              <div>
                <label htmlFor="price" className="mb-1.5 block text-sm text-gray-700 dark:text-gray-300">Prix par adulte (€)</label>
                <input id="price" type="number" inputMode="numeric" min={1} step={1} required value={form.priceEur} onChange={(e) => setForm({ ...form, priceEur: e.target.value })} className={inputClass} />
                <p className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">Enfants : moitié prix.</p>
              </div>
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-3 text-sm font-medium text-gray-900 dark:text-white">Nuit du 31 sous la tente, soirée comprise</legend>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {data.tents.map((t) => (
                <div key={t.suiteId}>
                  <label htmlFor={`tent-${t.suiteId}`} className="mb-1.5 block text-sm text-gray-700 dark:text-gray-300">{t.name} (€)</label>
                  <input id={`tent-${t.suiteId}`} type="number" inputMode="numeric" min={1} step={1} required value={form.tents[t.suiteId] ?? ""} onChange={(e) => setForm({ ...form, tents: { ...form.tents, [t.suiteId]: e.target.value } })} className={inputClass} />
                  <p className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">{t.left > 0 ? `${t.left} libre${t.left > 1 ? "s" : ""}` : "Complet"}</p>
                </div>
              ))}
            </div>
            <Link href="/admin/tarifs-saisonniers" className="mt-3 inline-flex min-h-10 items-center gap-2 text-sm text-amber-700 dark:text-amber-400 hover:underline"><CalendarDays className="h-4 w-4" /> Changer le nombre de tentes dans le calendrier</Link>
          </fieldset>

          <div className="flex flex-wrap items-center gap-3 border-t border-gray-100 dark:border-gray-800 pt-5">
            <Button type="submit" disabled={saving || (data.saved && !dirty)} className="min-h-11 cursor-pointer">
              {saving && <Loader2 className="h-4 w-4 animate-spin" />} Enregistrer {year}
            </Button>
            {dirty && <Button type="button" variant="outline" disabled={saving} onClick={() => { setForm(formOf(data)); setError(""); }} className="min-h-11 cursor-pointer">Annuler</Button>}
            {error ? <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>
              : <p className="text-sm text-gray-500 dark:text-gray-400">{dirty ? "Modifications non enregistrées." : "Les réservations déjà faites gardent leur prix."}</p>}
          </div>
        </form>
      )}

      {data.uncounted.length > 0 && (
        <section className={`${card} border-amber-300 dark:border-amber-500/40`}>
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">Lignes écrites à la main, non comptées ({data.uncounted.length})</h2>
          <p className="mb-3 mt-1 max-w-2xl text-sm text-gray-600 dark:text-gray-400">
            Elles ressemblent à la soirée mais ne prennent aucune place. Ouvrez la réservation, puis « La compter dans les places ». Ne changez rien si ces personnes dorment au camp.
          </p>
          <ul className="divide-y divide-gray-100 dark:divide-gray-800">
            {data.uncounted.map((u) => (
              <li key={u.id} className="py-3 text-sm">
                <Link href={`/admin/reservations?id=${u.reservationId}`} className="font-medium text-gray-900 underline-offset-2 hover:underline dark:text-white">{u.name}</Link>
                <p className="break-words text-xs text-gray-600 dark:text-gray-400">
                  {u.label}{u.quantity > 1 && ` × ${u.quantity}`} · {u.people > 0 ? `${u.people} pers.` : "nombre de personnes non indiqué"}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <List title={`Soirée seule (${taken} pers.)`} rows={soiree} empty="Aucune réservation de soirée." />
      <List title={`Sous la tente (${people(tents)} pers.)`} rows={tents} empty="Aucune tente réservée pour cette nuit." />

      <ConfirmDialog
        open={askSale}
        onOpenChange={setAskSale}
        title={form.onSale ? `Ouvrir la vente du réveillon ${year} ?` : `Fermer la vente du réveillon ${year} ?`}
        description={form.onSale
          ? `${upcoming ? `À partir du 1er janvier ${year}, l` : "L"}es visiteurs pourront réserver sur le site : soirée à ${form.priceEur} € et tentes aux prix indiqués.`
          : "Le site n'acceptera plus de réservation pour cette nuit et retirera ses annonces. Les réservations déjà faites ne changent pas."}
        confirmLabel={form.onSale ? "Ouvrir la vente" : "Fermer la vente"}
        destructive={!form.onSale}
        onConfirm={() => void save()}
      />
      <ConfirmDialog
        open={leaveTo !== null}
        onOpenChange={(o) => !o && setLeaveTo(null)}
        title="Quitter sans enregistrer ?"
        description={`Vos modifications du réveillon ${year} seront perdues.`}
        confirmLabel="Quitter sans enregistrer"
        cancelLabel="Continuer"
        destructive
        onConfirm={() => leaveTo && void load(leaveTo)}
      />
    </div>
  );
}

function List({ title, rows, empty }: { title: string; rows: Row[]; empty: string }) {
  return (
    <section className={card}>
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
        <h2 className="text-base font-semibold text-gray-900 dark:text-white">{title}</h2>
        <Link href="/admin/reservations" className="text-sm text-amber-700 dark:text-amber-400 hover:underline">Gérer les réservations →</Link>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">{empty}</p>
      ) : (
        <ul className="divide-y divide-gray-100 dark:divide-gray-800">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-sm">
              <div className="min-w-0 flex-1 basis-48">
                <Link href={`/admin/reservations?id=${r.reservationId}`} className="font-medium text-gray-900 dark:text-white break-words hover:underline underline-offset-2">{r.name}</Link>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {r.phone && <a href={`tel:${r.phone}`} className="hover:underline">{r.phone}</a>}
                  {r.tent && ` · ${r.quantity > 1 ? `${r.quantity} × ` : ""}${r.tent}`}
                </p>
              </div>
              <span className="tabular-nums">{r.adults} ad.{r.children > 0 && ` + ${r.children} enf.`}</span>
              <span className="tabular-nums text-gray-500 dark:text-gray-500 dark:text-gray-400">{formatMoney(r.amount)} {r.currency === "EUR" ? "€" : r.currency}</span>
              <span className={`text-xs px-2.5 py-1 rounded-full border ${statusColors[r.status] ?? ""}`}>{statusLabel[r.status] ?? r.status}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
