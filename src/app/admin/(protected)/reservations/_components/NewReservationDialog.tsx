"use client";

import { toast } from "sonner";
import { useEffect, useState } from "react";
import { Plus, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { CHANNELS, channelLabel, statusLabel } from "../_lib/reservation-utils";
import { formatMoney, sumMoney } from "@/lib/money";
import { RESERVATION_LANGS, RESERVATION_LANG_LABEL, type ReservationLang } from "@/lib/reservation-lang";
import {
  Catalog, CatalogSuite, CatalogActivity, CatalogDayPass,
  EditableItem, emptyItem, computeItemPrice, fetchCatalog, isItemValid, foreignRate, itemToPayload,
} from "../_lib/item-types";
import { ItemCard } from "./ItemCard";

const MANUAL_CHANNELS = CHANNELS.filter((c) => c !== "website");

interface NewReservationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}

export function NewReservationDialog({ open, onOpenChange, onCreated }: NewReservationDialogProps) {
  const [suites, setSuites] = useState<CatalogSuite[]>([]);
  const [activities, setActivities] = useState<CatalogActivity[]>([]);
  const [dayPasses, setDayPasses] = useState<CatalogDayPass[]>([]);
  const [soireePrice, setSoireePrice] = useState<number | null>(null);
  const catalog: Catalog = { suites, activities, dayPasses, soireePrice };

  const [contact, setContact] = useState({ firstName: "", lastName: "", email: "", phone: "", specialReqs: "" });
  const [channel, setChannel] = useState("");
  const [status, setStatus] = useState("pending");
  const [currency, setCurrency] = useState("EUR");
  const [lang, setLang] = useState<ReservationLang>("fr");
  const [notifyClient, setNotifyClient] = useState(true);
  const [items, setItems] = useState<EditableItem[]>([emptyItem("EUR")]);
  const [addedKey, setAddedKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { if (open) fetchCatalog(setSuites, setActivities, setDayPasses, setSoireePrice); }, [open]);

  // Sensible default: OTA platforms handle their own guest comms, so don't notify by default.
  useEffect(() => {
    setNotifyClient(channel === "email" || channel === "whatsapp");
  }, [channel]);

  useEffect(() => {
    setItems((prev) => prev.map((it) => (it.customPrice ? it : { ...it, totalAmount: computeItemPrice(it, catalog) })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suites, activities, dayPasses, soireePrice, JSON.stringify(items.map((i) => [i.serviceType, i.label, i.suiteId, i.activityId, i.dayPassId, i.checkIn, i.checkOut, i.date, i.guests, i.children, i.quantity]))]);

  // Keep every item's displayed currency in sync with the chosen reservation currency.
  useEffect(() => {
    setItems((prev) => prev.map((it) => (it.currency === currency ? it : { ...it, currency })));
  }, [currency]);

  function addItem() {
    const item = emptyItem(currency);
    setItems((prev) => [...prev, item]);
    setAddedKey(item.key);
  }

  function updateItem(key: string, patch: Partial<EditableItem>) {
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)));
  }

  const grandTotal = sumMoney(items.map((it) => (foreignRate(it, catalog) ? 0 : it.totalAmount)));

  const isValid =
    contact.firstName.trim() !== "" &&
    contact.lastName.trim() !== "" &&
    contact.email.trim() !== "" &&
    contact.phone.trim() !== "" &&
    channel !== "" &&
    items.length > 0 &&
    items.every((it) => isItemValid(it) && !foreignRate(it, catalog));

  const missing =
    [contact.firstName, contact.lastName].some((v) => v.trim() === "") ? "Indiquez le prénom et le nom du client."
    : [contact.email, contact.phone].some((v) => v.trim() === "") ? "Indiquez l'email et le téléphone du client."
    : channel === "" ? "Choisissez d'où vient la réservation (canal)."
    : items.some((it) => foreignRate(it, catalog)) ? `Indiquez le prix de chaque prestation en ${currency}.`
    : "Complétez les prestations : service, dates et personnes.";

  function resetForm() {
    setContact({ firstName: "", lastName: "", email: "", phone: "", specialReqs: "" });
    setChannel("");
    setStatus("pending");
    setCurrency("EUR");
    setLang("fr");
    setItems([emptyItem("EUR")]);
  }

  async function handleCreate() {
    if (!isValid) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/admin/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...contact,
          specialReqs: contact.specialReqs || undefined,
          channel,
          status,
          currency,
          lang,
          notifyClient,
          items: items.map(itemToPayload),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "La réservation n'a pas pu être créée.");
        return;
      }
      toast.success(`Réservation de ${contact.firstName} ${contact.lastName} créée.`, {
        description: notifyClient ? "L'email part au client." : undefined,
      });
      resetForm();
      onCreated();
      onOpenChange(false);
    } catch {
      setError("Erreur réseau : la réservation n'a pas été créée. Vos données sont toujours là, réessayez.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Nouvelle réservation</DialogTitle>
        </DialogHeader>

        <div className="space-y-6">
          <div className="space-y-3">
            <p className="text-xs uppercase tracking-widest text-gray-400">Client</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label className="text-xs text-gray-400 mb-1 block">Prénom *</Label>
                <Input value={contact.firstName} onChange={(e) => setContact((c) => ({ ...c, firstName: e.target.value }))} />
              </div>
              <div>
                <Label className="text-xs text-gray-400 mb-1 block">Nom *</Label>
                <Input value={contact.lastName} onChange={(e) => setContact((c) => ({ ...c, lastName: e.target.value }))} />
              </div>
              <div>
                <Label className="text-xs text-gray-400 mb-1 block">Email *</Label>
                <Input type="email" value={contact.email} onChange={(e) => setContact((c) => ({ ...c, email: e.target.value }))} />
              </div>
              <div>
                <Label className="text-xs text-gray-400 mb-1 block">Téléphone *</Label>
                <Input value={contact.phone} onChange={(e) => setContact((c) => ({ ...c, phone: e.target.value }))} />
              </div>
              <div>
                <Label className="text-xs text-gray-400 mb-1 block">Canal *</Label>
                <Select value={channel} onValueChange={setChannel}>
                  <SelectTrigger className="w-full"><SelectValue placeholder="D'où vient cette réservation ?" /></SelectTrigger>
                  <SelectContent>
                    {MANUAL_CHANNELS.map((c) => <SelectItem key={c} value={c}>{channelLabel[c]}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-gray-400 mb-1 block">Statut initial</Label>
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {["pending", "confirmed"].map((s) => <SelectItem key={s} value={s}>{statusLabel[s]}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-gray-400 mb-1 block">Devise</Label>
                <Select value={currency} onValueChange={setCurrency}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="MAD">MAD — Dirham marocain</SelectItem>
                    <SelectItem value="EUR">EUR — Euro</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-gray-400 mb-1 block">Langue du client</Label>
                <Select value={lang} onValueChange={(v) => setLang(v as ReservationLang)}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {RESERVATION_LANGS.map((l) => <SelectItem key={l} value={l}>{RESERVATION_LANG_LABEL[l]}</SelectItem>)}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-gray-400 mt-1">Langue des emails et de la fiche envoyés au client.</p>
              </div>
            </div>
            {currency !== "EUR" && (
              <p className="text-xs text-amber-600 dark:text-amber-400">
                Les tarifs du catalogue sont en EUR : indiquez vous-même le prix de chaque prestation dans cette devise.
              </p>
            )}
            <div>
              <Label className="text-xs text-gray-400 mb-1 block">Demandes spéciales</Label>
              <Textarea value={contact.specialReqs} onChange={(e) => setContact((c) => ({ ...c, specialReqs: e.target.value }))} rows={2} />
            </div>
            <label className="flex items-center gap-2 text-xs text-gray-500 dark:text-white/60 cursor-pointer">
              <Checkbox checked={notifyClient} onCheckedChange={(v) => setNotifyClient(v === true)} />
              Envoyer un email de confirmation au client
            </label>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs uppercase tracking-widest text-gray-400">Prestations ({items.length})</p>
              <Button variant="outline" size="sm" onClick={addItem} className="cursor-pointer text-xs">
                <Plus className="w-3.5 h-3.5" /> Ajouter
              </Button>
            </div>
            {items.map((item) => (
              <ItemCard
                key={item.key}
                item={item}
                justAdded={item.key === addedKey}
                catalog={catalog}
                computedPrice={(it) => computeItemPrice(it, catalog)}
                onChange={(patch) => updateItem(item.key, patch)}
                onRemove={() => setItems((prev) => (prev.length > 1 ? prev.filter((it) => it.key !== item.key) : prev))}
              />
            ))}
            {items.length > 1 && (
              <Button variant="outline" onClick={addItem} className="w-full border-dashed cursor-pointer">
                <Plus className="w-3.5 h-3.5" /> Ajouter une prestation
              </Button>
            )}
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-gray-100 dark:border-white/5">
            <span className="text-sm text-gray-500 dark:text-white/60">Montant total</span>
            <span className="text-lg font-semibold text-amber-600 dark:text-amber-400">{formatMoney(grandTotal)} {currency}</span>
          </div>
        </div>

        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        {!isValid && <p className="text-xs text-gray-500 dark:text-white/60">{missing}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} className="cursor-pointer">Annuler</Button>
          <Button onClick={handleCreate} disabled={!isValid || saving} className="cursor-pointer">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            Créer la réservation
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
