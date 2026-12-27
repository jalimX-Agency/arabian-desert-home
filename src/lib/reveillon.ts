/**
 * New Year's Eve ("Réveillon sous les étoiles", 31 Dec), every year: shared rules, safe for the
 * browser. The page always shows the edition of the running year; seats, prices and whether it is
 * on sale are set per year from /admin/reveillon (lib/reveillon-settings). The tent packages are
 * priced by a one-night seasonal window on 31 Dec. Prices are in EUR, MAD is indicative.
 */

/** First edition sold on the site. */
export const FIRST_REVEILLON_YEAR = 2026;

/** The edition on show: the running year in Marrakech (UTC+1). The next one takes over on 1 January. */
export function reveillonYear(now = Date.now()): number {
  return new Date(now + 3_600_000).getUTCFullYear();
}
/** The night itself, as "YYYY-MM-DD". */
export const reveillonNight = (year: number) => `${year}-12-31`;
export const reveillonCheckout = (year: number) => `${year + 1}-01-01`;

export const REVEILLON_PATH = "/reveillon-31-decembre";

/** Default seats for the soirée alone (guests who do not sleep at the camp); the admin can
 *  change it from /admin/reveillon. */
export const SOIREE_SEATS = 60;
export const SOIREE_PRICE_EUR = 84;
/** Children pay half; any age, but under-12s must come with an adult. */
export const SOIREE_CHILD_PERCENT = 50;

/** Label of the soirée line on the reservation, fiche and emails; also how seats are counted. */
export const SOIREE_LABEL = "Réveillon 31 décembre — Soirée (dîner, animation, bûche)";
/** A soirée-alone line: the only free lines that take a seat. */
export const isSoireeLine = (item: { serviceType: string; label?: string | null }) => item.serviceType === "custom" && item.label === SOIREE_LABEL;
/** A free line typed by hand that seems to be the soirée: it takes no seat until it is converted. */
export const looksLikeSoiree = (label?: string | null) => !!label && label !== SOIREE_LABEL && /soir[ée]e|r[ée]veillon/i.test(label);

/** Label of the one-night seasonal window that prices the tents on 31 Dec. */
export const REVEILLON_SEASON_LABEL = "Réveillon 31 déc (soirée incluse)";

/** Bookings and promotion stop once the night has started: 17h00 in Marrakech (UTC+1). */
const salesEndMs = (year: number) => Date.UTC(year, 11, 31, 16, 0);
/** Midnight in Marrakech, for the countdown. */
export const reveillonMidnightMs = (year: number) => Date.UTC(year, 11, 31, 23, 0);

/** Ready-to-send WhatsApp message about the night, per site language. */
export const REVEILLON_WHATSAPP_MESSAGE: Record<"fr" | "en" | "es" | "it", string> = {
  fr: "Bonjour, je souhaite réserver le Réveillon du 31 décembre à Arabian Desert Home.",
  en: "Hello, I would like to book New Year's Eve (31 December) at Arabian Desert Home.",
  es: "Hola, me gustaría reservar la Nochevieja (31 de diciembre) en Arabian Desert Home.",
  it: "Buongiorno, vorrei prenotare il Capodanno (31 dicembre) ad Arabian Desert Home.",
};

const MAD_PER_EUR = 10.77;
/** Indicative MAD amount, rounded to the hundred like the printed offer (84 € → 900 MAD). */
export function eurToMad(eur: number): number {
  return Math.round((eur * MAD_PER_EUR) / 100) * 100;
}

/** False from the evening of the 31st until the new year begins. */
export function isBeforeReveillon(now = Date.now()): boolean {
  return now < salesEndMs(reveillonYear(now));
}

export interface ReveillonTent {
  suiteId: string;
  slug: string;
  name: string;
  nameEn: string;
  nameEs: string;
  nameIt: string;
  image: string;
  maxGuests: number;
  /** Price of the night of 31 Dec for the tent, soirée included, in EUR. */
  priceEur: number;
  /** Tents of this type still free that night. */
  left: number;
}

export interface ReveillonOffer {
  /** When these figures were read (ms): the page keeps the most recent ones it has. */
  asOf: number;
  year: number;
  soiree: { priceEur: number; childPercent: number; seats: number; seatsLeft: number };
  tents: ReveillonTent[];
  transport: { id: string; name: string; priceEur: number } | null;
  /** On sale right now. */
  open: boolean;
  /** Not opened (or paused) by the admin while the night is still ahead: prices are not shown. */
  notOnSale: boolean;
}

/**
 * This year's night of 31 Dec is sold only from the New Year's Eve page. A stay "touches" it when it
 * includes that night (check-in on or before the 31st, check-out after it); checking out on the
 * 31st is fine. Anything dated the 31st (activity, day pass, transfer) touches it too.
 * Days are calendar days as "YYYY-MM-DD", so plain string comparison is enough.
 */
export function stayTouchesReveillon(checkIn?: string | null, checkOut?: string | null): boolean {
  if (!checkIn || !checkOut || !isBeforeReveillon()) return false;
  const night = reveillonNight(reveillonYear());
  return checkIn.slice(0, 10) <= night && checkOut.slice(0, 10) > night;
}

export function dayIsReveillon(date?: string | null): boolean {
  return !!date && isBeforeReveillon() && date.slice(0, 10) === reveillonNight(reveillonYear());
}

/** The New Year's Eve page in the visitor's language. */
export function reveillonHref(lang: string): string {
  return lang === "fr" ? REVEILLON_PATH : `/${lang}${REVEILLON_PATH}`;
}

