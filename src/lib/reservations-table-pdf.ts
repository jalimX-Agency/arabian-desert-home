import type { Booking, Reservation } from "@prisma/client";
import { escapeHtml, getLogoDataUri } from "@/lib/fiche-pdf";
import { formatMoney, sumMoney } from "@/lib/money";
import { calendarDay, dayKey, nightsBetweenDays } from "@/lib/calendar-day";
import { reveillonLine } from "@/lib/reveillon";
import { balanceDue } from "@/lib/payments";
import { guestNotes } from "@/lib/system-notes";

export type TableBooking = Booking & {
  suite?: { name: string } | null;
  activity?: { name: string } | null;
  dayPass?: { name: string } | null;
  reservation?: (Pick<Reservation, "id" | "channel" | "specialReqs"> & Partial<Pick<Reservation, "totalAmount" | "currency" | "discount" | "depositAmount">> & {
    payments?: { amount: number; method: string }[];
  }) | null;
};

const METHOD_LABEL: Record<string, string> = {
  bank_transfer: "virement", cash: "espèces", card: "carte", booking_com: "Booking.com", other: "autre",
};

/** Where the money of a reservation stands: total, received (and how), left to collect. */
interface Money { total: number; paid: number; balance: number; currency: string; methods: string[]; discount: number; deposit: number | null }
function moneyOf(b: TableBooking): Money | null {
  const r = b.reservation;
  if (!r || r.totalAmount === undefined || r.totalAmount === null) return null;
  const pays = r.payments ?? [];
  const paid = sumMoney(pays.map((p) => p.amount));
  return {
    total: r.totalAmount, paid, balance: balanceDue(r.totalAmount, paid), currency: r.currency ?? b.currency,
    methods: [...new Set(pays.map((p) => METHOD_LABEL[p.method] ?? p.method))], discount: r.discount ?? 0, deposit: r.depositAmount ?? null,
  };
}

const CHANNEL_LABEL: Record<string, string> = {
  website: "Site web",
  email: "Email",
  whatsapp: "WhatsApp",
  "booking.com": "Booking.com",
  expedia: "Expedia",
  "trip.com": "Trip.com",
};
const STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: "En attente", cls: "st-pending" },
  awaiting_payment: { label: "Paiement en attente", cls: "st-pending" },
  payment_review: { label: "Paiement à vérifier", cls: "st-pending" },
  confirmed: { label: "Confirmée", cls: "st-confirmed" },
  cancelled: { label: "Annulée", cls: "st-cancelled" },
};

/** Stay dates are calendar days: read them in UTC so the server never shifts them. */
function fmtDate(d: Date): string {
  return calendarDay(d).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
}

