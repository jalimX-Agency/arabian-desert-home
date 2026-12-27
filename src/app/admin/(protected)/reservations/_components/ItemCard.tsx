"use client";

import { useEffect, useRef, useState } from "react";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { ChevronDown, ChevronUp, Trash2 } from "lucide-react";
import { parseISODay } from "@/lib/tent-stay";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { serviceTypeLabel } from "../_lib/reservation-utils";
import { foreignRate, hasWrongDates, isItemValid, type EditableItem, type ServiceType, type Catalog } from "../_lib/item-types";
import { MoneyInput } from "@/components/admin/MoneyInput";
import { formatMoney } from "@/lib/money";
import { SOIREE_LABEL, isSoireeLine, looksLikeSoiree, reveillonNight, reveillonYear, isReveillonPackage, reveillonLine, stayIncludesReveillonNight, withReveillonPackage } from "@/lib/reveillon";

/** What the "type" list offers; the soirée is a free line with a fixed label, date and price. */
const TYPES = ["suite", "activity", "daypass", "soiree", "custom"];
const typeLabel = (t: string) => (t === "soiree" ? "Soirée Réveillon" : serviceTypeLabel[t]);

/** Seats left for the soirée; the admin may go over, but knows it. */
function SoireeSeats({ item }: { item: EditableItem }) {
  const [seats, setSeats] = useState<{ seats: number; left: number } | null>(null);
  const year = item.date.slice(0, 4);
  useEffect(() => {
    fetch(`/api/admin/reveillon/seats?year=${year}${item.id ? `&except=${item.id}` : ""}`)
      .then((r) => (r.ok ? r.json() : null)).then(setSeats).catch(() => {});
  }, [year, item.id]);
  const over = seats ? item.guests + item.children - Math.max(0, seats.left) : 0;
  return (
    <div className="text-sm text-gray-600 dark:text-white/70">
      <p>Soirée du 31 décembre {year}, sans nuit au camp.{seats && over <= 0 && ` ${seats.left} place${seats.left > 1 ? "s" : ""} libre${seats.left > 1 ? "s" : ""} sur ${seats.seats}.`}</p>
      {seats && over > 0 && (
        <p role="alert" className="mt-1 font-medium text-amber-800 dark:text-amber-400">
          {seats.left > 0 ? `Il ne reste que ${seats.left} place${seats.left > 1 ? "s" : ""}` : "La soirée est complète"} : cette ligne dépasse de {over} personne{over > 1 ? "s" : ""}.
        </p>
      )}
    </div>
  );
}

interface ItemCardProps {
  item: EditableItem;
  catalog: Catalog;
  computedPrice: (item: EditableItem) => number;
  onChange: (patch: Partial<EditableItem>) => void;
  onRemove: () => void;
  /** Just added by the admin: brought into view, focused and outlined for a moment. */
  justAdded?: boolean;
  /** Starts as one summary line, for a reservation that holds many. */
  startCollapsed?: boolean;
}

const day = (iso: string) => { const d = parseISODay(iso); return d ? format(d, "d MMM yyyy", { locale: fr }) : ""; };

function lineName(item: EditableItem, catalog: Catalog): string {
  const name = item.serviceType === "suite" ? catalog.suites.find((s) => s.id === item.suiteId)?.name
    : item.serviceType === "activity" ? catalog.activities.find((a) => a.id === item.activityId)?.name
    : item.serviceType === "daypass" ? catalog.dayPasses.find((p) => p.id === item.dayPassId)?.name
    : isSoireeLine(item) ? "Soirée Réveillon"
    : item.label;
  return `${name || serviceTypeLabel[item.serviceType]}${item.quantity > 1 ? ` × ${item.quantity}` : ""}`;
}

