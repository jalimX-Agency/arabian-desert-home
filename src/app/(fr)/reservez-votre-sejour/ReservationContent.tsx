"use client";

import { formatMoney, sumMoney } from "@/lib/money";

import { peopleTotal } from "@/lib/devis-pricing";
import { transportTotal, transportUnits, transportUnitLabel } from "@/lib/transport";

import { useRef, useState, useEffect, useCallback } from "react";
import { motion, useInView, AnimatePresence } from "framer-motion";
import {
  CalendarIcon,
  Minus,
  Plus,
  Check,
  ArrowRight,
  ArrowLeft,
  Users,
  Baby,
  Tent,
  Bike,
  Sun,
  Sparkles,
  Trash2,
  ShoppingBag,
  Car,
} from "lucide-react";
import { format, type Locale } from "date-fns";
import { fr as frLocale, enUS, es as esLocale, it as itLocale } from "date-fns/locale";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Calendar } from "@/components/ui/calendar";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useLanguage, pickLocalized } from "@/lib/i18n/context";
import { GroupOnlyBadge } from "@/components/arabian/GroupOnlyBadge";
import { useReveillonRedirect } from "@/components/reveillon/useReveillonRedirect";
import { reveillonHref } from "@/lib/reveillon";
import { useRouter } from "next/navigation";
import { trackEvent } from "@/lib/analytics";
import { currentLeadSource } from "@/lib/lead-source";
import { parseISODay, parseTentPicks, readStayFromQuery, toISODay } from "@/lib/tent-stay";
import { priceForDate, nightlyTotal } from "@/lib/seasonal-price";
import { calendarDay, localDay, nightsBetweenDays } from "@/lib/calendar-day";

const DATE_LOCALES = { fr: frLocale, en: enUS, es: esLocale, it: itLocale };

interface SeasonalPriceWindow {
  id: string;
  label: string;
  startDate: string;
  endDate: string;
  price: number;
}

/** Converts the wire-format (string dates) seasonal windows into Date-based ones for pricing/calendar logic. */
function toWindows(sp: SeasonalPriceWindow[] | undefined) {
  return (sp ?? []).map((w) => ({
    startDate: localDay(w.startDate),
    endDate: localDay(w.endDate),
    price: w.price,
    label: w.label,
  }));
}

/** Converts wire-format closure windows into Date-based ones for calendar blocking. */
function toClosureWindows(closures: ClosureWindow[] | undefined) {
  // Local midnight of each calendar day: the date picker compares local dates.
  return (closures ?? []).map((c) => ({
    startDate: localDay(c.startDate),
    endDate: localDay(c.endDate),
  }));
}

interface ClosureWindow {
  id: string;
  label: string;
  startDate: string;
  endDate: string;
}

interface Suite {
  id: string;
  slug?: string;
  name: string;
  nameEn?: string;
  nameEs?: string;
  nameIt?: string;
  price: number;
  originalPrice?: number | null;
  currency: string;
  maxGuests: number;
  maxChildren: number;
  childPricePercent: number;
  image?: string;
  seasonalPrices?: SeasonalPriceWindow[];
  closures?: ClosureWindow[];
}

interface Activity {
  id: string;
  name: string;
  nameEn?: string;
  nameEs?: string;
  nameIt?: string;
  price: number;
  originalPrice?: number | null;
  currency: string;
  childPricePercent: number;
  minAdults?: number;
  image?: string;
  duration?: string;
  transportIncluded?: boolean;
  seasonalPrices?: SeasonalPriceWindow[];
  closures?: ClosureWindow[];
}

interface TransportOption {
  id: string;
  name: string;
  nameEn?: string;
  nameEs?: string;
  nameIt?: string;
  description?: string;
  descriptionEn?: string;
  descriptionEs?: string;
  descriptionIt?: string;
  price: number;
  currency: string;
  pricing: string;
  capacity: number;
}

interface DayPass {
  id: string;
  name: string;
  nameEn?: string;
  nameEs?: string;
  nameIt?: string;
  price: number;
  originalPrice?: number | null;
  currency: string;
  childPricePercent: number;
  image?: string;
  seasonalPrices?: SeasonalPriceWindow[];
  closures?: ClosureWindow[];
}

const smoothEase = [0.25, 0.46, 0.45, 0.94] as const;

type ServiceType = "suite" | "activity" | "daypass" | "transport";

interface CartItem {
  key: string;
  serviceType: ServiceType;
  itemId: string;
  name: string;
  checkIn?: Date;
  checkOut?: Date;
  date?: Date;
  quantity?: number;
  guests: number;
  children: number;
  price: number;
  currency: string;
}

