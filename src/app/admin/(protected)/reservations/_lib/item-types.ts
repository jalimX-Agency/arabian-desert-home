import { peopleTotal } from "@/lib/devis-pricing";
import { localDay } from "@/lib/calendar-day";
import { format } from "date-fns";
import { SOIREE_CHILD_PERCENT, isSoireeLine } from "@/lib/reveillon";
import { priceForDate, nightlyTotal } from "@/lib/seasonal-price";
import type { Booking } from "./reservation-utils";

export interface SeasonalWindow { id: string; label: string; startDate: string; endDate: string; price: number }
export interface CatalogSuite { id: string; name: string; price: number; currency: string; maxGuests: number; maxChildren: number; seasonalPrices?: SeasonalWindow[] }
export interface CatalogActivity { id: string; name: string; price: number; currency: string; childPricePercent: number; seasonalPrices?: SeasonalWindow[] }
export interface CatalogDayPass { id: string; name: string; price: number; currency: string; childPricePercent: number; seasonalPrices?: SeasonalWindow[] }

export interface Catalog {
  suites: CatalogSuite[];
  activities: CatalogActivity[];
  dayPasses: CatalogDayPass[];
  /** New Year's Eve soirée alone, per adult in EUR; missing until loaded (quotes do not use it). */
  soireePrice?: number | null;
}

export function toWindows(sp: SeasonalWindow[] | undefined) {
  return (sp ?? []).map((w) => ({ startDate: new Date(w.startDate), endDate: new Date(w.endDate), price: w.price }));
}

export type ServiceType = "suite" | "activity" | "daypass" | "custom";

export interface EditableItem {
  key: string;
  id?: string;
  serviceType: ServiceType;
  suiteId: string;
  activityId: string;
  dayPassId: string;
  checkIn: string;
  checkOut: string;
  date: string;
  quantity: number;
  guests: number;
  children: number;
  totalAmount: number;
  currency: string;
  customPrice: boolean;
  /** Free line (serviceType "custom"): what it is (transport, decoration…). */
  label: string;
  /** A saved booking opens with the amount it was booked at. It is only re-priced once the
   *  admin changes what the price depends on (dates, service, people…) or asks for the
   *  current rate — opening a reservation must never silently change what the client owes. */
  lockedFromSave?: boolean;
  /** The booking's status as loaded — read-only here; only used to flag items the
   *  client cancelled from their own page so the admin notices and can remove them. */
  status?: string;
  /** Read-only: marks a New Year's Eve package (lib/reveillon). */
  experiences?: string | null;
}

export function bookingToEditable(b: Booking): EditableItem {
  return {
    key: b.id,
    id: b.id,
    serviceType: b.serviceType as ServiceType,
    suiteId: b.suiteId ?? "",
    activityId: b.activityId ?? "",
    dayPassId: b.dayPassId ?? "",
    checkIn: b.checkIn ? format(localDay(b.checkIn), "yyyy-MM-dd") : "",
    checkOut: b.checkOut ? format(localDay(b.checkOut), "yyyy-MM-dd") : "",
    date: b.date ? format(localDay(b.date), "yyyy-MM-dd") : "",
    quantity: b.quantity,
    guests: b.guests,
    children: b.children,
    totalAmount: b.totalAmount,
    currency: b.currency ?? "MAD",
    // A free line has no catalogue rate: its amount is always the typed one.
    customPrice: b.serviceType === "custom" && !isSoireeLine(b),
    lockedFromSave: true,
    label: b.label ?? "",
    status: b.status,
    experiences: b.experiences ?? null,
  };
}

/** Fields a line's price depends on: changing one re-prices a saved line. */
const PRICING_FIELDS = [
  "serviceType", "suiteId", "activityId", "dayPassId", "checkIn", "checkOut", "date", "quantity", "guests", "children",
] as const satisfies readonly (keyof EditableItem)[];

/** Applies an edit, lifting the saved-price freeze when something the price depends on changes. */
export function applyItemPatch(item: EditableItem, patch: Partial<EditableItem>): EditableItem {
  const next = { ...item, ...patch };
  if (item.lockedFromSave && !("lockedFromSave" in patch) && PRICING_FIELDS.some((f) => f in patch && patch[f] !== item[f])) {
    next.lockedFromSave = false;
  }
  return next;
}

/** A blank line item for the editor. `currency` should be the reservation's own
 *  currency — a new line must never silently default to MAD when the reservation
 *  is billed in EUR (or vice versa). */
export function emptyItem(currency: string = "MAD"): EditableItem {
  return {
    key: `new-${Date.now()}-${Math.random()}`,
    serviceType: "suite",
    suiteId: "", activityId: "", dayPassId: "",
    checkIn: "", checkOut: "", date: "",
    quantity: 1, guests: 2, children: 0,
    totalAmount: 0, currency,
    customPrice: false,
    label: "",
  };
}