export function ItemCard({ item, catalog, computedPrice, onChange, onRemove, justAdded, startCollapsed }: ItemCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(!startCollapsed);
  const [outlined, setOutlined] = useState(!!justAdded);

  useEffect(() => {
    if (!justAdded || !ref.current) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    ref.current.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
    ref.current.querySelector<HTMLElement>("[role=combobox]")?.focus({ preventScroll: true });
    const timer = setTimeout(() => setOutlined(false), 2500);
    return () => clearTimeout(timer);
  }, [justAdded]);

  const cancelledByClient = item.status === "cancelled";
  const rateCurrency = foreignRate(item, catalog);
  const soiree = isSoireeLine(item);

  function changeType(v: string) {
    if (v === "soiree") {
      // By hand, "SOIREE × 6" with no people means six guests.
      const adults = item.serviceType === "custom" && item.children === 0 ? Math.max(item.guests, item.quantity) : item.guests;
      const next: Partial<EditableItem> = {
        serviceType: "custom", suiteId: "", activityId: "", dayPassId: "", label: SOIREE_LABEL,
        date: reveillonNight(reveillonYear()), quantity: 1, guests: Math.max(adults, 1),
      };
      // A line typed by hand keeps the amount agreed with the guest.
      const agreed = item.serviceType === "custom" && item.totalAmount > 0;
      onChange({ ...next, lockedFromSave: false, customPrice: agreed, totalAmount: agreed ? item.totalAmount : computedPrice({ ...item, ...next, totalAmount: 0 }) });
      return;
    }
    onChange({
      serviceType: v as ServiceType, suiteId: "", activityId: "", dayPassId: "",
      ...(soiree ? { label: "", date: "" } : {}),
      // A free line is priced by hand.
      ...(v === "custom" ? { customPrice: true, guests: 0 }
        : item.serviceType === "custom" ? { customPrice: false, guests: Math.max(2, item.guests) } : {}),
    });
  }
  if (!open) {
    const when = item.serviceType === "suite" ? [item.checkIn, item.checkOut].map(day).filter(Boolean).join(" → ") : day(item.date);
    const people = [item.guests > 0 && `${item.guests} ad.`, item.children > 0 && `${item.children} enf.`].filter(Boolean).join(" + ");
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={false}
        className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors hover:bg-gray-50 dark:hover:bg-white/5 cursor-pointer ${cancelledByClient ? "border-red-200 dark:border-red-500/30" : "border-gray-200 dark:border-white/10"}`}
      >
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-gray-900 dark:text-white">{lineName(item, catalog)}</span>
          <span className="block text-xs text-gray-500 dark:text-white/60">
            {[when, people, reveillonLine(item, "", "fr") && !soiree && "Réveillon inclus"].filter(Boolean).join(" · ")}
          </span>
          {cancelledByClient && <span className="block text-xs font-medium text-red-600 dark:text-red-400">Annulée par le client</span>}
          {(!isItemValid(item) || rateCurrency) && <span className="block text-xs font-medium text-red-600 dark:text-red-400">À compléter</span>}
        </span>
        <span className="shrink-0 text-sm font-medium tabular-nums text-gray-900 dark:text-white">{formatMoney(item.totalAmount)} {item.currency}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-gray-400" />
      </button>
    );
  }

  return (
    <div ref={ref} className={`rounded-xl border p-4 space-y-3 scroll-my-24 transition-shadow duration-500 ${outlined ? "ring-2 ring-primary" : ""} ${cancelledByClient ? "border-red-200 dark:border-red-500/30 bg-red-50/40 dark:bg-red-500/[0.04]" : "border-gray-200 dark:border-white/10"}`}>
      {!soiree && reveillonLine(item, "", "fr") && (
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-amber-700 dark:text-amber-400 uppercase tracking-widest">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
          Réveillon 31 décembre : soirée incluse
        </div>
      )}
      {cancelledByClient && (
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-red-600 dark:text-red-400 uppercase tracking-widest">
          <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
          Annulée par le client
        </div>
      )}
      <div className="flex items-center justify-between gap-3">
        <Select
          value={soiree ? "soiree" : item.serviceType}
          onValueChange={changeType}
        >
          <SelectTrigger size="sm" className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            {TYPES.map((t) => <SelectItem key={t} value={t}>{typeLabel(t)}</SelectItem>)}
          </SelectContent>
        </Select>
        <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => setOpen(false)}
          title="Réduire"
          aria-label="Réduire cette prestation"
          className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
        >
          <ChevronUp className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onRemove}
          aria-label="Supprimer cette prestation"
          title={cancelledByClient ? "Retirer cette prestation annulée" : "Supprimer"}
          className="p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-500/10 text-gray-400 dark:text-white/40 hover:text-red-500 transition-colors cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
        </div>
      </div>

      {soiree && <SoireeSeats item={item} />}
      {item.serviceType === "custom" && !soiree && looksLikeSoiree(item.label) && (
        <p className="rounded-lg border border-amber-200 bg-amber-50/60 p-2.5 text-xs text-gray-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-white/70">
          Cette ligne ne prend aucune place de la soirée du Réveillon.{" "}
          <button type="button" onClick={() => changeType("soiree")} className="font-medium text-amber-800 underline underline-offset-2 dark:text-amber-400 cursor-pointer">La compter dans les places</button>
          {" "}(sauf si ces personnes dorment au camp : leur soirée est déjà comprise).
        </p>
      )}
      {item.serviceType === "custom" && !soiree && (
        <div className="grid grid-cols-3 gap-2">
          <div className="col-span-2">
            <Label className="text-xs text-gray-400 mb-1 block">Désignation</Label>
            <Input value={item.label} onChange={(e) => onChange({ label: e.target.value })} placeholder="Transport privé, décoration…" />
          </div>
          <div>
            <Label className="text-xs text-gray-400 mb-1 block">Quantité</Label>
            <Input type="number" min={1} value={item.quantity} onChange={(e) => onChange({ quantity: Math.max(1, Number(e.target.value)) })} />
          </div>
          <div className="col-span-3">
            <Label className="text-xs text-gray-400 mb-1 block">Date (facultatif — sinon le jour d&apos;arrivée sur le planning)</Label>
            <Input type="date" value={item.date} onChange={(e) => onChange({ date: e.target.value })} />
          </div>
        </div>
      )}
      {item.serviceType === "suite" && (
        <>
          <Select value={item.suiteId} onValueChange={(v) => onChange({ suiteId: v })}>
            <SelectTrigger className="w-full"><SelectValue placeholder="Choisir une tente" /></SelectTrigger>
            <SelectContent>
              {catalog.suites.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <div>
              <Label className="text-xs text-gray-400 mb-1 block">Arrivée</Label>
              <Input type="date" value={item.checkIn} onChange={(e) => onChange({ checkIn: e.target.value })} />
            </div>
            <div>
              <Label className="text-xs text-gray-400 mb-1 block">Départ</Label>
              <Input type="date" value={item.checkOut} onChange={(e) => onChange({ checkOut: e.target.value })} />
            </div>
            <div>
              <Label className="text-xs text-gray-400 mb-1 block">Quantité</Label>
              <Input type="number" min={1} value={item.quantity} onChange={(e) => onChange({ quantity: Math.max(1, Number(e.target.value)) })} />
            </div>
          </div>
          {hasWrongDates(item) && <p role="alert" className="text-sm text-red-600 dark:text-red-400">Le départ doit être après l&apos;arrivée.</p>}
          {stayIncludesReveillonNight(item.checkIn, item.checkOut) && (
            <label className="flex items-start gap-2 rounded-lg border border-amber-200 dark:border-amber-500/20 bg-amber-50/60 dark:bg-amber-500/10 p-2.5 cursor-pointer">
              <Checkbox
                checked={isReveillonPackage(item)}
                onCheckedChange={(v) => onChange(v === true
                  // The package price is the tent's rate for that night: re-price the line.
                  ? { experiences: withReveillonPackage(item.experiences, true), customPrice: false, lockedFromSave: false }
                  : { experiences: withReveillonPackage(item.experiences, false) })}
                className="mt-0.5"
              />
              <span className="text-xs text-gray-700 dark:text-white/70">
                <span className="font-medium">Offre Réveillon 31 décembre (soirée incluse)</span>
                <span className="block text-gray-500 dark:text-white/50">
                  Cochée : le prix passe au tarif Réveillon de la tente et les documents du client l'indiquent. Décochée : nuit simple, vérifiez le prix.
                </span>
              </span>
            </label>
          )}
        </>
      )}
      {item.serviceType === "activity" && (
        <>
          <Select value={item.activityId} onValueChange={(v) => onChange({ activityId: v })}>
            <SelectTrigger className="w-full"><SelectValue placeholder="Choisir une activité" /></SelectTrigger>
            <SelectContent>
              {catalog.activities.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <div>
            <Label className="text-xs text-gray-400 mb-1 block">Date</Label>
            <Input type="date" value={item.date} onChange={(e) => onChange({ date: e.target.value })} />
          </div>
        </>
      )}
      {item.serviceType === "daypass" && (
        <>
          <Select value={item.dayPassId} onValueChange={(v) => onChange({ dayPassId: v })}>
            <SelectTrigger className="w-full"><SelectValue placeholder="Choisir un day pass" /></SelectTrigger>
            <SelectContent>
              {catalog.dayPasses.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <div>
            <Label className="text-xs text-gray-400 mb-1 block">Date</Label>
            <Input type="date" value={item.date} onChange={(e) => onChange({ date: e.target.value })} />
          </div>
        </>
      )}

      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label className="text-xs text-gray-400 mb-1 block">Adultes</Label>
          <Input type="number" min={1} value={item.guests} onChange={(e) => onChange({ guests: Math.max(1, Number(e.target.value)) })} />
        </div>
        <div>
          <Label className="text-xs text-gray-400 mb-1 block">Enfants</Label>
          <Input type="number" min={0} value={item.children} onChange={(e) => onChange({ children: Math.max(0, Number(e.target.value)) })} />
        </div>
      </div>

      <div className="flex items-center justify-between pt-2 border-t border-gray-100 dark:border-white/5">
        <label className={`flex items-center gap-2 text-xs text-gray-500 dark:text-white/60 cursor-pointer ${item.serviceType === "custom" && !soiree ? "invisible" : ""}`}>
          <Checkbox
            checked={item.customPrice}
            onCheckedChange={(v) => onChange({ customPrice: v === true, lockedFromSave: false, totalAmount: v !== true ? computedPrice(item) : rateCurrency ? 0 : item.totalAmount })}
          />
          Prix personnalisé
        </label>
        <div className="flex items-center gap-2">
          {item.customPrice ? (
            <MoneyInput
              aria-label="Prix de la prestation"
              value={item.totalAmount}
              onChange={(totalAmount) => onChange({ totalAmount })}
              className="w-32 text-right"
            />
          ) : (
            <span className="text-amber-600 dark:text-amber-400 font-medium">{rateCurrency ? "—" : formatMoney(item.totalAmount)}</span>
          )}
          <span className="text-xs text-gray-400">{item.currency}</span>
        </div>
      </div>
      {rateCurrency && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {`Le tarif de cette prestation est en ${rateCurrency}. Cochez « Prix personnalisé » et indiquez le montant en ${item.currency}.`}
        </p>
      )}
      {item.lockedFromSave && !item.customPrice && (() => {
        const current = computedPrice({ ...item, lockedFromSave: false });
        return (
          <p className="text-[11px] text-gray-400 flex flex-wrap items-center justify-end gap-x-2">
            <span>Prix enregistré à la réservation</span>
            {current !== item.totalAmount && (
              <button
                type="button"
                onClick={() => onChange({ lockedFromSave: false, totalAmount: current })}
                className="text-amber-600 dark:text-amber-400 underline underline-offset-2 cursor-pointer"
              >
                Tarif actuel : {formatMoney(current)} {item.currency} — appliquer
              </button>
            )}
          </p>
        );
      })()}
    </div>
  );
}