function CarouselWrapper({ children }: { children: React.ReactNode }) {
  const scrollRef = useRef<HTMLDivElement>(null);

  function scroll(dir: "left" | "right") {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollBy({ left: dir === "left" ? -220 : 220, behavior: "smooth" });
  }

  return (
    <div className="relative group/carousel">
      <button
        type="button"
        onClick={() => scroll("left")}
        className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-3 z-10 w-8 h-8 rounded-full bg-background border border-border/60 shadow-md flex items-center justify-center text-amber hover:bg-amber hover:text-warm-black hover:border-amber transition-all duration-200 opacity-0 group-hover/carousel:opacity-100 cursor-pointer"
        aria-label="Previous"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
      </button>

      <div
        ref={scrollRef}
        className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-2 -mx-1 px-1 scrollbar-none"
      >
        {children}
      </div>

      <button
        type="button"
        onClick={() => scroll("right")}
        className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-3 z-10 w-8 h-8 rounded-full bg-background border border-border/60 shadow-md flex items-center justify-center text-amber hover:bg-amber hover:text-warm-black hover:border-amber transition-all duration-200 opacity-0 group-hover/carousel:opacity-100 cursor-pointer"
        aria-label="Next"
      >
        <ArrowRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

function Counter({
  value,
  min,
  max,
  onChange,
  label,
  icon: Icon,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  label: string;
  icon: React.ElementType;
}) {
  return (
    <div className="flex items-center justify-between py-3 border-b border-border/30 last:border-0">
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 rounded-full bg-amber/10 border border-amber/15 flex items-center justify-center">
          <Icon className="w-4 h-4 text-amber" />
        </div>
        <span className="text-sm body-editorial">{label}</span>
        <span className="text-xs text-muted-foreground">({min}–{max})</span>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          className="w-10 h-10 rounded-full border border-border/50 hover:border-amber/30 hover:bg-amber/[0.06] flex items-center justify-center transition-all duration-300 disabled:opacity-30 cursor-pointer"
        >
          <Minus className="w-3 h-3" />
        </button>
        <span className="text-xl mono-number text-amber w-8 text-center">{value}</span>
        <button
          type="button"
          onClick={() => onChange(Math.min(max, value + 1))}
          disabled={value >= max}
          className="w-10 h-10 rounded-full border border-border/50 hover:border-amber/30 hover:bg-amber/[0.06] flex items-center justify-center transition-all duration-300 disabled:opacity-30 cursor-pointer"
        >
          <Plus className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
}

type SeasonalWindow = { startDate: Date; endDate: Date; price: number; label: string };
type BlockedWindow = { startDate: Date; endDate: Date };

const seasonalModifierClassName =
  "relative after:content-[''] after:absolute after:bottom-1 after:left-1/2 after:-translate-x-1/2 after:w-1 after:h-1 after:rounded-full after:bg-amber";

const blockedModifierClassName = "opacity-40 line-through";

function SeasonalLegend({
  seasonalWindows,
  blockedWindows = [],
  t,
}: {
  seasonalWindows: SeasonalWindow[];
  blockedWindows?: BlockedWindow[];
  t: (key: string) => string;
}) {
  if (seasonalWindows.length === 0 && blockedWindows.length === 0) return null;
  return (
    <div className="px-4 pb-4 space-y-1">
      {seasonalWindows.length > 0 && (
        <p className="text-xs text-muted-foreground flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-amber inline-block shrink-0" />
          {t("booking2.seasonalLegend")}
        </p>
      )}
      {blockedWindows.length > 0 && (
        <p className="text-xs text-muted-foreground flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/50 inline-block shrink-0" />
          {t("booking2.unavailableLegend")}
        </p>
      )}
    </div>
  );
}

function DatePicker({
  label,
  value,
  onChange,
  disableBefore,
  placeholder,
  dateFnsLocale,
  seasonalWindows = [],
  blockedWindows = [],
  t,
}: {
  label: string;
  value: Date | undefined;
  onChange: (d: Date | undefined) => void;
  disableBefore?: Date;
  placeholder: string;
  dateFnsLocale: Locale;
  seasonalWindows?: SeasonalWindow[];
  blockedWindows?: BlockedWindow[];
  t: (key: string) => string;
}) {
  const [open, setOpen] = useState(false);
  const activeWindow = value
    ? seasonalWindows.find((w) => value >= w.startDate && value <= w.endDate)
    : undefined;

  return (
    <div className="space-y-2">
      <Label className="luxury-label text-xs">{label} *</Label>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <button
            type="button"
            className="w-full flex items-center gap-3 rounded-2xl border border-border/50 bg-background/50 hover:border-amber/30 px-3 sm:px-4 py-3 min-h-12 text-left text-sm transition-all duration-300 cursor-pointer"
          >
            <div className="w-8 h-8 rounded-full bg-amber/10 border border-amber/15 hidden sm:flex items-center justify-center flex-shrink-0">
              <CalendarIcon className="w-4 h-4 text-amber/70" />
            </div>
            <span className={value ? "text-foreground" : "text-muted-foreground"}>
              {value ? format(value, "d MMM yyyy", { locale: dateFnsLocale }) : placeholder}
            </span>
          </button>
        </DialogTrigger>
        <DialogContent className="p-0 max-w-auto w-auto rounded-3xl">
          <DialogHeader className="sr-only"><DialogTitle>{label}</DialogTitle></DialogHeader>
          <Calendar
            mode="single"
            captionLayout="dropdown"
            startMonth={disableBefore ?? new Date()}
            endMonth={new Date(new Date().getFullYear() + 2, 11)}
            selected={value}
            onSelect={(d) => { onChange(d); setOpen(false); }}
            disabled={(d) =>
              d < (disableBefore ?? new Date(new Date().setHours(0, 0, 0, 0))) ||
              blockedWindows.some((w) => d >= w.startDate && d <= w.endDate)
            }
            modifiers={{
              seasonal: (d: Date) => seasonalWindows.some((w) => d >= w.startDate && d <= w.endDate),
              blocked: (d: Date) => blockedWindows.some((w) => d >= w.startDate && d <= w.endDate),
            }}
            modifiersClassNames={{ seasonal: seasonalModifierClassName, blocked: blockedModifierClassName }}
            initialFocus
            className="rounded-3xl"
          />
          <SeasonalLegend seasonalWindows={seasonalWindows} blockedWindows={blockedWindows} t={t} />
        </DialogContent>
      </Dialog>
      {activeWindow && (
        <p className="text-xs text-amber flex items-center gap-1.5">
          <Sparkles className="w-3 h-3" /> {t("booking2.specialRatePrefix")}
        </p>
      )}
    </div>
  );
}

function CartList({
  cart,
  onRemove,
  dateFnsLocale,
  t,
  titleText,
  hideEmptyState = false,
}: {
  cart: CartItem[];
  onRemove: (key: string) => void;
  dateFnsLocale: Locale;
  t: (key: string) => string;
  titleText?: string;
  hideEmptyState?: boolean;
}) {
  const SERVICE_ICON: Record<ServiceType, React.ElementType> = { suite: Tent, activity: Bike, daypass: Sun, transport: Car };
  const total = cart.reduce((sum, item) => sum + item.price, 0);
  const currency = cart[0]?.currency ?? "MAD";

  if (cart.length === 0 && hideEmptyState) return null;

  return (
    <div>
      <div className="flex items-center gap-2 mb-4">
        <ShoppingBag className="w-4 h-4 text-amber" />
        <h3 className="luxury-label text-amber">{titleText ?? t("booking2.cartTitle")}{cart.length > 0 ? ` (${cart.length})` : ""}</h3>
      </div>
      {cart.length === 0 ? (
        <p className="text-sm text-muted-foreground body-editorial">{t("booking2.cartEmpty")}</p>
      ) : (
        <div className="space-y-3">
          {cart.map((item) => {
            const Icon = SERVICE_ICON[item.serviceType];
            const dates = item.checkIn && item.checkOut
              ? `${format(item.checkIn, "d MMM", { locale: dateFnsLocale })} → ${format(item.checkOut, "d MMM yyyy", { locale: dateFnsLocale })}`
              : item.date
              ? format(item.date, "d MMM yyyy", { locale: dateFnsLocale })
              : "";
            return (
              <div key={item.key} className="flex items-center gap-3 p-3 rounded-2xl border border-border/40 bg-background/50">
                <div className="w-9 h-9 rounded-full bg-amber/10 border border-amber/15 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4 text-amber" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">
                    {item.name}{item.quantity && item.quantity > 1 ? ` × ${item.quantity}` : ""}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">
                    {dates} · {item.guests} {item.guests > 1 ? t("booking2.adults") : t("booking2.adults")}
                    {item.children > 0 ? `, ${item.children} ${t("booking2.children")}` : ""}
                  </p>
                </div>
                <span className="mono-number text-amber text-sm shrink-0">{formatMoney(item.price)} {item.currency}</span>
                <button
                  type="button"
                  onClick={() => onRemove(item.key)}
                  title={t("booking2.removeItem")}
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
          <div className="flex items-center justify-between pt-3 border-t border-border/30">
            <span className="text-sm font-medium">{t("booking2.summaryTotal")}</span>
            <span className="mono-number text-amber text-lg">{formatMoney(total)} {currency}</span>
          </div>
        </div>
      )}
    </div>
  );
}

type PrimaryType = "suite" | "activity" | "daypass";

const BOOKING_WHATSAPP = "212667370206";
const STAY_COPY = {
  fr: { nights: (n: number) => `${n} nuit${n > 1 ? "s" : ""}`, range: (a: number, b: number, c: string) => `de ${a} à ${b} ${c} la nuit selon la saison` },
  en: { nights: (n: number) => `${n} night${n > 1 ? "s" : ""}`, range: (a: number, b: number, c: string) => `${a}–${b} ${c} a night depending on the season` },
  es: { nights: (n: number) => `${n} noche${n > 1 ? "s" : ""}`, range: (a: number, b: number, c: string) => `de ${a} a ${b} ${c} la noche según la temporada` },
  it: { nights: (n: number) => `${n} nott${n > 1 ? "i" : "e"}`, range: (a: number, b: number, c: string) => `da ${a} a ${b} ${c} a notte secondo la stagione` },
} as const;
const TRANSPORT_COPY = {
  fr: { title: "Besoin d'un transport ?", desc: "Nous venons vous chercher à Marrakech (hôtel, riad ou aéroport) et vous y ramenons.", pickup: "Lieu de prise en charge", pickupPh: "Hôtel, riad, aéroport + n° de vol…", none: "Non merci", type: "Transport", date: (d: string) => `Prise en charge le ${d}` },
  en: { title: "Need transport?", desc: "We pick you up in Marrakech (hotel, riad or airport) and drive you back.", pickup: "Pick-up location", pickupPh: "Hotel, riad, airport + flight no.…", none: "No thanks", type: "Transport", date: (d: string) => `Pick-up on ${d}` },
  es: { title: "¿Necesita transporte?", desc: "Le recogemos en Marrakech (hotel, riad o aeropuerto) y le llevamos de vuelta.", pickup: "Lugar de recogida", pickupPh: "Hotel, riad, aeropuerto + n.º de vuelo…", none: "No, gracias", type: "Transporte", date: (d: string) => `Recogida el ${d}` },
  it: { title: "Serve un transfer?", desc: "Vi veniamo a prendere a Marrakech (hotel, riad o aeroporto) e vi riaccompagniamo.", pickup: "Luogo di ritiro", pickupPh: "Hotel, riad, aeroporto + n. volo…", none: "No grazie", type: "Transfer", date: (d: string) => `Ritiro il ${d}` },
} as const;
const QTY_LABEL = { fr: "Nombre de tentes", en: "Number of tents", es: "Número de tiendas", it: "Numero di tende" } as const;

const ASSIST_COPY = {
  fr: { total: "Total estimé", noPayment: "Aucun paiement maintenant : vous envoyez une demande et notre équipe vous confirme la disponibilité.", whatsapp: "Vous préférez WhatsApp ? Envoyez cette demande en un clic", waIntro: "Bonjour, je souhaite réserver chez Arabian Desert Home :", adults: "adulte(s)", children: "enfant(s)" },
  en: { total: "Estimated total", noPayment: "No payment now: you send a request and our team confirms availability.", whatsapp: "Prefer WhatsApp? Send this request in one tap", waIntro: "Hello, I would like to book at Arabian Desert Home:", adults: "adult(s)", children: "child(ren)" },
  es: { total: "Total estimado", noPayment: "Sin pago ahora: envía una solicitud y nuestro equipo confirma la disponibilidad.", whatsapp: "¿Prefiere WhatsApp? Envíe esta solicitud con un toque", waIntro: "Hola, me gustaría reservar en Arabian Desert Home:", adults: "adulto(s)", children: "niño(s)" },
  it: { total: "Totale stimato", noPayment: "Nessun pagamento ora: inviate una richiesta e il nostro team conferma la disponibilità.", whatsapp: "Preferite WhatsApp? Inviate questa richiesta con un tocco", waIntro: "Buongiorno, vorrei prenotare presso Arabian Desert Home:", adults: "adulto/i", children: "bambino/i" },
} as const;

export function ReservationContent() {
  const heroRef = useRef(null);
  const heroInView = useInView(heroRef, { once: true });

  const { toast } = useToast();
  const { t, language } = useLanguage();
  const dateFnsLocale = DATE_LOCALES[language];
  const localizeName = (base: string, en?: string, es?: string, it?: string) =>
    pickLocalized(language, base, en, es, it);

  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [manageUrl, setManageUrl] = useState("");
  const isFirstRender = useRef(true);
  const wizardRef = useRef<HTMLElement>(null);

  // Scroll back to the top of the wizard (not the whole page) on every step change.
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    wizardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [step]);

  // Data
  const [suites, setSuites] = useState<Suite[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [dayPasses, setDayPasses] = useState<DayPass[]>([]);
  const [transports, setTransports] = useState<TransportOption[]>([]);
  // Optional transfer, added on top of whatever was chosen (one option, picked up on the first day).
  const [transportId, setTransportId] = useState("");
  const [pickup, setPickup] = useState("");

  // The primary item — one or more tent types (with quantities), one activity, or one Day Pass.
  const [primaryType, setPrimaryType] = useState<PrimaryType>("suite");
  const [tentQuantities, setTentQuantities] = useState<Record<string, number>>({});
  const [checkIn, setCheckIn] = useState<Date | undefined>();
  const [checkOut, setCheckOut] = useState<Date | undefined>();
  const [activityId, setActivityId] = useState("");
  const [dayPassId, setDayPassId] = useState("");
  const [primaryDate, setPrimaryDate] = useState<Date | undefined>();
  const [primaryAdults, setPrimaryAdults] = useState(2);
  const [primaryChildren, setPrimaryChildren] = useState(0);

  // Add-on activities — only offered once a tent stay or a Day Pass has its
  // date(s) set. Never offered on top of another activity, and Day Pass is
  // never offered as an add-on to a tent stay (redundant: tent guests
  // already have full property access).
  const [wantsAddOn, setWantsAddOn] = useState(false);
  const [addOns, setAddOns] = useState<CartItem[]>([]);
  const [addOnActivityId, setAddOnActivityId] = useState("");
  const [addOnDate, setAddOnDate] = useState<Date | undefined>();
  const [addOnAdults, setAddOnAdults] = useState(2);
  const [addOnChildren, setAddOnChildren] = useState(0);

  // Personal info
  const [personal, setPersonal] = useState({ firstName: "", lastName: "", email: "", phone: "" });
  const [specialReqs, setSpecialReqs] = useState("");

  const selectedSuites = suites.filter((s) => (tentQuantities[s.id] ?? 0) > 0);
  const totalTentQty = Object.values(tentQuantities).reduce((sum, q) => sum + q, 0);
  // Union of every selected tent type's closed periods — a date unavailable for
  // any one of them can't work for the combined stay as currently configured.
  const suiteBlockedWindows = selectedSuites.flatMap((s) => toClosureWindows(s.closures));
  // Fewest adults the chosen activity accepts (group-only activities).
  const minAdultsOf = (id: string) => Math.max(1, activities.find((a) => a.id === id)?.minAdults ?? 1);
  const primaryMinAdults = primaryType === "activity" ? minAdultsOf(activityId) : 1;
  const addOnMinAdults = minAdultsOf(addOnActivityId);
  const maxAdults =
    primaryType === "suite"
      ? selectedSuites.length > 0
        ? selectedSuites.reduce((sum, s) => sum + s.maxGuests * (tentQuantities[s.id] ?? 0), 0)
        : 10
      : primaryMinAdults > 1 ? 100 : 20;
  const maxChildren =
    primaryType === "suite"
      ? selectedSuites.length > 0
        ? selectedSuites.reduce((sum, s) => sum + s.maxChildren * (tentQuantities[s.id] ?? 0), 0)
        : 6
      : 10;

  // Picking a group activity raises the party to its minimum; leaving it goes back to two.
  function chooseActivity(id: string) {
    const min = minAdultsOf(id);
    setPrimaryAdults((n) => (min > 1 ? Math.max(n, min) : primaryMinAdults > 1 ? 2 : n));
    setActivityId(id);
  }
  function chooseAddOnActivity(id: string) {
    const min = minAdultsOf(id);
    setAddOnAdults((n) => (min > 1 ? Math.max(n, min) : addOnMinAdults > 1 ? 2 : n));
    setAddOnActivityId(id);
  }

  function setTentQuantity(suiteId: string, qty: number) {
    setTentQuantities((prev) => ({ ...prev, [suiteId]: Math.max(0, qty) }));
  }

  // Clamp guests when the tent selection changes
  useEffect(() => {
    if (primaryType === "suite") {
      if (primaryAdults > maxAdults) setPrimaryAdults(maxAdults);
      if (primaryChildren > maxChildren) setPrimaryChildren(maxChildren);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tentQuantities]);

  useEffect(() => {
    fetch("/api/suites").then((r) => r.json()).then(setSuites).catch(() => {});
    fetch("/api/activities").then((r) => r.json()).then(setActivities).catch(() => {});
    fetch("/api/day-passes").then((r) => r.json()).then(setDayPasses).catch(() => {});
    fetch("/api/transports").then((r) => r.json()).then(setTransports).catch(() => {});
  }, []);

  // A stay chosen on the tents page arrives through the URL (dates, guests, tents):
  // fill the form and open the details step so the visitor only has to confirm.
  const prefilled = useRef(false);
  useEffect(() => {
    if (prefilled.current || suites.length === 0) return;
    prefilled.current = true;
    const query = new URLSearchParams(window.location.search);
    const picks = parseTentPicks(query.get("tents"));
    const stay = readStayFromQuery(query);
    if (picks.length === 0 && !stay.checkIn) return;

    const quantities: Record<string, number> = {};
    for (const pick of picks) {
      const suite = suites.find((s) => s.slug === pick.slug);
      if (suite) quantities[suite.id] = pick.qty;
    }
    const inDate = parseISODay(stay.checkIn);
    const outDate = parseISODay(stay.checkOut);

    setPrimaryType("suite");
    if (Object.keys(quantities).length > 0) setTentQuantities(quantities);
    if (inDate) setCheckIn(inDate);
    if (outDate) setCheckOut(outDate);
    setPrimaryAdults(stay.adults);
    setPrimaryChildren(stay.children);
    setStep(2);
  }, [suites]);

  // Changing the primary type starts a fresh selection — including add-ons,
  // since Day Pass add-ons are only meaningful attached to their own primary.
  function selectPrimaryType(next: PrimaryType) {
    if (next === primaryType) return;
    setPrimaryType(next);
    setTentQuantities({}); setCheckIn(undefined); setCheckOut(undefined);
    setActivityId(""); setDayPassId(""); setPrimaryDate(undefined);
    setPrimaryAdults(2); setPrimaryChildren(0);
    setWantsAddOn(false);
    setAddOns([]); setAddOnActivityId(""); setAddOnDate(undefined);
    setAddOnAdults(2); setAddOnChildren(0);
  }

  // Suggest the primary date as the add-on's starting date once it's known —
  // only as a default; the guest can still change it.
  useEffect(() => {
    if (addOnDate === undefined) {
      if (primaryType === "suite" && checkIn) setAddOnDate(checkIn);
      else if (primaryType === "daypass" && primaryDate) setAddOnDate(primaryDate);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkIn, primaryDate]);

  const isPrimaryValid =
    primaryType === "suite"
      ? totalTentQty > 0 && checkIn !== undefined && checkOut !== undefined
      : primaryType === "activity"
      ? activityId !== "" && primaryDate !== undefined
      : dayPassId !== "" && primaryDate !== undefined;

  // The user checked "add an activity?" but never actually added one to the cart.
  const addOnIncomplete = wantsAddOn && addOns.length === 0;
  const canContinueStep2 = isPrimaryValid && !addOnIncomplete;

  const canAddOn =
    primaryType === "suite" ? checkIn !== undefined :
    primaryType === "daypass" ? primaryDate !== undefined :
    false;

  const isAddOnValid = addOnActivityId !== "" && addOnDate !== undefined;

  function addActivityAddOn() {
    if (!isAddOnValid || !addOnDate) return;
    const act = activities.find((a) => a.id === addOnActivityId);
    if (!act) return;
    const unitPrice = priceForDate(act.price, toWindows(act.seasonalPrices), addOnDate);
    const price = peopleTotal(unitPrice, addOnAdults, addOnChildren, act.childPricePercent);
    setAddOns((c) => [...c, {
      key: `${Date.now()}-${Math.random()}`,
      serviceType: "activity",
      itemId: act.id,
      name: localizeName(act.name, act.nameEn, act.nameEs, act.nameIt),
      date: addOnDate,
      guests: addOnAdults,
      children: addOnChildren,
      price,
      currency: act.currency,
    }]);
    setAddOnActivityId("");
    setAddOnAdults(2);
    setAddOnChildren(0);
    toast({ title: t("booking2.itemAdded") });
  }

  function removeAddOn(key: string) {
    setAddOns((c) => c.filter((item) => item.key !== key));
  }

  /** The primary item(s), in the same shape as an add-on, for review/submit. One entry per selected tent type. */
  function getPrimaryCartItems(): CartItem[] {
    if (primaryType === "suite" && checkIn && checkOut) {
      return selectedSuites.map((suite) => {
        const qty = tentQuantities[suite.id] ?? 0;
        return {
          key: `primary-${suite.id}`,
          serviceType: "suite" as const,
          itemId: suite.id,
          name: localizeName(suite.name, suite.nameEn, suite.nameEs, suite.nameIt),
          checkIn, checkOut,
          quantity: qty,
          guests: primaryAdults, children: primaryChildren,
          price: nightlyTotal(suite.price, toWindows(suite.seasonalPrices), checkIn, checkOut) * qty,
          currency: suite.currency,
        };
      });
    }
    if (primaryType === "activity" && primaryDate) {
      const act = activities.find((a) => a.id === activityId);
      if (!act) return [];
      const unitPrice = priceForDate(act.price, toWindows(act.seasonalPrices), primaryDate);
      return [{
        key: "primary",
        serviceType: "activity",
        itemId: act.id,
        name: localizeName(act.name, act.nameEn, act.nameEs, act.nameIt),
        date: primaryDate,
        quantity: 1,
        guests: primaryAdults, children: primaryChildren,
        price: peopleTotal(unitPrice, primaryAdults, primaryChildren, act.childPricePercent),
        currency: act.currency,
      }];
    }
    if (primaryType === "daypass" && primaryDate) {
      const pass = dayPasses.find((p) => p.id === dayPassId);
      if (!pass) return [];
      const unitPrice = priceForDate(pass.price, toWindows(pass.seasonalPrices), primaryDate);
      return [{
        key: "primary",
        serviceType: "daypass",
        itemId: pass.id,
        name: localizeName(pass.name, pass.nameEn, pass.nameEs, pass.nameIt),
        date: primaryDate,
        quantity: 1,
        guests: primaryAdults, children: primaryChildren,
        price: peopleTotal(unitPrice, primaryAdults, primaryChildren, pass.childPricePercent),
        currency: pass.currency,
      }];
    }
    return [];
  }

  // The transfer is offered once the first day is known, unless the chosen activity already includes it.
  const transportDate = primaryType === "suite" ? checkIn : primaryDate;
  const primaryActivity = primaryType === "activity" ? activities.find((a) => a.id === activityId) : undefined;
  const canAddTransport = transports.length > 0 && transportDate !== undefined && !primaryActivity?.transportIncluded;
  const selectedTransport = canAddTransport ? transports.find((o) => o.id === transportId) : undefined;
  // The night of 31 Dec (and anything dated the 31st) is sold from the New Year's Eve page only.
  useReveillonRedirect(language, { checkIn, checkOut }, [primaryDate, addOnDate, ...addOns.map((a) => a.date)]);
  const router = useRouter();
  const transportCopy = TRANSPORT_COPY[language];

  function getTransportCartItems(): CartItem[] {
    if (!selectedTransport || !transportDate) return [];
    const passengers = primaryAdults + primaryChildren;
    return [{
      key: "transport",
      serviceType: "transport",
      itemId: selectedTransport.id,
      name: localizeName(selectedTransport.name, selectedTransport.nameEn, selectedTransport.nameEs, selectedTransport.nameIt),
      date: transportDate,
      quantity: transportUnits(selectedTransport, passengers),
      guests: primaryAdults,
      children: primaryChildren,
      price: transportTotal(selectedTransport, passengers),
      currency: selectedTransport.currency,
    }];
  }

  const allItems = [...getPrimaryCartItems(), ...addOns, ...getTransportCartItems()];
  const grandTotal = sumMoney(allItems.map((item) => item.price));
  const grandCurrency = allItems[0]?.currency ?? "MAD";

  const isPersonalValid =
    personal.firstName.trim() !== "" &&
    personal.lastName.trim() !== "" &&
    personal.email.trim() !== "" &&
    personal.phone.trim() !== "";

  const handleSubmit = useCallback(async () => {
    setIsSubmitting(true);
    try {
      const payload = {
        ...personal,
        // The language of the page they booked on: their emails and fiche follow it.
        lang: language,
        source: currentLeadSource(),
        specialReqs: specialReqs || undefined,
        items: allItems.map((item) => ({
          serviceType: item.serviceType,
          suiteId: item.serviceType === "suite" ? item.itemId : undefined,
          activityId: item.serviceType === "activity" ? item.itemId : undefined,
          dayPassId: item.serviceType === "daypass" ? item.itemId : undefined,
          transportId: item.serviceType === "transport" ? item.itemId : undefined,
          pickup: item.serviceType === "transport" ? pickup.trim() || undefined : undefined,
          // Calendar days (YYYY-MM-DD), not instants: a local midnight sent as UTC would land
          // on the previous day for visitors east of Greenwich.
          checkIn: item.checkIn ? toISODay(item.checkIn) : undefined,
          checkOut: item.checkOut ? toISODay(item.checkOut) : undefined,
          date: item.date ? toISODay(item.date) : undefined,
          quantity: item.quantity,
          guests: item.guests,
          children: item.children,
        })),
      };

      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const data = await res.json();
        setManageUrl(data.manageUrl ?? "");
        // Conversion: a reservation request reached the server (no-op without cookie consent).
        trackEvent("booking_form_submit", {
          value: data.reservation?.totalAmount,
          currency: data.reservation?.currency,
          items_count: allItems.length,
          service_types: [...new Set(allItems.map((i) => i.serviceType))].join(","),
        });
        setStep(5);
      } else {
        const err = await res.json().catch(() => ({}));
        if (err.code === "reveillon") { router.push(reveillonHref(language)); return; }
        toast({ title: t("booking2.errorTitle"), description: t("booking2.errorDesc"), variant: "destructive" });
      }
    } catch {
      toast({ title: t("booking2.errorTitle"), description: t("booking2.errorDesc"), variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [personal, specialReqs, allItems, language, pickup]);

  const stepLabels = [
    t("booking2.stepService"),
    t("booking2.stepDetails"),
    t("booking2.stepInfo"),
    t("booking2.stepReview"),
    "✓",
  ];

  function resetAll() {
    setStep(1);
    setPersonal({ firstName: "", lastName: "", email: "", phone: "" });
    setPrimaryType("suite");
    setTentQuantities({}); setCheckIn(undefined); setCheckOut(undefined);
    setActivityId(""); setDayPassId(""); setPrimaryDate(undefined);
    setPrimaryAdults(2); setPrimaryChildren(0);
    setWantsAddOn(false);
    setAddOns([]);
    setSpecialReqs("");
    setTransportId(""); setPickup("");
    setManageUrl("");
  }

  // Reassurance under the step buttons: what it costs, that nothing is paid now, and a
  // one-tap WhatsApp alternative carrying the same selection for visitors who won't fill a form.
  const assistCopy = ASSIST_COPY[language];
  const whatsappText = [
    assistCopy.waIntro,
    ...allItems.map((item) => {
      const dates = item.checkIn && item.checkOut
        ? `${format(item.checkIn, "d MMM yyyy", { locale: dateFnsLocale })} → ${format(item.checkOut, "d MMM yyyy", { locale: dateFnsLocale })}`
        : item.date ? format(item.date, "d MMM yyyy", { locale: dateFnsLocale }) : "";
      const people = `${item.guests} ${assistCopy.adults}${item.children > 0 ? ` + ${item.children} ${assistCopy.children}` : ""}`;
      return `• ${item.name}${item.quantity && item.quantity > 1 ? ` × ${item.quantity}` : ""}${dates ? ` — ${dates}` : ""} — ${people}`;
    }),
    allItems.length > 0 ? `${assistCopy.total} : ${formatMoney(grandTotal)} ${grandCurrency}` : "",
  ].filter(Boolean).join("\n");
  const assist = (
    <div className="mt-6 pt-5 border-t border-border/40 space-y-3 text-center">
      {allItems.length > 0 && (
        <p className="text-sm">
          <span className="text-muted-foreground">{assistCopy.total} : </span>
          <span className="mono-number text-amber text-base">{formatMoney(grandTotal)} {grandCurrency}</span>
        </p>
      )}
      <p className="text-xs text-muted-foreground body-editorial">{assistCopy.noPayment}</p>
      <a
        href={`https://wa.me/${BOOKING_WHATSAPP}?text=${encodeURIComponent(whatsappText)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-2 text-sm text-[#128C7E] underline underline-offset-4 hover:opacity-80 cursor-pointer"
      >
        {assistCopy.whatsapp}
      </a>
    </div>
  );

  const serviceTypeLabels: Record<ServiceType, string> = {
    suite: t("booking2.serviceTypeSuiteLabel"),
    activity: t("booking2.serviceTypeActivityLabel"),
    daypass: "Day Pass",
    transport: transportCopy.type,
  };

  return (
    <>
      {/* Hero */}
      {/* Short on phones: the form must start within the first screen. */}
      <section ref={heroRef} className="relative h-[28vh] min-h-[210px] md:h-[50vh] md:min-h-[380px] w-full overflow-hidden">
        <div className="absolute inset-0">
          <img
            src="https://pub-1d9eaf01e84e452a968f82e2aed10777.r2.dev/gallery/DJI_0020-scaled.webp"
            alt="Réservez votre séjour au désert d'Agafay"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 gradient-warm" />
          <div className="absolute inset-0 bg-black/30" />
        </div>
        <div className="absolute inset-0 grain-overlay" />
        <div className="relative z-10 h-full flex flex-col justify-end pb-6 md:pb-20 px-6 md:px-10 max-w-7xl mx-auto">
          <motion.span
            initial={{ opacity: 0, y: 20 }}
            animate={heroInView ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.8, ease: smoothEase }}
            className="luxury-label text-amber/80 mb-3"
          >
            {t("booking2.heroLabel")}
          </motion.span>
          <motion.h1
            initial={{ opacity: 0, y: 40 }}
            animate={heroInView ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 1.2, delay: 0.2, ease: smoothEase }}
            className="heading-display text-white text-4xl sm:text-5xl md:text-6xl"
          >
            {t("booking2.heroTitle1")}{" "}
            <span className="italic text-amber">{t("booking2.heroTitle2")}</span>
          </motion.h1>
        </div>
      </section>

      {/* Form */}
      <section ref={wizardRef} className="relative py-8 md:py-24 px-4 md:px-10 pattern-dots scroll-mt-20 overflow-x-clip pb-28 md:pb-24">
        <div className="max-w-3xl mx-auto">
          {/* Step indicators */}
          <div className="flex items-center justify-center gap-1 sm:gap-2 mb-6 md:mb-12">
            {stepLabels.map((label, i) => {
              const n = i + 1;
              return (
                <div key={n} className="flex items-center">
                  <div className="flex flex-col items-center">
                    <div
                      className={`w-8 h-8 sm:w-10 sm:h-10 flex items-center justify-center rounded-full transition-all duration-400 ${
                        step > n
                          ? "bg-amber text-warm-black shadow-lg shadow-amber/20"
                          : step === n
                          ? "border-2 border-amber text-amber bg-amber/10"
                          : "border border-border text-muted-foreground bg-background/50"
                      }`}
                    >
                      {step > n ? <Check className="w-4 h-4" /> : <span className="text-sm mono-number">{n}</span>}
                    </div>
                    <span className={`text-[9px] tracking-[0.1em] uppercase mt-1.5 hidden sm:block transition-colors duration-300 ${step >= n ? "text-amber" : "text-muted-foreground"}`}>
                      {label}
                    </span>
                  </div>
                  {i < stepLabels.length - 1 && (
                    <div className={`w-4 sm:w-8 md:w-14 h-[2px] mx-1 sm:mx-2 rounded-full transition-colors duration-500 ${step > n ? "bg-amber" : "bg-border"}`} />
                  )}
                </div>
              );
            })}
          </div>

          <AnimatePresence mode="wait">

            {/* ── Step 1: Service type ── */}
            {step === 1 && (
              <motion.div
                key="step1"
                initial={{ opacity: 0, x: 30 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -30 }}
                transition={{ duration: 0.5, ease: smoothEase }}
                className="glass-card card-warm p-5 sm:p-8 md:p-10"
              >
                <h2 className="heading-editorial text-2xl md:text-3xl mb-2">
                  {t("booking2.chooseExperienceTitle")}
                </h2>
                <p className="text-sm text-muted-foreground mb-5 sm:mb-8 body-editorial">
                  {t("booking2.chooseExperienceDesc")}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {(
                    [
                      { type: "suite" as const, icon: Tent, title: t("booking2.serviceTypeTentTitle"), desc: t("booking2.serviceTypeTentDesc") },
                      { type: "activity" as const, icon: Bike, title: t("booking2.serviceTypeActivityTitle"), desc: t("booking2.serviceTypeActivityDesc") },
                      { type: "daypass" as const, icon: Sun, title: "Day Pass", desc: t("booking2.serviceTypeDayPassDesc") },
                    ] as const
                  ).map(({ type, icon: Icon, title, desc }) => (
                    <button
                      key={type}
                      type="button"
                      // One tap chooses and moves on: no second "Continue" tap needed.
                      onClick={() => { selectPrimaryType(type); setStep(2); }}
                      className={`relative p-4 sm:p-6 rounded-2xl text-left transition-all duration-400 cursor-pointer flex sm:block items-center gap-4 ${
                        primaryType === type
                          ? "border-2 border-amber bg-amber/[0.08] shadow-lg shadow-amber/10"
                          : "border border-border/50 bg-background/50 hover:border-amber/30 hover:bg-amber/[0.04]"
                      }`}
                    >
                      <div className={`w-12 h-12 shrink-0 rounded-xl flex items-center justify-center sm:mb-4 transition-all duration-300 ${
                        primaryType === type ? "bg-amber text-warm-black" : "bg-amber/10 border border-amber/15"
                      }`}>
                        <Icon className={`w-6 h-6 ${primaryType === type ? "text-warm-black" : "text-amber"}`} />
                      </div>
                      <div className="min-w-0">
                        <p className="font-serif text-base mb-1">{title}</p>
                        <p className="text-xs text-muted-foreground body-editorial">{desc}</p>
                      </div>
                      {primaryType === type && (
                        <div className="absolute top-3 right-3 w-5 h-5 rounded-full bg-amber flex items-center justify-center">
                          <Check className="w-3 h-3 text-warm-black" />
                        </div>
                      )}
                    </button>
                  ))}
                </div>

                <div className="flex justify-end mt-6 sm:mt-10">
                  <button
                    onClick={() => setStep(2)}
                    className="btn-primary inline-flex items-center gap-2 cursor-pointer"
                  >
                    {t("booking2.continue")}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            )}

            {/* ── Step 2: Item + date + guests, plus optional activity add-ons ── */}
            {step === 2 && (
              <motion.div
                key="step2"
                initial={{ opacity: 0, x: 30 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -30 }}
                transition={{ duration: 0.5, ease: smoothEase }}
                className="glass-card card-warm p-5 sm:p-8 md:p-10"
              >
                <h2 className="heading-editorial text-2xl md:text-3xl mb-2">
                  {t("booking2.bookingDetailsTitle")}
                </h2>
                <p className="text-sm text-muted-foreground mb-5 sm:mb-8 body-editorial">
                  {t("booking2.bookingDetailsDesc")}
                </p>

                <div className="space-y-6">
                  {/* ── Suite flow — multi-select tent types, each with its own quantity ── */}
                  {primaryType === "suite" && (
                    <>
                      {/* Dates first: the tents below then show the price of the chosen nights. */}
                      <div className="grid grid-cols-2 gap-3 md:gap-6">
                        <DatePicker
                          label={t("booking2.checkIn")}
                          value={checkIn}
                          onChange={(d) => {
                            setCheckIn(d);
                            // A departure that no longer follows the arrival becomes the next day.
                            if (d && (!checkOut || checkOut <= d)) {
                              const next = new Date(d);
                              next.setDate(next.getDate() + 1);
                              setCheckOut(next);
                            }
                          }}
                          placeholder={t("booking2.selectDate")}
                          dateFnsLocale={dateFnsLocale}
                          seasonalWindows={toWindows(selectedSuites[0]?.seasonalPrices)}
                          blockedWindows={suiteBlockedWindows}
                          t={t}
                        />
                        <DatePicker
                          label={t("booking2.checkOut")}
                          value={checkOut}
                          onChange={setCheckOut}
                          disableBefore={checkIn ?? new Date()}
                          placeholder={t("booking2.selectDate")}
                          dateFnsLocale={dateFnsLocale}
                          seasonalWindows={toWindows(selectedSuites[0]?.seasonalPrices)}
                          blockedWindows={suiteBlockedWindows}
                          t={t}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className="luxury-label text-xs">
                          {t("booking2.chooseTent")} *
                        </Label>
                        <p className="text-xs text-muted-foreground body-editorial">
                          {t("booking2.multiTentNote")}
                        </p>
                        <div className="space-y-3">
                          {suites.map((suite) => {
                            const name = localizeName(suite.name, suite.nameEn, suite.nameEs, suite.nameIt);
                            const cardPrice = checkIn ? priceForDate(suite.price, toWindows(suite.seasonalPrices), checkIn) : null;
                            const isSeasonal = cardPrice !== null && cardPrice !== suite.price;
                            const qty = tentQuantities[suite.id] ?? 0;
                            // With both dates, show what one tent costs for the whole stay: the
                            // nights can sit in different seasons, so the first night's rate alone misleads.
                            const stayNights = checkIn && checkOut ? nightsBetweenDays(checkIn, checkOut) : 0;
                            const nightRates = stayNights > 0
                              ? Array.from({ length: stayNights }, (_, i) => priceForDate(suite.price, toWindows(suite.seasonalPrices), new Date(calendarDay(checkIn!).getTime() + i * 86_400_000)))
                              : [];
                            const stayTotal = nightRates.reduce((sum, r) => sum + r, 0);
                            const minRate = nightRates.length ? Math.min(...nightRates) : 0;
                            const maxRate = nightRates.length ? Math.max(...nightRates) : 0;
                            return (
                              <div
                                key={suite.id}
                                className={`flex flex-wrap items-center gap-3 sm:gap-4 p-3 sm:p-4 rounded-2xl transition-all duration-300 ${
                                  qty > 0
                                    ? "border-2 border-amber bg-amber/[0.08]"
                                    : "border border-border/50 bg-background/50"
                                }`}
                              >
                                {suite.image && (
                                  <img src={suite.image} alt={name} className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover shrink-0" />
                                )}
                                <div className="flex-1 min-w-0">
                                  <p className="font-serif text-base mb-1">{name}</p>
                                  <p className="text-[10px] text-muted-foreground mb-1">
                                    {t("booking2.wholeTent")}
                                  </p>
                                  {stayNights > 0 ? (
                                    <>
                                      <div className="flex items-baseline gap-1 flex-wrap">
                                        <span className="mono-number text-amber text-base">{stayTotal}</span>
                                        <span className="text-xs text-muted-foreground">{suite.currency} · {STAY_COPY[language].nights(stayNights)}</span>
                                      </div>
                                      <p className="text-[10px] text-muted-foreground">
                                        {minRate === maxRate
                                          ? `${minRate} ${suite.currency}${t("booking2.perNight")}`
                                          : STAY_COPY[language].range(minRate, maxRate, suite.currency)}
                                      </p>
                                      {nightRates.some((r) => r !== suite.price) && (
                                        <p className="text-[10px] text-amber flex items-center gap-1">
                                          <Sparkles className="w-2.5 h-2.5" />{t("booking2.specialRatePrefix")}
                                        </p>
                                      )}
                                    </>
                                  ) : cardPrice === null ? (
                                    <p className="text-[10px] text-amber/80">
                                      {t("booking2.priceAfterDates")}
                                    </p>
                                  ) : (
                                    <>
                                      <div className="flex items-baseline gap-1 flex-wrap">
                                        {suite.originalPrice && !isSeasonal && (
                                          <span className="text-muted-foreground line-through text-xs mono-number">{suite.originalPrice}</span>
                                        )}
                                        <span className="mono-number text-amber text-base">{cardPrice}</span>
                                        <span className="text-xs text-muted-foreground">{suite.currency}{t("booking2.perNight")}</span>
                                      </div>
                                      {isSeasonal && (
                                        <p className="text-[10px] text-amber flex items-center gap-1">
                                          <Sparkles className="w-2.5 h-2.5" />{t("booking2.specialRatePrefix")}
                                        </p>
                                      )}
                                    </>
                                  )}
                                  <div className="flex gap-3 mt-1 text-xs text-muted-foreground">
                                    <span className="flex items-center gap-1"><Users className="w-3 h-3 text-amber/60" />{suite.maxGuests}</span>
                                    <span className="flex items-center gap-1"><Baby className="w-3 h-3 text-amber/60" />{suite.maxChildren}</span>
                                  </div>
                                </div>
                                {/* On a phone the quantity gets its own row, so the name and price keep their width. */}
                                <div className="flex items-center justify-end gap-3 shrink-0 basis-full sm:basis-auto border-t border-border/30 pt-3 sm:border-0 sm:pt-0">
                                  <span className="text-xs text-muted-foreground mr-auto sm:hidden">{QTY_LABEL[language]}</span>
                                  <button
                                    type="button"
                                    aria-label="−"
                                    onClick={() => setTentQuantity(suite.id, qty - 1)}
                                    disabled={qty <= 0}
                                    className="w-10 h-10 rounded-full border border-border/50 hover:border-amber/30 hover:bg-amber/[0.06] flex items-center justify-center transition-all duration-300 disabled:opacity-30 cursor-pointer"
                                  >
                                    <Minus className="w-3 h-3" />
                                  </button>
                                  <span className="text-lg mono-number text-amber w-6 text-center">{qty}</span>
                                  <button
                                    type="button"
                                    onClick={() => setTentQuantity(suite.id, qty + 1)}
                                    className="w-10 h-10 rounded-full border border-border/50 hover:border-amber/30 hover:bg-amber/[0.06] flex items-center justify-center transition-all duration-300 cursor-pointer"
                                  >
                                    <Plus className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                    </>
                  )}

                  {/* ── Activity flow (standalone — no add-ons) ── */}
                  {primaryType === "activity" && (
                    <>
                      <div className="space-y-2">
                        <Label className="luxury-label text-xs">
                          {t("booking2.chooseActivity")} *
                        </Label>
                        <CarouselWrapper>
                          {activities.map((act) => {
                            const name = localizeName(act.name, act.nameEn, act.nameEs, act.nameIt);
                            const cardPrice = primaryDate ? priceForDate(act.price, toWindows(act.seasonalPrices), primaryDate) : null;
                            const isSeasonal = cardPrice !== null && cardPrice !== act.price;
                            return (
                              <button
                                key={act.id}
                                type="button"
                                onClick={() => chooseActivity(act.id)}
                                className={`relative overflow-hidden rounded-2xl text-left transition-all duration-400 cursor-pointer snap-start shrink-0 w-[200px] ${
                                  activityId === act.id
                                    ? "border-2 border-amber bg-amber/[0.08]"
                                    : "border border-border/50 bg-background/50 hover:border-amber/30"
                                }`}
                              >
                                {act.image && (
                                  <img src={act.image} alt={name} className="w-full h-28 object-cover" />
                                )}
                                <div className="p-3">
                                  <p className="font-serif text-sm mb-1">{name}</p>
                                  {act.duration && <p className="text-xs text-muted-foreground">{act.duration}</p>}
                                  <GroupOnlyBadge lang={language} min={act.minAdults} className="mt-1 !px-2 !py-0.5 !text-[10px]" />
                                  {cardPrice === null ? (
                                    <p className="text-[10px] text-amber/80 mt-1">
                                      {t("booking2.priceAfterDates")}
                                    </p>
                                  ) : (
                                    <>
                                      <div className="flex items-baseline gap-1 flex-wrap mt-1">
                                        {act.originalPrice && !isSeasonal && (
                                          <span className="text-muted-foreground line-through text-xs mono-number">{act.originalPrice}</span>
                                        )}
                                        <span className="mono-number text-amber text-base">{cardPrice}</span>
                                        <span className="text-xs text-muted-foreground">{act.currency}{t("booking2.perPerson")}</span>
                                      </div>
                                      {isSeasonal && (
                                        <p className="text-[10px] text-amber flex items-center gap-1">
                                          <Sparkles className="w-2.5 h-2.5" />{t("booking2.specialRatePrefix")}
                                        </p>
                                      )}
                                    </>
                                  )}
                                </div>
                                {activityId === act.id && (
                                  <div className="absolute top-2 right-2 w-5 h-5 rounded-full bg-amber flex items-center justify-center">
                                    <Check className="w-3 h-3 text-warm-black" />
                                  </div>
                                )}
                              </button>
                            );
                          })}
                        </CarouselWrapper>
                      </div>
                      <DatePicker
                        label={t("booking2.preferredDate")}
                        value={primaryDate}
                        onChange={setPrimaryDate}
                        placeholder={t("booking2.selectDate")}
                        dateFnsLocale={dateFnsLocale}
                        seasonalWindows={toWindows(activities.find((a) => a.id === activityId)?.seasonalPrices)}
                        blockedWindows={toClosureWindows(activities.find((a) => a.id === activityId)?.closures)}
                        t={t}
                      />
                    </>
                  )}

                  {/* ── Day Pass flow ── */}
                  {primaryType === "daypass" && (
                    <>
                      <div className="space-y-2">
                        <Label className="luxury-label text-xs">
                          {t("booking2.chooseDayPass")} *
                        </Label>
                        <CarouselWrapper>
                          {dayPasses.map((pass) => {
                            const name = localizeName(pass.name, pass.nameEn, pass.nameEs, pass.nameIt);
                            const cardPrice = primaryDate ? priceForDate(pass.price, toWindows(pass.seasonalPrices), primaryDate) : null;
                            const isSeasonal = cardPrice !== null && cardPrice !== pass.price;
                            return (
                              <button
                                key={pass.id}
                                type="button"
                                onClick={() => setDayPassId(pass.id)}
                                className={`relative overflow-hidden rounded-2xl text-left transition-all duration-400 cursor-pointer snap-start shrink-0 w-[200px] ${
                                  dayPassId === pass.id
                                    ? "border-2 border-amber bg-amber/[0.08]"
                                    : "border border-border/50 bg-background/50 hover:border-amber/30"
                                }`}
                              >
                                {pass.image && (
                                  <img src={pass.image} alt={name} className="w-full h-28 object-cover" />
                                )}
                                <div className="p-3">
                                  <p className="font-serif text-sm mb-1">{name}</p>
                                  {cardPrice === null ? (
                                    <p className="text-[10px] text-amber/80 mt-1">
                                      {t("booking2.priceAfterDates")}
                                    </p>
                                  ) : (
                                    <>
                                      <div className="flex items-baseline gap-1 flex-wrap mt-1">
                                        {pass.originalPrice && !isSeasonal && (
                                          <span className="text-muted-foreground line-through text-xs mono-number">{pass.originalPrice}</span>
                                        )}
                                        <span className="mono-number text-amber text-base">{cardPrice}</span>
                                        <span className="text-xs text-muted-foreground">{pass.currency}{t("booking2.perPerson")}</span>
                                      </div>
                                      {isSeasonal && (
                                        <p className="text-[10px] text-amber flex items-center gap-1">
                                          <Sparkles className="w-2.5 h-2.5" />{t("booking2.specialRatePrefix")}
                                        </p>
                                      )}
                                    </>
                                  )}
                                </div>
                                {dayPassId === pass.id && (
                                  <div className="absolute top-2 right-2 w-5 h-5 rounded-full bg-amber flex items-center justify-center">
                                    <Check className="w-3 h-3 text-warm-black" />
                                  </div>
                                )}
                              </button>
                            );
                          })}
                        </CarouselWrapper>
                      </div>
                      <DatePicker
                        label={t("booking2.preferredDate")}
                        value={primaryDate}
                        onChange={setPrimaryDate}
                        placeholder={t("booking2.selectDate")}
                        dateFnsLocale={dateFnsLocale}
                        seasonalWindows={toWindows(dayPasses.find((p) => p.id === dayPassId)?.seasonalPrices)}
                        blockedWindows={toClosureWindows(dayPasses.find((p) => p.id === dayPassId)?.closures)}
                        t={t}
                      />
                    </>
                  )}

                  {/* Guests counters */}
                  <div className="space-y-1">
                    <Label className="luxury-label text-xs block mb-1">
                      {t("booking2.guestsLabel")}
                      {primaryType === "suite" && selectedSuites.length > 0 && (
                        <span className="ml-2 text-muted-foreground font-normal normal-case">
                          — {t("booking2.maxGuestsPrefix")} {maxAdults} {t("booking2.maxAdultsWord")} · {maxChildren} {t("booking2.maxChildrenWord")}
                        </span>
                      )}
                    </Label>
                    {primaryType === "suite" && (
                      <p className="text-xs text-muted-foreground mb-3 body-editorial">
                        {t("booking2.tentPriceFixedNote")}
                      </p>
                    )}
                    <GroupOnlyBadge lang={language} min={primaryMinAdults} className="mb-3" />
                    <div className="rounded-2xl border border-border/50 bg-background/50 px-4">
                      <Counter
                        value={primaryAdults}
                        min={primaryMinAdults}
                        max={maxAdults}
                        onChange={setPrimaryAdults}
                        label={t("booking2.adults")}
                        icon={Users}
                      />
                      <Counter
                        value={primaryChildren}
                        min={0}
                        max={maxChildren}
                        onChange={setPrimaryChildren}
                        label={t("booking2.children")}
                        icon={Baby}
                      />
                    </div>
                  </div>

                  {/* ── Optional activity add-ons — only after a tent or Day Pass has its date(s) ── */}
                  {canAddOn && (
                    <div className="pt-6 border-t border-border/30 space-y-5">
                      <label className="flex items-start gap-3 cursor-pointer group">
                        <input
                          type="checkbox"
                          checked={wantsAddOn}
                          onChange={(e) => setWantsAddOn(e.target.checked)}
                          className="mt-1 w-4 h-4 rounded border-border/50 text-amber focus:ring-amber cursor-pointer"
                        />
                        <span>
                          <span className="heading-editorial text-lg block mb-1 group-hover:text-amber transition-colors duration-200">
                            {t("booking2.addActivityTitle")}
                          </span>
                          <span className="text-xs text-muted-foreground body-editorial block">
                            {t("booking2.addActivityDesc")}
                          </span>
                        </span>
                      </label>

                      {wantsAddOn && (
                      <>
                      <CarouselWrapper>
                        {activities.map((act) => {
                          const name = localizeName(act.name, act.nameEn, act.nameEs, act.nameIt);
                          const cardPrice = addOnDate ? priceForDate(act.price, toWindows(act.seasonalPrices), addOnDate) : null;
                          const isSeasonal = cardPrice !== null && cardPrice !== act.price;
                          return (
                            <button
                              key={act.id}
                              type="button"
                              onClick={() => chooseAddOnActivity(act.id)}
                              className={`relative overflow-hidden rounded-2xl text-left transition-all duration-400 cursor-pointer snap-start shrink-0 w-[200px] ${
                                addOnActivityId === act.id
                                  ? "border-2 border-amber bg-amber/[0.08]"
                                  : "border border-border/50 bg-background/50 hover:border-amber/30"
                              }`}
                            >
                              {act.image && (
                                <img src={act.image} alt={name} className="w-full h-28 object-cover" />
                              )}
                              <div className="p-3">
                                <p className="font-serif text-sm mb-1">{name}</p>
                                {act.duration && <p className="text-xs text-muted-foreground">{act.duration}</p>}
                                <GroupOnlyBadge lang={language} min={act.minAdults} className="mt-1 !px-2 !py-0.5 !text-[10px]" />
                                {cardPrice !== null && (
                                  <>
                                    <div className="flex items-baseline gap-1 flex-wrap mt-1">
                                      {act.originalPrice && !isSeasonal && (
                                        <span className="text-muted-foreground line-through text-xs mono-number">{act.originalPrice}</span>
                                      )}
                                      <span className="mono-number text-amber text-base">{cardPrice}</span>
                                      <span className="text-xs text-muted-foreground">{act.currency}{t("booking2.perPerson")}</span>
                                    </div>
                                    {isSeasonal && (
                                      <p className="text-[10px] text-amber flex items-center gap-1">
                                        <Sparkles className="w-2.5 h-2.5" />{t("booking2.specialRatePrefix")}
                                      </p>
                                    )}
                                  </>
                                )}
                              </div>
                              {addOnActivityId === act.id && (
                                <div className="absolute top-2 right-2 w-5 h-5 rounded-full bg-amber flex items-center justify-center">
                                  <Check className="w-3 h-3 text-warm-black" />
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </CarouselWrapper>

                      <DatePicker
                        label={t("booking2.preferredDate")}
                        value={addOnDate}
                        onChange={setAddOnDate}
                        placeholder={t("booking2.selectDate")}
                        dateFnsLocale={dateFnsLocale}
                        seasonalWindows={toWindows(activities.find((a) => a.id === addOnActivityId)?.seasonalPrices)}
                        blockedWindows={toClosureWindows(activities.find((a) => a.id === addOnActivityId)?.closures)}
                        t={t}
                      />

                      <GroupOnlyBadge lang={language} min={addOnMinAdults} />
                      <div className="rounded-2xl border border-border/50 bg-background/50 px-4">
                        <Counter value={addOnAdults} min={addOnMinAdults} max={addOnMinAdults > 1 ? 100 : 20} onChange={setAddOnAdults} label={t("booking2.adults")} icon={Users} />
                        <Counter value={addOnChildren} min={0} max={10} onChange={setAddOnChildren} label={t("booking2.children")} icon={Baby} />
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={addActivityAddOn}
                          disabled={!isAddOnValid}
                          className="btn-outline inline-flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                          {t("booking2.addToCart")}
                        </button>
                      </div>

                      <CartList cart={addOns} onRemove={removeAddOn} dateFnsLocale={dateFnsLocale} t={t} hideEmptyState />
                      </>
                      )}
                    </div>
                  )}

                  {/* ── Optional transfer — once the first day is known ── */}
                  {canAddTransport && transportDate && (
                    <div className="pt-6 border-t border-border/30 space-y-4">
                      <div className="flex items-start gap-3">
                        <div className="w-9 h-9 rounded-full bg-amber/10 border border-amber/15 flex items-center justify-center shrink-0">
                          <Car className="w-4 h-4 text-amber" />
                        </div>
                        <div>
                          <p className="heading-editorial text-lg mb-1">{transportCopy.title}</p>
                          <p className="text-xs text-muted-foreground body-editorial">{transportCopy.desc}</p>
                        </div>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {transports.map((opt) => {
                          const passengers = primaryAdults + primaryChildren;
                          const selected = transportId === opt.id;
                          const desc = localizeName(opt.description ?? "", opt.descriptionEn, opt.descriptionEs, opt.descriptionIt);
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              aria-pressed={selected}
                              onClick={() => setTransportId(selected ? "" : opt.id)}
                              className={`relative rounded-2xl p-4 text-left transition-all duration-300 cursor-pointer ${
                                selected ? "border-2 border-amber bg-amber/[0.08]" : "border border-border/50 bg-background/50 hover:border-amber/30"
                              }`}
                            >
                              <p className="font-serif text-sm pr-6">{localizeName(opt.name, opt.nameEn, opt.nameEs, opt.nameIt)}</p>
                              {desc && <p className="text-xs text-muted-foreground mt-1">{desc}</p>}
                              <p className="mt-2 flex items-baseline gap-1 flex-wrap">
                                <span className="mono-number text-amber text-base">{formatMoney(transportTotal(opt, passengers))}</span>
                                <span className="text-xs text-muted-foreground">{opt.currency}</span>
                                {opt.pricing !== "forfait" && (
                                  <span className="text-[11px] text-muted-foreground">· {opt.price} {opt.currency} {transportUnitLabel(opt, language)}</span>
                                )}
                              </p>
                              {selected && (
                                <span className="absolute top-3 right-3 w-5 h-5 rounded-full bg-amber flex items-center justify-center">
                                  <Check className="w-3 h-3 text-warm-black" />
                                </span>
                              )}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          aria-pressed={transportId === ""}
                          onClick={() => setTransportId("")}
                          className={`rounded-2xl p-4 text-sm text-left transition-all duration-300 cursor-pointer ${
                            transportId === "" ? "border-2 border-amber/60 bg-background/50" : "border border-border/50 bg-background/50 hover:border-amber/30"
                          }`}
                        >
                          {transportCopy.none}
                        </button>
                      </div>
                      {selectedTransport && (
                        <div className="space-y-2">
                          <p className="text-xs text-muted-foreground">{transportCopy.date(format(transportDate, "d MMMM yyyy", { locale: dateFnsLocale }))}</p>
                          <Label htmlFor="transportPickup" className="luxury-label text-xs">{transportCopy.pickup}</Label>
                          <Input
                            id="transportPickup"
                            value={pickup}
                            maxLength={200}
                            onChange={(e) => setPickup(e.target.value)}
                            placeholder={transportCopy.pickupPh}
                            className="h-12 text-base rounded-2xl border-border/50 focus:border-amber/50 bg-background/50"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {addOnIncomplete && (
                  <p className="text-xs text-amber text-right mt-4">
                    {t("booking2.addActivityRequiredNote")}
                  </p>
                )}

                <div className="flex justify-between mt-4">
                  <button onClick={() => setStep(1)} className="btn-outline inline-flex items-center gap-2 cursor-pointer">
                    <ArrowLeft className="w-4 h-4" />
                    {t("booking2.back")}
                  </button>
                  <button
                    onClick={() => setStep(3)}
                    disabled={!canContinueStep2}
                    className="btn-primary hidden md:inline-flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {t("booking2.continue")}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
                {assist}
              </motion.div>
            )}

            {/* ── Step 3: Personal Details ── */}
            {step === 3 && (
              <motion.div
                key="step3"
                initial={{ opacity: 0, x: 30 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -30 }}
                transition={{ duration: 0.5, ease: smoothEase }}
                className="glass-card card-warm p-5 sm:p-8 md:p-10"
              >
                <h2 className="heading-editorial text-2xl md:text-3xl mb-2">
                  {t("booking2.yourInfoTitle")}
                </h2>
                <p className="text-sm text-muted-foreground mb-5 sm:mb-8 body-editorial">
                  {t("booking2.yourInfoDesc")}
                </p>

                <div className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <Label htmlFor="firstName" className="luxury-label text-xs">
                        {t("booking2.firstName")} *
                      </Label>
                      <Input
                        id="firstName"
                        autoComplete="given-name"
                        value={personal.firstName}
                        onChange={(e) => setPersonal((p) => ({ ...p, firstName: e.target.value }))}
                        required
                        className="rounded-2xl border-border/50 focus:border-amber/50 bg-background/50 h-12 text-base"
                        placeholder={t("booking2.firstNamePlaceholder")}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="lastName" className="luxury-label text-xs">
                        {t("booking2.lastName")} *
                      </Label>
                      <Input
                        id="lastName"
                        autoComplete="family-name"
                        value={personal.lastName}
                        onChange={(e) => setPersonal((p) => ({ ...p, lastName: e.target.value }))}
                        required
                        className="rounded-2xl border-border/50 focus:border-amber/50 bg-background/50 h-12 text-base"
                        placeholder={t("booking2.lastNamePlaceholder")}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <Label htmlFor="email" className="luxury-label text-xs">Email *</Label>
                      <Input
                        id="email"
                        autoComplete="email"
                        type="email"
                        value={personal.email}
                        onChange={(e) => setPersonal((p) => ({ ...p, email: e.target.value }))}
                        required
                        className="rounded-2xl border-border/50 focus:border-amber/50 bg-background/50 h-12 text-base"
                        placeholder="jean@exemple.com"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="phone" className="luxury-label text-xs">
                        {t("booking2.phone")} *
                      </Label>
                      <Input
                        id="phone"
                        autoComplete="tel"
                        type="tel"
                        value={personal.phone}
                        onChange={(e) => setPersonal((p) => ({ ...p, phone: e.target.value }))}
                        required
                        className="rounded-2xl border-border/50 focus:border-amber/50 bg-background/50 h-12 text-base"
                        placeholder="+212 6XX XXX XXX"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex justify-between gap-3 mt-6 sm:mt-10">
                  <button onClick={() => setStep(2)} className="btn-outline inline-flex items-center gap-2 cursor-pointer">
                    <ArrowLeft className="w-4 h-4" />
                    {t("booking2.back")}
                  </button>
                  <button
                    onClick={() => setStep(4)}
                    disabled={!isPersonalValid}
                    className="btn-primary hidden md:inline-flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {t("booking2.continue")}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
                {assist}
              </motion.div>
            )}

            {/* ── Step 4: Review & Submit ── */}
            {step === 4 && (
              <motion.div
                key="step4"
                initial={{ opacity: 0, x: 30 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -30 }}
                transition={{ duration: 0.5, ease: smoothEase }}
                className="glass-card card-warm p-5 sm:p-8 md:p-10"
              >
                <h2 className="heading-editorial text-2xl md:text-3xl mb-2">
                  {t("booking2.reviewTitle")}
                </h2>
                <p className="text-sm text-muted-foreground mb-5 sm:mb-8 body-editorial">
                  {t("booking2.reviewDesc")}
                </p>

                <div className="space-y-6">
                  <CartList cart={allItems} onRemove={(key) => key === "transport" ? setTransportId("") : key === "primary" ? undefined : removeAddOn(key)} dateFnsLocale={dateFnsLocale} t={t} />

                  <div className="space-y-2">
                    <Label htmlFor="specialReqs" className="luxury-label text-xs">
                      {t("booking2.specialRequests")}{" "}
                      <span className="text-muted-foreground">{t("booking2.specialRequestsOptional")}</span>
                    </Label>
                    <Textarea
                      id="specialReqs"
                      value={specialReqs}
                      onChange={(e) => setSpecialReqs(e.target.value)}
                      rows={3}
                      className="rounded-2xl border-border/50 focus:border-amber/50 bg-background/50 resize-none"
                      placeholder={t("booking2.specialRequestsPlaceholder")}
                    />
                  </div>
                </div>

                <div className="flex justify-between gap-3 mt-6 sm:mt-10">
                  <button onClick={() => setStep(3)} className="btn-outline inline-flex items-center gap-2 cursor-pointer">
                    <ArrowLeft className="w-4 h-4" />
                    {t("booking2.back")}
                  </button>
                  <button
                    onClick={handleSubmit}
                    disabled={allItems.length === 0 || isSubmitting}
                    className="btn-primary hidden md:inline-flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {isSubmitting ? (
                      <>
                        <span className="w-4 h-4 border-2 border-amber/30 border-t-amber rounded-full animate-spin" />
                        {t("booking2.sending")}
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        {t("booking2.sendRequest")}
                      </>
                    )}
                  </button>
                </div>
                {assist}
              </motion.div>
            )}

            {/* ── Step 5: Success ── */}
            {step === 5 && (
              <motion.div
                key="step5"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.6, ease: smoothEase }}
                className="glass-card card-warm p-8 md:p-12 text-center"
              >
                <div className="w-20 h-20 mx-auto mb-8 rounded-full border-2 border-amber/30 bg-amber/10 flex items-center justify-center">
                  <Check className="w-8 h-8 text-amber" />
                </div>
                <h2 className="heading-display text-3xl md:text-4xl mb-4">
                  {t("booking2.thankYouTitle")}
                </h2>
                <p className="text-muted-foreground max-w-md mx-auto mb-10 body-editorial">
                  {t("booking2.thankYouDesc")}
                </p>

                <div className="max-w-md mx-auto glass-card p-6 text-left space-y-3 mb-8">
                  <p className="luxury-label text-amber mb-3">
                    {t("booking2.summary")}
                  </p>
                  {allItems.map((item) => (
                    <div key={item.key} className="flex justify-between text-sm gap-4">
                      <span className="text-muted-foreground">{serviceTypeLabels[item.serviceType]} — {item.name}</span>
                      <span className="text-right shrink-0">{formatMoney(item.price)} {item.currency}</span>
                    </div>
                  ))}
                  <div className="h-px bg-border/30" />
                  <div className="flex justify-between text-sm font-medium">
                    <span className="text-muted-foreground">{t("booking2.summaryTotal")}</span>
                    <span className="text-amber mono-number">{formatMoney(grandTotal)} {grandCurrency}</span>
                  </div>
                </div>

                {manageUrl && (
                  <div className="max-w-md mx-auto mb-10 p-4 rounded-2xl border border-amber/20 bg-amber/[0.04]">
                    <p className="text-xs text-muted-foreground body-editorial mb-3">
                      {t("booking2.manageLinkNote")}
                    </p>
                    <a
                      href={manageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-outline inline-flex items-center gap-2 text-sm cursor-pointer"
                    >
                      {t("booking2.manageLinkButton")}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}

                <button
                  onClick={resetAll}
                  className="btn-outline inline-flex items-center gap-2 cursor-pointer"
                >
                  {t("booking2.newReservation")}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Phone only: the total and the next action stay in reach while the long steps scroll.
              The side paddings leave room for the floating theme and WhatsApp buttons. */}
          {step >= 2 && step <= 4 && (
            <div className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-background/95 backdrop-blur border-t border-border/50 pl-16 pr-20 py-3 flex items-center justify-between gap-2">
              {/* The review step already shows the total; its longer button label needs the room. */}
              <div className={`min-w-0 ${step === 4 ? "hidden" : ""}`}>
                <p className="text-[10px] uppercase tracking-widest text-muted-foreground">{assistCopy.total}</p>
                <p className="mono-number text-amber text-base truncate">
                  {allItems.length > 0 ? `${formatMoney(grandTotal)} ${grandCurrency}` : "—"}
                </p>
              </div>
              <button
                type="button"
                onClick={step === 2 ? () => setStep(3) : step === 3 ? () => setStep(4) : handleSubmit}
                disabled={step === 2 ? !canContinueStep2 : step === 3 ? !isPersonalValid : allItems.length === 0 || isSubmitting}
                className={`btn-primary !px-4 !py-3 !text-[11px] inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${step === 4 ? "flex-1" : ""}`}
              >
                {step === 4 ? t("booking2.sendRequest") : t("booking2.continue")}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </section>
    </>
  );
}