type Lang4 = "fr" | "en" | "es" | "it";
type DayLike = string | Date | null | undefined;
const dayOf = (d: DayLike) => (!d ? null : typeof d === "string" ? d.slice(0, 10) : d.toISOString().slice(0, 10));

/** Marks a tent stay booked as the New Year's Eve package (set by /api/reveillon). */
export const REVEILLON_PACKAGE_NOTE = "Réveillon du 31 décembre inclus";

/**
 * A tent stay sold as the New Year's Eve package (soirée included). A stay over that night booked
 * any other way (Booking.com, before the page existed, by hand) is a plain night: never call it the
 * package on a document.
 */
export function isReveillonPackage(item: { serviceType?: string; experiences?: string | null; checkIn?: DayLike; checkOut?: DayLike }): boolean {
  return (item.serviceType ?? "suite") === "suite" && !!item.experiences?.includes(REVEILLON_PACKAGE_NOTE) && stayIncludesReveillonNight(item.checkIn, item.checkOut);
}

/** Adds or removes the package note, keeping whatever the guest wrote in the same field. */
export function withReveillonPackage(experiences: string | null | undefined, on: boolean): string | null {
  const rest = (experiences ?? "").split(" · ").map((s) => s.trim()).filter((s) => s && s !== REVEILLON_PACKAGE_NOTE);
  const next = on ? [...rest, REVEILLON_PACKAGE_NOTE] : rest;
  return next.length ? next.join(" · ") : null;
}

/** A stay that includes the night of 31 Dec of any year. Unlike stayTouchesReveillon, this stays true after the event: documents must keep saying it. */
export function stayIncludesReveillonNight(checkIn: DayLike, checkOut: DayLike): boolean {
  const a = dayOf(checkIn), b = dayOf(checkOut);
  return !!a && !!b && b > reveillonNight(Number(a.slice(0, 4)));
}

const LINE_COPY: Record<Lang4, {
  soiree: string;
  oneNight: (tent: string) => string;
  longStay: (tent: string) => string;
  includesSoiree: string;
  includesNight: string;
}> = {
  fr: {
    soiree: "Réveillon du 31 décembre · Soirée",
    oneNight: (t) => `Réveillon du 31 décembre · Soirée + nuit en ${t}`,
    longStay: (t) => `${t} · Réveillon du 31 décembre inclus`,
    includesSoiree: "Dîner 4 services servi à table, animation (troupe folklorique, gnawa, danseuses, DJ, cracheurs de feu), boissons sans alcool et bûche du réveillon",
    includesNight: "Soirée du réveillon incluse (dîner 4 services, animation, boissons sans alcool, bûche) + petit-déjeuner du 1er janvier",
  },
  en: {
    soiree: "New Year's Eve, 31 December · Evening",
    oneNight: (t) => `New Year's Eve, 31 December · Evening + night in a ${t}`,
    longStay: (t) => `${t} · New Year's Eve (31 December) included`,
    includesSoiree: "Four-course dinner served at the table, entertainment (folk troupe, gnawa, dancers, DJ, fire-breathers), soft drinks and Yule log",
    includesNight: "New Year's Eve evening included (four-course dinner, entertainment, soft drinks, Yule log) + breakfast on 1 January",
  },
  es: {
    soiree: "Nochevieja, 31 de diciembre · Velada",
    oneNight: (t) => `Nochevieja, 31 de diciembre · Velada + noche en ${t}`,
    longStay: (t) => `${t} · Nochevieja (31 de diciembre) incluida`,
    includesSoiree: "Cena de 4 platos servida en la mesa, animación (grupo folclórico, gnawa, bailarinas, DJ, escupefuegos), bebidas sin alcohol y tronco de Navidad",
    includesNight: "Velada de Nochevieja incluida (cena de 4 platos, animación, bebidas sin alcohol, tronco) + desayuno del 1 de enero",
  },
  it: {
    soiree: "Capodanno, 31 dicembre · Serata",
    oneNight: (t) => `Capodanno, 31 dicembre · Serata + notte in ${t}`,
    longStay: (t) => `${t} · Capodanno (31 dicembre) incluso`,
    includesSoiree: "Cena di 4 portate servita al tavolo, intrattenimento (gruppo folkloristico, gnawa, ballerine, DJ, mangiafuoco), bevande analcoliche e tronchetto",
    includesNight: "Serata di Capodanno inclusa (cena di 4 portate, intrattenimento, bevande analcoliche, tronchetto) + colazione del 1° gennaio",
  },
};

/**
 * How a reservation line reads when it is part of New Year's Eve: the soirée line and any
 * tent stay over the night of 31 Dec get an explicit name and what is included, in the
 * guest's language. Returns null for every other line, which keeps its usual name.
 */
export function reveillonLine(
  item: { serviceType: string; label?: string | null; experiences?: string | null; checkIn?: DayLike; checkOut?: DayLike },
  tentName: string,
  lang: string,
): { name: string; includes: string } | null {
  const t = LINE_COPY[(lang in LINE_COPY ? lang : "fr") as Lang4];
  if (item.serviceType === "custom" && item.label === SOIREE_LABEL) return { name: t.soiree, includes: t.includesSoiree };
  if (isReveillonPackage(item)) {
    const nights = Math.round((Date.parse(dayOf(item.checkOut)!) - Date.parse(dayOf(item.checkIn)!)) / 86_400_000);
    return { name: nights <= 1 ? t.oneNight(tentName) : t.longStay(tentName), includes: t.includesNight };
  }
  return null;
}