export function computeItemPrice(item: EditableItem, catalog: Catalog): number {
  if (item.serviceType === "suite") {
    const suite = catalog.suites.find((s) => s.id === item.suiteId);
    if (!suite || !item.checkIn || !item.checkOut) return item.totalAmount;
    // Rates are in the catalogue's currency: never show 170 EUR as 170 MAD.
    if (suite.currency !== item.currency) return item.totalAmount;
    return nightlyTotal(suite.price, toWindows(suite.seasonalPrices), new Date(item.checkIn), new Date(item.checkOut)) * Math.max(1, item.quantity);
  }
  if (item.serviceType === "activity") {
    const act = catalog.activities.find((a) => a.id === item.activityId);
    if (!act || !item.date || act.currency !== item.currency) return item.totalAmount;
    const unit = priceForDate(act.price, toWindows(act.seasonalPrices), new Date(item.date));
    return peopleTotal(unit, item.guests, item.children, act.childPricePercent);
  }
  if (item.serviceType === "daypass") {
    const pass = catalog.dayPasses.find((p) => p.id === item.dayPassId);
    if (!pass || !item.date || pass.currency !== item.currency) return item.totalAmount;
    const unit = priceForDate(pass.price, toWindows(pass.seasonalPrices), new Date(item.date));
    return peopleTotal(unit, item.guests, item.children, pass.childPricePercent);
  }
  if (isSoireeLine(item) && catalog.soireePrice && item.currency === "EUR") {
    return peopleTotal(catalog.soireePrice, item.guests, item.children, SOIREE_CHILD_PERCENT);
  }
  return item.totalAmount;
}

export function fetchCatalog(
  setSuites: (v: CatalogSuite[]) => void,
  setActivities: (v: CatalogActivity[]) => void,
  setDayPasses: (v: CatalogDayPass[]) => void,
  setSoireePrice?: (v: number) => void,
) {
  fetch("/api/suites").then((r) => r.json()).then(setSuites).catch(() => {});
  fetch("/api/activities?all=1").then((r) => r.json()).then(setActivities).catch(() => {});
  fetch("/api/day-passes").then((r) => r.json()).then(setDayPasses).catch(() => {});
  if (setSoireePrice) fetch("/api/reveillon").then((r) => r.json()).then((o) => setSoireePrice(o.soiree.priceEur)).catch(() => {});
}

/** A tent whose departure is not after its arrival (both typed). */
export function hasWrongDates(it: EditableItem): boolean {
  return it.serviceType === "suite" && it.checkIn !== "" && it.checkOut !== "" && it.checkOut <= it.checkIn;
}

/** The catalogue's currency when it is not the line's: that rate cannot be used, the admin types the
 *  amount. Null when there is nothing to type (same currency, typed already, or a saved amount). */
export function foreignRate(it: EditableItem, catalog: Catalog): string | null {
  if (it.customPrice || it.lockedFromSave) return null;
  const service = it.serviceType === "suite" ? catalog.suites.find((s) => s.id === it.suiteId)
    : it.serviceType === "activity" ? catalog.activities.find((a) => a.id === it.activityId)
    : it.serviceType === "daypass" ? catalog.dayPasses.find((p) => p.id === it.dayPassId)
    : isSoireeLine(it) ? { currency: "EUR" }
    : undefined;
  return service && service.currency !== it.currency ? service.currency : null;
}

export function isItemValid(it: EditableItem): boolean {
  if (it.serviceType === "custom") return it.label.trim() !== "";
  return it.serviceType === "suite"
    ? it.suiteId !== "" && it.checkIn !== "" && it.checkOut !== "" && !hasWrongDates(it)
    : it.serviceType === "activity"
    ? it.activityId !== "" && it.date !== ""
    : it.dayPassId !== "" && it.date !== "";
}

export function itemToPayload(it: EditableItem) {
  return {
    id: it.id,
    serviceType: it.serviceType,
    suiteId: it.serviceType === "suite" ? it.suiteId : undefined,
    activityId: it.serviceType === "activity" ? it.activityId : undefined,
    dayPassId: it.serviceType === "daypass" ? it.dayPassId : undefined,
    checkIn: it.serviceType === "suite" ? it.checkIn : undefined,
    checkOut: it.serviceType === "suite" ? it.checkOut : undefined,
    date: it.serviceType !== "suite" ? it.date || undefined : undefined,
    quantity: it.serviceType === "suite" || it.serviceType === "custom" ? it.quantity : 1,
    label: it.serviceType === "custom" ? it.label.trim() : undefined,
    guests: it.guests,
    children: it.children,
    totalAmount: it.totalAmount,
    // The admin typed this price by hand: the server must keep it instead of recomputing.
    customPrice: it.customPrice,
    currency: it.currency,
    // Only a tent carries the New Year's Eve package note.
    experiences: it.serviceType === "suite" ? it.experiences ?? null : undefined,
  };
}
