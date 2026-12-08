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
  return [...map].sort(([x], [y]) => x.localeCompare(y, "fr")).map(([n, c]) => `${escapeHtml(n)} <b>${c}</b>`).join("<i></i>");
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
    return `<div class="tent">${escapeHtml(tentName(b))}${b.quantity > 1 ? ` × ${b.quantity}` : ""}</div>${nights ? `<div class="sub">${plural(nights, "nuit")} → ${shortDay(b.checkOut!)}</div>` : ""}`;
  }).join("");

  const extraLines = extras.map((b) => {
    const count = headcount(b);
    return `<div>${escapeHtml(extraName(b))}${count > 1 ? ` <b>× ${count}</b>` : ""}</div>`;
  });
  // The New Year's Eve tent package includes the party: say it where the party is read.
  if (tents.some(isPackage)) extraLines.unshift("<div>Soirée du 31 <span class=\"sub\">(avec la tente)</span></div>");

  const transferCell = transfers.map((b) => {
    const place = (b.label ?? "").split(/Prise en charge\s*:\s*/i)[1];
    return `<div class="pickup">${place ? escapeHtml(place) : "Lieu à confirmer"}</div>`;
  }).join("");

  // The balance belongs to the reservation: write it on its first day only.
  const repeat = billed.has(refOf(first));
  billed.add(refOf(first));
  const money = moneyOf(first);
  const payment = repeat
    ? `<span class="sub">voir 1er jour</span>`
    : !money || !live.length
    ? `<span class="sub">—</span>`
    : money.balance > 0
      ? `<div class="due">${escapeHtml(short(money.balance, money.currency))}</div><div class="sub">${money.paid > 0 ? `reçu ${escapeHtml(short(money.paid, money.currency))}` : `sur ${escapeHtml(short(money.total, money.currency))}`}</div>`
      : `<div class="paid">Payé</div><div class="sub">${escapeHtml(short(money.total, money.currency))}</div>`;

  const notes = guestNotes(first.reservation?.specialReqs ?? first.specialReqs).replace(/\s*\n\s*/g, " · ");
  const empty = `<span class="none">—</span>`;

  return `
    <tbody class="guest${live.length ? "" : " cancelled"}">
      <tr>
        <td><div class="name">${escapeHtml(name)}</div><div class="sub">${[phone ? escapeHtml(phone) : "", escapeHtml(channel)].filter(Boolean).join(" · ")}</div>${flag}</td>
        <td class="pers"><b>${adults}</b>${kids ? `<div class="sub">+${kids} enf.</div>` : ""}</td>
        <td>${tentCell || empty}</td>
        <td>${extraLines.join("") || empty}</td>
        <td>${transferCell || empty}</td>
        <td class="money">${payment}</td>
      </tr>
      ${notes ? `<tr><td></td><td colspan="5" class="note">${escapeHtml(notes.length > 300 ? `${notes.slice(0, 300)}…` : notes)}</td></tr>` : ""}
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
    // The party count includes the guests whose tent package comes with it.
    const party = [...extras, ...tents.filter(isPackage)];
    const transfers = live.filter(isTransfer);
    const summary = [
      tentCount ? `<div><em>${plural(tentCount, "tente")}</em>${tally(tents, tentName, (b) => Math.max(1, b.quantity))}</div>` : "",
      party.length ? `<div><em>Prestations</em>${tally(party, (b) => (isPackage(b) ? "Soirée du 31" : extraName(b)), headcount)}</div>` : "",
      transfers.length ? `<div><em>Transfert</em><b>${transfers.reduce((n, b) => n + b.guests + b.children, 0)}</b> pers. · ${plural(transfers.length, "prise")} en charge</div>` : "",
    ].join("");

    return `
      <table>
        <colgroup><col style="width:21%"><col style="width:7%"><col style="width:15%"><col style="width:25%"><col style="width:21%"><col style="width:11%"></colgroup>
        <thead>
          <tr class="day"><th colspan="6"><span>${escapeHtml(key === "undated" ? "Sans date" : fmtDayHeading(new Date(key)))}</span><small>${plural(people, "personne")}</small></th></tr>
          ${summary ? `<tr class="summary"><th colspan="6">${summary}</th></tr>` : ""}
          <tr class="cols"><th>Client</th><th class="pers">Pers.</th><th>Tente</th><th>Prestations</th><th>Transfert</th><th class="money">À encaisser</th></tr>
        </thead>
        ${ordered.map((g) => guestRow(g, billed)).join("")}
      </table>`;
  }).join("");

  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap">
<style>
  @page { size: A4 landscape; margin: 10mm 10mm 13mm; }
  * { box-sizing:border-box; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
  body { margin:0; color:#1c1a17; font-family:"Inter","Segoe UI",sans-serif; font-size:9pt; line-height:1.35; }
  header { display:flex; align-items:center; justify-content:space-between; margin-bottom:12px; }
  header img { height:30px; }
  header h1 { font-size:14pt; margin:0; }
  .meta { text-align:right; color:#6b655b; font-size:8pt; }
  .meta b { color:#1c1a17; }
  table { width:100%; border-collapse:collapse; table-layout:fixed; margin-bottom:14px; }
  thead { display:table-header-group; }
  th, td { text-align:left; vertical-align:top; overflow-wrap:anywhere; }
  tr.day th { background:#1c1a17; color:#fff; padding:6px 9px; font-size:12pt; }
  tr.day small { float:right; font-size:9pt; font-weight:500; color:#e8c988; padding-top:2px; }
  tr.summary th { background:#f6efdd; padding:5px 9px; font-weight:400; }
  tr.summary div { margin:1px 0; }
  tr.summary em { display:inline-block; width:82px; font-style:normal; font-weight:700; }
  tr.summary i { display:inline-block; width:18px; }
  tr.cols th { font-size:7.5pt; text-transform:uppercase; letter-spacing:.08em; color:#7d766a; padding:4px 9px; border-bottom:1.5px solid #1c1a17; }
  tbody.guest { page-break-inside:avoid; border-bottom:1px solid #d9d3c6; }
  tbody.guest td { padding:6px 9px; }
  tbody.guest tr + tr td { padding-top:0; }
  tbody.guest td + td { border-left:1px solid #eee9dd; }
  tbody.guest tr + tr td + td { border-left:0; }
  tbody.cancelled { color:#9a948a; text-decoration:line-through; }
  .name { font-weight:700; font-size:9.5pt; }
  .sub { color:#7d766a; font-size:7.5pt; font-weight:400; }
  .none { color:#c9c2b4; }
  .pers { text-align:center; }
  .pers b { font-size:12pt; }
  .tent { font-weight:700; font-size:10.5pt; color:#8a5a10; }
  .pickup { font-weight:600; color:#1f5f5a; }
  th.money, td.money { text-align:right; }
  .due { font-weight:700; font-size:10.5pt; color:#a8480a; }
  .paid { font-weight:700; color:#1e6b3f; }
  .flag { display:inline-block; margin-top:3px; padding:1px 6px; border-radius:4px; background:#fde3b8; color:#7a4a06; font-size:7pt; font-weight:700; }
  .flag.off { background:#eee; color:#777; }
  td.note { background:#fff6d9; font-size:8pt; border-radius:4px; }
  .totals { display:flex; justify-content:flex-end; gap:24px; border-top:1.5px solid #1c1a17; padding-top:7px; }
  .totals span { color:#7d766a; margin-right:5px; }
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
  ${sections}
  <div class="totals">
    <div><span>Total</span><b>${escapeHtml(byCur((m) => m.total))}</b></div>
    <div><span>Déjà reçu</span><b>${escapeHtml(byCur((m) => m.paid))}</b></div>
    <div><span>Reste à encaisser</span><b>${escapeHtml(byCur((m) => m.balance))}</b></div>
  </div>
</body></html>`;
}

/** Page numbers in the PDF footer (Chrome's header/footer template). */
export const TABLE_PDF_FOOTER = `<div style="width:100%;font-size:8px;color:#9c8e72;padding:0 10mm;display:flex;justify-content:space-between;font-family:Segoe UI,sans-serif">
  <span>Arabian Desert Home — Planning des réservations</span>
  <span>Page <span class="pageNumber"></span> / <span class="totalPages"></span></span>
</div>`;
