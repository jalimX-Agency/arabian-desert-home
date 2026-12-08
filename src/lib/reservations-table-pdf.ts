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

function paymentCell(m: Money | null, status: string): string {
  if (!m) return `<span class="sub">—</span>`;
  const lines: string[] = [];
  lines.push(`<div>Total résa ${escapeHtml(fmtMoney(m.total, m.currency))}</div>`);
  if (m.discount > 0) lines.push(`<div class="sub">dont réduction − ${escapeHtml(fmtMoney(m.discount, m.currency))}</div>`);
  if (m.paid > 0) lines.push(`<div class="paid">Reçu ${escapeHtml(fmtMoney(m.paid, m.currency))}</div>${m.methods.length ? `<div class="sub">${escapeHtml(m.methods.join(", "))}</div>` : ""}`);
  else if (m.deposit && (status === "awaiting_payment" || status === "payment_review")) lines.push(`<div class="sub">Acompte demandé ${escapeHtml(fmtMoney(m.deposit, m.currency))}</div>`);
  lines.push(m.balance > 0 ? `<div class="due">Reste ${escapeHtml(fmtMoney(m.balance, m.currency))}</div>` : `<div class="paid">Réglé</div>`);
  return lines.join("");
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

function datesCell(b: TableBooking): string {
  if (b.checkIn && b.checkOut) {
    const nights = Math.max(1, nightsBetweenDays(b.checkIn, b.checkOut));
    return `<div class="strong">→ ${fmtShort(b.checkOut)}</div><div class="sub">départ · ${nights} nuit${nights > 1 ? "s" : ""}</div>`;
  }
  return b.date ? fmtShort(b.date) : `<span class="sub">${b.serviceType === "custom" ? "pendant le séjour" : "—"}</span>`;
}

function fmtShort(d: Date): string {
  return calendarDay(d).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;

/** Short name of a line for the day's summary: the tent type, "Soirée du 31", "Transfert"… */
function shortName(b: TableBooking): string {
  if (b.serviceType === "suite") return b.suite?.name ?? "Tente";
  const name = serviceName({ ...b, quantity: 1 });
  if (/transfert|transport/i.test(name)) return "Transfert";
  if (/^Réveillon.*Soirée$/.test(name)) return "Soirée du 31";
  return name.split(" — ")[0];
}

/** Counts per short name for the day's banner. */
function tally(lines: TableBooking[], count: (b: TableBooking) => number): [string, number][] {
  const map = new Map<string, number>();
  for (const b of lines) map.set(shortName(b), (map.get(shortName(b)) ?? 0) + count(b));
  return [...map].sort(([x], [y]) => x.localeCompare(y, "fr"));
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

export function buildReservationsTableHtml(bookings: TableBooking[], scopeLabel: string): string {
  const reservationCount = new Set(bookings.map((b) => b.reservation?.id ?? b.id)).size;
  const active = bookings.filter((b) => b.status !== "cancelled");

  // Totals exclude cancelled items and stay split by currency — MAD and EUR never get summed together.
  const totals = new Map<string, number[]>();
  for (const b of active) totals.set(b.currency, [...(totals.get(b.currency) ?? []), b.totalAmount]);
  const totalsText = totals.size ? [...totals].map(([cur, list]) => fmtMoney(sumMoney(list), cur)).join(" · ") : "—";

  // Money per reservation (each counted once), live reservations only, split by currency.
  const perRes = new Map<string, Money>();
  for (const b of active) { const m = moneyOf(b); if (m) perRes.set(refOf(b), m); }
  const byCur = (pick: (m: Money) => number) => {
    const map = new Map<string, number[]>();
    for (const m of perRes.values()) map.set(m.currency, [...(map.get(m.currency) ?? []), pick(m)]);
    return map.size ? [...map].map(([cur, list]) => fmtMoney(sumMoney(list), cur)).join(" · ") : "—";
  };
  const paidText = byCur((m) => m.paid);
  const dueText = byCur((m) => m.balance);
  const tentNights = active
    .filter((b) => b.serviceType === "suite" && b.checkIn && b.checkOut)
    .reduce((n, b) => n + nightsBetweenDays(b.checkIn!, b.checkOut!) * Math.max(1, b.quantity), 0);

  const dated = bookings.map(startOf).filter((d): d is Date => d !== null).map((d) => d.getTime());
  const period = dated.length
    ? `${fmtDate(new Date(Math.min(...dated)))} → ${fmtDate(new Date(Math.max(...dated)))}`
    : "";

  // One section per day, headed by what the team has to prepare that day.
  const planned = planningDays(bookings);
  const days = new Map<string, TableBooking[]>();
  for (const b of bookings) {
    const d = planned(b);
    const key = d ? dayKey(d) : "undated";
    days.set(key, [...(days.get(key) ?? []), b]);
  }

  const columns = `<colgroup><col style="width:21%"><col style="width:33%"><col style="width:8%"><col style="width:12%"><col style="width:11%"><col style="width:15%"></colgroup>`;

  const sections = [...days].map(([key, lines]) => {
    const live = lines.filter((b) => b.status !== "cancelled");
    const byName = (x: TableBooking, y: TableBooking) => shortName(x).localeCompare(shortName(y), "fr");
    const tents = lines.filter((b) => b.serviceType === "suite").sort(byName);
    const services = lines.filter((b) => b.serviceType !== "suite").sort(byName);
    const tentCount = live.filter((b) => b.serviceType === "suite").reduce((n, b) => n + Math.max(1, b.quantity), 0);
    // People are counted once per reservation that day, not once per line.
    const byRes = new Map<string, TableBooking>();
    for (const b of live) {
      const r = refOf(b);
      const prev = byRes.get(r);
      if (!prev || b.guests + b.children > prev.guests + prev.children) byRes.set(r, b);
    }
    const adults = [...byRes.values()].reduce((n, b) => n + b.guests, 0);
    const kids = [...byRes.values()].reduce((n, b) => n + b.children, 0);
    const people = adults || kids ? `${plural(adults, "adulte")}${kids ? ` · ${plural(kids, "enfant")}` : ""}` : "";
    const heading = key === "undated" ? "Sans date" : fmtDayHeading(new Date(key));

    const tentChips = tally(live.filter((b) => b.serviceType === "suite"), (b) => Math.max(1, b.quantity))
      .map(([name, n]) => `<span class="chip tent"><b>${n}</b> ${escapeHtml(name)}</span>`);
    // Services are counted in people (the quantity when a line has no head count).
    const serviceChips = tally(live.filter((b) => b.serviceType !== "suite"), (b) => b.guests + b.children || Math.max(1, b.quantity))
      .map(([name, n]) => `<span class="chip serv"><b>${n}</b> ${escapeHtml(name)}</span>`);

    // Contact, notes and money are written once per reservation and per day.
    const shown = new Set<string>();
    const row = (b: TableBooking): string => {
      const ref = refOf(b);
      const first = !shown.has(ref);
      shown.add(ref);
      const status = STATUS[b.status] ?? { label: b.status, cls: "st-pending" };
      const fullName = [realContact(b.firstName), realContact(b.lastName)].filter(Boolean).join(" ") || "—";
      const contact = [realContact(b.phone), realContact(b.email)].filter(Boolean).map((v) => escapeHtml(v!)).join(" · ");
      const notes = guestNotes(b.reservation?.specialReqs ?? b.specialReqs);
      const channel = CHANNEL_LABEL[b.reservation?.channel ?? "website"] ?? "Site web";
      const client = `<div class="name">${escapeHtml(fullName)}</div><div class="sub">${escapeHtml(ref)} · ${escapeHtml(channel)}</div>` + (first
        ? `${contact ? `<div class="sub">${contact}</div>` : ""}${notes ? `<div class="note">${escapeHtml(notes.length > 320 ? `${notes.slice(0, 320)}…` : notes)}</div>` : ""}`
        : "");
      return `
        <tr class="${b.status === "cancelled" ? "cancelled" : ""}">
          <td class="item">${b.serviceType === "suite"
            ? `${escapeHtml(shortName(b))}${b.quantity > 1 ? ` × ${b.quantity}` : ""}${serviceName(b).startsWith("Réveillon") ? `<div class="sub">Réveillon · soirée incluse</div>` : ""}`
            : escapeHtml(serviceName(b))}</td>
          <td>${client}</td>
          <td class="pers">${b.serviceType === "custom" && !b.guests ? "—" : `<b>${b.guests}</b>${b.children > 0 ? `<div class="sub">+ ${b.children} enf.</div>` : ""}`}</td>
          <td>${datesCell(b)}</td>
          <td><span class="status ${status.cls}">${escapeHtml(status.label)}</span></td>
          <td class="pay"><div class="amount">${escapeHtml(fmtMoney(b.totalAmount, b.currency))}</div>${first ? paymentCell(moneyOf(b), b.status) : ""}</td>
        </tr>`;
    };

    const table = (kind: "tent" | "serv", title: string, rows: TableBooking[], dateTitle: string) => rows.length ? `
      <table class="${kind}">${columns}
        <thead><tr class="band"><th colspan="6">${title}</th></tr>
        <tr><th>${kind === "tent" ? "Tente" : "Prestation"}</th><th>Client</th><th class="pers">Pers.</th><th>${dateTitle}</th><th>Statut</th><th>Montant</th></tr></thead>
        <tbody>${rows.map(row).join("")}</tbody>
      </table>` : "";

    // Tents first, so a guest's contact details are read there.
    const tentTable = table("tent", `Tentes · ${tentCount} à préparer`, tents, "Départ");
    const serviceTable = table("serv", `Prestations · ${services.filter((b) => b.status !== "cancelled").length}`, services, "Date");

    return `
      <section class="day">
        <div class="day-head">
          <div><span class="day-name">${escapeHtml(heading)}</span><span class="day-facts">${escapeHtml(people)}</span></div>
          ${tentChips.length || serviceChips.length ? `<div class="chips">${tentChips.join("")}${serviceChips.join("")}</div>` : ""}
        </div>
        ${tentTable}${serviceTable}
      </section>`;
  }).join("");

  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cinzel:wght@500;600&family=Josefin+Sans:wght@400;600;700&display=swap">
<style>
  @page { size: A4 landscape; margin: 12mm 10mm 14mm; }
  :root { --ink:#221c14; --soft:#5c5344; --label:#9c8e72; --gold:#b07f2c; --rule:#e3d6b2; --paper:#fbf7ee; }
  * { box-sizing:border-box; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
  body { margin:0; color:var(--ink); font-family:"Josefin Sans","Segoe UI",sans-serif; font-size:9.5pt; }
  header { display:flex; align-items:center; justify-content:space-between; padding-bottom:10px; border-bottom:1.5px solid var(--gold); margin-bottom:10px; }
  header img { height:34px; }
  header h1 { font-family:"Cinzel",serif; font-weight:600; font-size:15pt; letter-spacing:.06em; margin:0; }
  .meta { text-align:right; color:var(--soft); font-size:8.5pt; line-height:1.5; }
  .meta strong { color:var(--ink); }
  .kpis { display:flex; gap:10px; margin:0 0 12px; }
  .kpi { flex:1; background:var(--paper); border:1px solid var(--rule); border-radius:6px; padding:7px 10px; }
  .kpi span { display:block; font-size:7pt; letter-spacing:.14em; text-transform:uppercase; color:var(--label); }
  .kpi strong { font-size:11pt; }
  table { width:100%; border-collapse:collapse; table-layout:fixed; margin-top:5px; }
  thead { display:table-header-group; }
  th { text-align:left; font-size:7pt; letter-spacing:.13em; text-transform:uppercase; color:var(--label); font-weight:600; padding:3px 7px; border-bottom:1px solid var(--rule); }
  tr.band th { font-size:8.5pt; font-weight:700; color:#fff; padding:4px 8px; border:0; }
  table.tent tr.band th { background:#9a6b1c; }
  table.serv tr.band th { background:#2f6f6a; }
  table.tent td.item { border-left:3px solid #9a6b1c; }
  table.serv td.item { border-left:3px solid #2f6f6a; }
  td { padding:5px 7px; vertical-align:top; border-bottom:1px solid #ece3cc; overflow-wrap:anywhere; }
  tr { page-break-inside:avoid; }
  section.day { margin-bottom:16px; }
  .day-head { background:#f3ead5; border-top:2px solid var(--gold); padding:7px 10px; page-break-inside:avoid; page-break-after:avoid; }
  .day-name { font-family:"Cinzel",serif; font-weight:600; font-size:12pt; margin-right:14px; }
  .day-facts { color:var(--soft); font-size:9pt; }
  .chips { display:flex; flex-wrap:wrap; gap:5px; margin-top:5px; }
  .chip { background:#fff; border:1px solid; border-radius:99px; padding:1px 9px; font-size:8.5pt; }
  .chip.tent { border-color:#9a6b1c; }
  .chip.serv { border-color:#2f6f6a; }
  .item { font-weight:700; font-size:10.5pt; line-height:1.25; }
  .name, .strong { font-weight:600; }
  .pers { text-align:center; }
  .pers b { font-size:11pt; }
  tr.cancelled td { color:#9a8f86; }
  tr.cancelled .amount, tr.cancelled .item { text-decoration:line-through; }
  .sub { color:var(--soft); font-size:8pt; }
  .note { margin-top:3px; padding:3px 6px; background:#fff4d6; border-left:2px solid #d9a521; font-size:8.5pt; white-space:pre-line; }
  .amount { font-weight:700; font-size:9.5pt; }
  .status { display:inline-block; padding:2px 7px; border-radius:99px; font-size:7.5pt; font-weight:600; }
  .st-pending { background:#fdf3d7; color:#8a6414; }
  .st-confirmed { background:#e3f3e8; color:#1e6b3f; }
  .st-cancelled { background:#f8e3e3; color:#7a3b3b; }
  .summary { display:flex; justify-content:flex-end; gap:28px; margin-top:12px; padding-top:8px; border-top:1.5px solid var(--gold); font-size:9pt; }
  .summary span { color:var(--label); text-transform:uppercase; letter-spacing:.12em; font-size:7.5pt; margin-right:6px; }
  .summary strong { color:var(--gold); }
  .pay { font-size:7.5pt; line-height:1.4; }
  .paid { color:#1e6b3f; font-weight:600; }
  .due { color:#8a6414; font-weight:600; }
</style></head>
<body>
  <header>
    <div style="display:flex;align-items:center;gap:14px">
      <img src="${getLogoDataUri()}" alt="Arabian Desert Home">
      <h1>Planning des réservations</h1>
    </div>
    <div class="meta">
      <div><strong>${escapeHtml(scopeLabel)}</strong>${period ? ` — ${escapeHtml(period)}` : ""}</div>
      <div>Classé par date d'arrivée / de prestation · généré le ${escapeHtml(new Date().toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short", timeZone: "Africa/Casablanca" }))}</div>
    </div>
  </header>
  <div class="kpis">
    <div class="kpi"><span>Réservations</span><strong>${reservationCount}</strong></div>
    <div class="kpi"><span>Prestations</span><strong>${bookings.length}</strong>${bookings.length !== active.length ? ` <span style="display:inline;letter-spacing:0;text-transform:none">(${bookings.length - active.length} annulée${bookings.length - active.length > 1 ? "s" : ""})</span>` : ""}</div>
    <div class="kpi"><span>Nuits de tente</span><strong>${tentNights}</strong></div>
    <div class="kpi"><span>Total (hors annulées)</span><strong>${escapeHtml(totalsText)}</strong></div>
    <div class="kpi"><span>Déjà reçu ¹</span><strong>${escapeHtml(paidText)}</strong></div>
    <div class="kpi"><span>Reste à encaisser ¹</span><strong>${escapeHtml(dueText)}</strong></div>
  </div>
  ${sections}
  <div class="summary">
    <div><span>Total (hors annulées)</span><strong>${escapeHtml(totalsText)}</strong></div>
    <div><span>Déjà reçu</span><strong>${escapeHtml(paidText)}</strong></div>
    <div><span>Reste à encaisser</span><strong>${escapeHtml(dueText)}</strong></div>
  </div>
  <p class="sub" style="margin-top:6px;text-align:right">¹ Sur le total de chaque réservation listée (y compris ses prestations hors de cette période), annulées exclues.</p>
</body></html>`;
}

/** Page numbers in the PDF footer (Chrome's header/footer template). */
export const TABLE_PDF_FOOTER = `<div style="width:100%;font-size:8px;color:#9c8e72;padding:0 10mm;display:flex;justify-content:space-between;font-family:Segoe UI,sans-serif">
  <span>Arabian Desert Home — Planning des réservations</span>
  <span>Page <span class="pageNumber"></span> / <span class="totalPages"></span></span>
</div>`;