function fmtDayHeading(d: Date): string {
  const s = calendarDay(d).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function fmtMoney(amount: number, currency: string): string {
  return `${formatMoney(amount)} ${currency}`;
}

function serviceName(b: TableBooking): string {
  const plain = b.serviceType === "custom"
    ? b.label || "Prestation"
    : b.suite?.name ?? b.activity?.name ?? b.dayPass?.name ?? "—";
  // New Year's Eve package lines say so, like on the guest's documents.
  const base = reveillonLine(b, plain, "fr")?.name ?? plain;
  return b.quantity > 1 ? `${base} × ${b.quantity}` : base;
}

export function refOf(b: TableBooking): string {
  return `ADH-${(b.reservation?.id ?? b.id).slice(-8).toUpperCase()}`;
}

/** The day a line happens: arrival for a tent, the date otherwise (null when undated). */
export function startOf(b: Pick<Booking, "checkIn" | "date">): Date | null {
  const d = b.checkIn ?? b.date;
  return d ? calendarDay(d) : null;
}

/** The day a line is planned on. An undated line (transfer, lunch… added by hand) goes with
 *  its reservation: on that reservation's first dated day. */
function planningDays(bookings: TableBooking[]): (b: TableBooking) => Date | null {
  const firstDay = new Map<string, number>();
  for (const b of bookings) {
    const d = startOf(b);
    if (!d) continue;
    const r = refOf(b);
    firstDay.set(r, Math.min(firstDay.get(r) ?? Infinity, d.getTime()));
  }
  return (b) => startOf(b) ?? (firstDay.has(refOf(b)) ? new Date(firstDay.get(refOf(b))!) : null);
}

/** Placeholders some channels put in contact fields ("-", "--", "n/a"). */
export function realContact(value: string | null | undefined): string | null {
  const v = (value ?? "").trim();
  return v && !/^[-–—_.\s]*$|^n\/?a$/i.test(v) ? v : null;
}

/**
 * Chronological order for a planning: by the day each line happens (tent arrival or
 * activity date), then by reservation so a family's lines stay together on that day,
 * then tents before activities. Undated lines go last.
 */
export function sortForPlanning(bookings: TableBooking[]): TableBooking[] {
  const typeRank: Record<string, number> = { suite: 0, daypass: 1, activity: 2, custom: 3 };
  const day = planningDays(bookings);
  return [...bookings].sort((a, b) => {
    const da = day(a)?.getTime() ?? Infinity;
    const db = day(b)?.getTime() ?? Infinity;
    if (da !== db) return da - db;
    const ra = refOf(a), rb = refOf(b);
    if (ra !== rb) return ra < rb ? -1 : 1;
    return (typeRank[a.serviceType] ?? 9) - (typeRank[b.serviceType] ?? 9);
  });
}

const CURRENCY: Record<string, string> = { EUR: "€", MAD: "DH" };
const short = (amount: number, currency: string) => `${formatMoney(amount)} ${CURRENCY[currency] ?? currency}`;
const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;
const shortDay = (d: Date) => calendarDay(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
const isTransfer = (b: TableBooking) => b.serviceType === "custom" && /transfert|transport/i.test(b.label ?? "");
const tentName = (b: TableBooking) => (b.suite?.name ?? "Tente").replace(/^Tente\s+/i, "");

/** Short name of an activity, Day Pass or free line. */
function extraName(b: TableBooking): string {
  const name = serviceName({ ...b, quantity: 1 });
  return /^Réveillon.*Soirée$/.test(name) ? "Soirée du 31" : name;
}

/** People on a line (the quantity when it has no head count). */
const headcount = (b: TableBooking) => b.guests + b.children || b.quantity;
const isPackage = (b: TableBooking) => b.serviceType === "suite" && serviceName(b).startsWith("Réveillon");

function tally(lines: TableBooking[], name: (b: TableBooking) => string, count: (b: TableBooking) => number): string {
  const map = new Map<string, number>();
  for (const b of lines) map.set(name(b), (map.get(name(b)) ?? 0) + count(b));
  return [...map].sort(([x], [y]) => x.localeCompare(y, "fr")).map(([n, c]) => `<span class="chip">${escapeHtml(n)} <b>${c}</b></span>`).join("");
}

/** Who comes: the tents' guests added up, else the largest line. A transfer counts every seat
 *  as a passenger, children included, so it is only used when there is nothing else. */
function partyOf(lines: TableBooking[]): { adults: number; kids: number } {
  const tents = lines.filter((b) => b.serviceType === "suite");
  if (tents.length) return { adults: tents.reduce((n, b) => n + b.guests, 0), kids: tents.reduce((n, b) => n + b.children, 0) };
  const rest = lines.filter((b) => !isTransfer(b));
  const base = rest.length ? rest : lines;
  return { adults: Math.max(...base.map((b) => b.guests)), kids: Math.max(...base.map((b) => b.children)) };
}

/** Everything one reservation has on one day: one row of the planning. */
function guestRow(lines: TableBooking[], billed: Set<string>): string {
  const live = lines.filter((b) => b.status !== "cancelled");
  const used = live.length ? live : lines;
  const first = used[0];
  const tents = used.filter((b) => b.serviceType === "suite");
  const transfers = used.filter(isTransfer);
  const extras = used.filter((b) => b.serviceType !== "suite" && !isTransfer(b));

  const name = [realContact(first.firstName), realContact(first.lastName)].filter(Boolean).join(" ") || "—";
  const phone = realContact(first.phone);
  const channel = CHANNEL_LABEL[first.reservation?.channel ?? "website"] ?? "Site web";
  const waiting = used.find((b) => b.status !== "confirmed");
  const flag = waiting ? `<span class="flag ${live.length ? "" : "off"}">${escapeHtml(STATUS[waiting.status]?.label ?? waiting.status)}</span>` : "";

  const { adults, kids } = partyOf(used);

  const tentCell = tents.map((b) => {
    const nights = b.checkIn && b.checkOut ? Math.max(1, nightsBetweenDays(b.checkIn, b.checkOut)) : 0;
    return `<div class="tent">${escapeHtml(tentName(b))}${b.quantity > 1 ? ` × ${b.quantity}` : ""}</div>${isPackage(b) ? `<div class="with">+ avec soirée du 31</div>` : ""}${nights ? `<div class="sub">${plural(nights, "nuit")} → départ ${shortDay(b.checkOut!)}</div>` : ""}`;
  }).join("");

  const extraLines = extras.map((b) => {
    const count = headcount(b);
    return `<div class="extra">${escapeHtml(extraName(b))} <b>— ${count} pers.</b></div>`;
  });

  const transferCell = transfers.map((b) => {
    const place = (b.label ?? "").split(/Prise en charge\s*:\s*/i)[1];
    return place ? `<div class="pickup">${escapeHtml(place)}</div>` : `<div class="tbc">Lieu à confirmer</div>`;
  }).join("");

  // The balance belongs to the reservation: write it on its first day only.
  const repeat = billed.has(refOf(first));
  billed.add(refOf(first));
  const money = moneyOf(first);
  const payment = repeat
    ? `<span class="sub">déjà compté le 1er jour</span>`
    : !money || !live.length
    ? `<span class="sub">—</span>`
    : money.balance > 0
      ? `<div class="sub">Reste</div><div class="due">${escapeHtml(short(money.balance, money.currency))}</div><div class="sub">${money.paid > 0 ? `déjà reçu ${escapeHtml(short(money.paid, money.currency))}` : `rien reçu`}</div>`
      : `<div class="paid">Payé</div><div class="sub">${escapeHtml(short(money.total, money.currency))}</div>`;

  const notes = guestNotes(first.reservation?.specialReqs ?? first.specialReqs).replace(/\s*\n\s*/g, " · ");
  const empty = `<span class="none">—</span>`;

  return `
    <tbody class="guest${live.length ? "" : " cancelled"}">
      <tr>
        <td><div class="name">${escapeHtml(name)}</div><div class="sub">${[phone ? escapeHtml(phone) : "", escapeHtml(channel)].filter(Boolean).join(" · ")}</div>${flag}</td>
        <td class="pers"><b>${adults + kids}</b>${kids ? `<div class="sub">${adults} ad. + ${kids} enf.</div>` : ""}</td>
        <td>${tentCell || empty}</td>
        <td>${extraLines.join("") || empty}</td>
        <td>${transferCell || empty}</td>
        <td class="money">${payment}</td>
      </tr>
      ${notes ? `<tr><td></td><td colspan="5" class="note"><b>Note :</b> ${escapeHtml(notes.length > 300 ? `${notes.slice(0, 300)}…` : notes)}</td></tr>` : ""}
    </tbody>`;
}

export function buildReservationsTableHtml(bookings: TableBooking[], scopeLabel: string): string {
  const active = bookings.filter((b) => b.status !== "cancelled");
  const reservationCount = new Set(active.map(refOf)).size;

  // Money per reservation (each counted once), live reservations only, split by currency.
  const perRes = new Map<string, Money>();
  for (const b of active) { const m = moneyOf(b); if (m) perRes.set(refOf(b), m); }
  const byCur = (pick: (m: Money) => number) => {
    const map = new Map<string, number[]>();
    for (const m of perRes.values()) map.set(m.currency, [...(map.get(m.currency) ?? []), pick(m)]);
    return map.size ? [...map].map(([cur, list]) => short(sumMoney(list), cur)).join(" + ") : "—";
  };

  const dated = bookings.map(startOf).filter((d): d is Date => d !== null).map((d) => d.getTime());
  const period = dated.length ? `${fmtDate(new Date(Math.min(...dated)))} → ${fmtDate(new Date(Math.max(...dated)))}` : "";

  const planned = planningDays(bookings);
  const days = new Map<string, TableBooking[]>();
  for (const b of bookings) {
    const d = planned(b);
    const key = d ? dayKey(d) : "undated";
    days.set(key, [...(days.get(key) ?? []), b]);
  }

  const billed = new Set<string>();
  const sections = [...days].map(([key, lines]) => {
    const live = lines.filter((b) => b.status !== "cancelled");
    const guests = new Map<string, TableBooking[]>();
    for (const b of lines) guests.set(refOf(b), [...(guests.get(refOf(b)) ?? []), b]);
    // Guests sleeping at the camp first, grouped by tent type; then the others by name.
    const rank = (g: TableBooking[]) => {
      const tent = g.find((b) => b.serviceType === "suite");
      return `${tent ? `0${tentName(tent)}` : "1"} ${g[0].firstName}`;
    };
    const ordered = [...guests.values()].sort((a, b) => rank(a).localeCompare(rank(b), "fr"));

    const people = [...guests.values()].reduce((n, g) => {
      const l = g.filter((b) => b.status !== "cancelled");
      if (!l.length) return n;
      const { adults, kids } = partyOf(l);
      return n + adults + kids;
    }, 0);
    const tents = live.filter((b) => b.serviceType === "suite");
    const tentCount = tents.reduce((n, b) => n + Math.max(1, b.quantity), 0);
    const extras = live.filter((b) => b.serviceType !== "suite" && !isTransfer(b));
    // Tents whose package includes the New Year's Eve party are told apart from the party-only guests.
    const packages = tents.filter(isPackage);
    const transfers = live.filter(isTransfer);
    const box = (label: string, value: string, detail = "") => `<div class="box"><div class="lbl">${label}</div><div class="val">${value}</div>${detail ? `<div class="det">${detail}</div>` : ""}</div>`;
    const summary = [
      tentCount ? box("Tentes", String(tentCount), tally(tents, tentName, (b) => Math.max(1, b.quantity))
        + (packages.length ? `<div class="with">dont ${plural(packages.reduce((n, b) => n + Math.max(1, b.quantity), 0), "tente")} avec soirée (${packages.reduce((n, b) => n + headcount(b), 0)} pers.)</div>` : "")) : "",
      ...[...new Set(extras.map(extraName))].sort((x, y) => x.localeCompare(y, "fr")).map((n) => {
        const count = extras.filter((b) => extraName(b) === n).reduce((k, b) => k + headcount(b), 0);
        return box(escapeHtml(n === "Soirée du 31" && packages.length ? "Soirée du 31 (sans tente)" : n), `${count} <small>pers.</small>`);
      }),
      transfers.length ? box("Transfert", `${transfers.reduce((n, b) => n + b.guests + b.children, 0)} <small>pers.</small>`, plural(transfers.length, "prise") + " en charge") : "",
    ].join("");

    return `
      <table>
        <colgroup><col style="width:20%"><col style="width:9%"><col style="width:15%"><col style="width:24%"><col style="width:19%"><col style="width:13%"></colgroup>
        <thead>
          <tr class="day"><th colspan="6"><span>${escapeHtml(key === "undated" ? "Sans date" : fmtDayHeading(new Date(key)))}</span><small>${plural(people, "personne")}</small></th></tr>
          ${summary ? `<tr class="summary"><th colspan="6"><div class="boxes">${summary}</div></th></tr>` : ""}
          <tr class="cols"><th>Client</th><th class="pers">Personnes</th><th>Tente (nuit)</th><th>Prestations</th><th>Transfert — prise en charge</th><th class="money">Paiement</th></tr>
        </thead>
        ${ordered.map((g) => guestRow(g, billed)).join("")}
      </table>`;
  }).join("");

  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap">
<style>
  @page { size: A4 landscape; margin: 9mm 9mm 12mm; }
  * { box-sizing:border-box; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
  body { margin:0; color:#111; font-family:"Inter","Segoe UI",sans-serif; font-size:10pt; line-height:1.35; }
  header { display:flex; align-items:center; justify-content:space-between; margin-bottom:10px; }
  header img { height:32px; }
  header h1 { font-size:16pt; margin:0; }
  .meta { text-align:right; color:#444; font-size:9pt; }
  .meta b { color:#111; }
  table { width:100%; border-collapse:collapse; table-layout:fixed; margin-bottom:16px; border:1.5px solid #111; }
  thead { display:table-header-group; }
  th, td { text-align:left; vertical-align:top; overflow-wrap:anywhere; }
  tr.day th { background:#111; color:#fff; padding:7px 10px; font-size:13.5pt; }
  tr.day small { float:right; font-size:11pt; font-weight:700; color:#f3cf7a; padding-top:2px; }
  tr.summary th { background:#f4ecd8; padding:7px 8px; font-weight:400; border-bottom:1.5px solid #111; }
  .boxes { display:flex; flex-wrap:wrap; gap:6px; }
  .box { background:#fff; border:1px solid #c9bfa6; border-radius:5px; padding:3px 10px 4px; min-width:100px; }
  .box .lbl { font-size:8pt; font-weight:700; text-transform:uppercase; letter-spacing:.04em; color:#5b5245; }
  .box .val { font-size:15pt; font-weight:700; line-height:1.15; }
  .box .val small { font-size:9pt; font-weight:600; }
  .box .det { font-size:9pt; color:#333; }
  .box .det .with { display:table; margin-top:3px; }
  .chip { margin-right:10px; white-space:nowrap; }
  tr.cols th { font-size:8.5pt; text-transform:uppercase; letter-spacing:.04em; color:#111; background:#e6dcc3; padding:5px 8px; border:1px solid #a89f8a; }
  tbody.guest { page-break-inside:avoid; }
  tbody.guest td { padding:5px 8px; border:1px solid #b9b1a0; }
  tbody.guest tr + tr td { border-top:0; }
  tbody.guest:nth-of-type(even) td { background:#faf7ef; }
  tbody.cancelled { color:#888; text-decoration:line-through; }
  .name { font-weight:700; font-size:11pt; }
  .sub { color:#4f4a42; font-size:8.5pt; font-weight:400; }
  .none { color:#bbb; }
  .pers { text-align:center; }
  .pers b { font-size:16pt; line-height:1.1; }
  .tent { font-weight:700; font-size:11.5pt; color:#7a4b06; }
  .with { display:inline-block; margin:2px 0; padding:1px 6px; border-radius:4px; background:#ead7ff; color:#4b2380; font-size:8.5pt; font-weight:700; }
  .extra { margin-bottom:2px; }
  .pickup { font-weight:700; color:#0f5a52; }
  .tbc { font-weight:700; color:#b3261e; }
  th.money, td.money { text-align:right; }
  .due { font-weight:700; font-size:12pt; color:#b3400a; }
  .paid { font-weight:700; font-size:12pt; color:#1b6e3c; }
  .flag { display:inline-block; margin-top:3px; padding:1px 6px; border-radius:4px; background:#fde3b8; color:#6d4105; font-size:8pt; font-weight:700; }
  .flag.off { background:#eee; color:#666; }
  td.note { background:#fff3c4 !important; font-size:9pt; }
  .totals { display:flex; justify-content:flex-end; gap:28px; background:#f4ecd8; border:1px solid #c9bfa6; border-radius:5px; padding:6px 12px; margin-bottom:12px; font-size:11pt; }
  .totals span { color:#444; margin-right:6px; }
</style></head>
<body>
  <header>
    <div style="display:flex;align-items:center;gap:12px">
      <img src="${getLogoDataUri()}" alt="Arabian Desert Home">
      <h1>Planning</h1>
    </div>
    <div class="meta">
      <div><b>${escapeHtml(scopeLabel)}</b>${period ? ` — ${escapeHtml(period)}` : ""} · ${plural(reservationCount, "réservation")}</div>
      <div>Généré le ${escapeHtml(new Date().toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short", timeZone: "Africa/Casablanca" }))}</div>
    </div>
  </header>
  <div class="totals">
    <div><span>Total</span><b>${escapeHtml(byCur((m) => m.total))}</b></div>
    <div><span>Déjà reçu</span><b>${escapeHtml(byCur((m) => m.paid))}</b></div>
    <div><span>Reste à encaisser</span><b>${escapeHtml(byCur((m) => m.balance))}</b></div>
  </div>
  ${sections}
</body></html>`;
}

/** Page numbers in the PDF footer (Chrome's header/footer template). */
export const TABLE_PDF_FOOTER = `<div style="width:100%;font-size:8px;color:#9c8e72;padding:0 10mm;display:flex;justify-content:space-between;font-family:Segoe UI,sans-serif">
  <span>Arabian Desert Home — Planning des réservations</span>
  <span>Page <span class="pageNumber"></span> / <span class="totalPages"></span></span>
</div>`;
