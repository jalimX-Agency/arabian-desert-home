import { db } from "@/lib/db";
import { AWAITING_PAYMENT, depositDue, reservationReference } from "@/lib/deposit";
import { reservationManageUrl } from "@/lib/email";
import { formatMoney, sumMoney } from "@/lib/money";
import { parseReservationLang, type ReservationLang } from "@/lib/reservation-lang";
import { whatsappLink } from "@/lib/whatsapp-link";

const DAY = 86_400_000;
/** An advance is late after two days, or after one when the guest is due within three. */
const LATE_AFTER_DAYS = 2;
const SOON_DAYS = 3;

export interface LateDeposit {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  channel: string;
  service: string;
  otherLines: number;
  /** First day at the camp, "YYYY-MM-DD". */
  day: string | null;
  daysToArrival: number | null;
  waitingDays: number;
  due: number;
  currency: string;
  /** wa.me link with the reminder already written in the guest's language. */
  whatsapp: string | null;
  /** When the last reminder email left, ISO; null if none did. */
  emailedAt: string | null;
}

const reminderKey = (id: string) => `deposit-reminder:${id}`;

/** Last reminder email of each reservation, by reservation id. */
export async function lastReminders(ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const rows = await db.siteSetting.findMany({ where: { key: { in: ids.map(reminderKey) } } });
  return new Map(rows.map((r) => [r.key.slice(reminderKey("").length), r.value]));
}

export async function saveReminder(id: string, sentAt: string): Promise<void> {
  const key = reminderKey(id);
  await db.siteSetting.upsert({ where: { key }, create: { key, value: sentAt }, update: { value: sentAt } });
}

const REMINDER: Record<ReservationLang, (name: string, ref: string, amount: string, url: string) => string> = {
  fr: (n, r, a, u) => `Bonjour ${n},\n\nVotre réservation ${r} à Arabian Desert Home attend encore son acompte de ${a}. Les coordonnées bancaires et l'envoi du justificatif sont sur votre page :\n${u}\n\nSouhaitez-vous toujours venir ? Sans nouvelles de votre part, nous ne pourrons pas garder vos places.`,
  en: (n, r, a, u) => `Hello ${n},\n\nYour booking ${r} at Arabian Desert Home is still waiting for its advance of ${a}. The bank details and the place to send your receipt are on your page:\n${u}\n\nWould you still like to come? If we do not hear from you, we will not be able to keep your places.`,
  es: (n, r, a, u) => `Hola ${n}:\n\nSu reserva ${r} en Arabian Desert Home sigue pendiente del anticipo de ${a}. Los datos bancarios y el envío del justificante están en su página:\n${u}\n\n¿Sigue queriendo venir? Si no tenemos noticias suyas, no podremos guardar sus plazas.`,
  it: (n, r, a, u) => `Buongiorno ${n},\n\nla sua prenotazione ${r} ad Arabian Desert Home è ancora in attesa dell'acconto di ${a}. Le coordinate bancarie e l'invio della ricevuta sono sulla sua pagina:\n${u}\n\nDesidera ancora venire? Senza sue notizie non potremo tenere i suoi posti.`,
};

/** Accepted reservations whose advance has not arrived in time, the nearest arrival first. */
export async function lateDeposits(now = Date.now()): Promise<LateDeposit[]> {
  const rows = await db.reservation.findMany({
    where: { items: { some: { status: AWAITING_PAYMENT } } },
    select: {
      id: true, accessToken: true, firstName: true, lastName: true, email: true, phone: true, lang: true,
      channel: true, totalAmount: true, currency: true, payments: { select: { amount: true } },
      items: {
        where: { status: AWAITING_PAYMENT },
        orderBy: { createdAt: "asc" },
        select: {
          serviceType: true, label: true, checkIn: true, date: true, updatedAt: true,
          suite: { select: { name: true } }, activity: { select: { name: true } }, dayPass: { select: { name: true } },
        },
      },
    },
  });
  const today = Math.floor(now / DAY) * DAY;

  const late = rows
    .map((r): LateDeposit => {
      const main = r.items.find((i) => i.serviceType === "suite") ?? r.items.find((i) => i.serviceType !== "custom") ?? r.items[0];
      const days = r.items.flatMap((i) => i.checkIn ?? i.date ?? []).map((d) => d.getTime());
      const first = days.length ? Math.min(...days) : null;
      const due = depositDue(r.totalAmount, sumMoney(r.payments.map((p) => p.amount)));
      const wa = whatsappLink(r.phone);
      const text = REMINDER[parseReservationLang(r.lang)](
        r.firstName, reservationReference(r.id), `${formatMoney(due)} ${r.currency}`, reservationManageUrl(r.accessToken),
      );
      return {
        id: r.id, firstName: r.firstName, lastName: r.lastName, email: r.email, channel: r.channel,
        service: main.suite?.name ?? main.activity?.name ?? main.dayPass?.name ?? (main.label || "Prestation"),
        otherLines: r.items.length - 1,
        day: first === null ? null : new Date(first).toISOString().slice(0, 10),
        daysToArrival: first === null ? null : Math.round((first - today) / DAY),
        // The lines were last written when the advance was asked for (or edited since).
        waitingDays: Math.floor((now - Math.max(...r.items.map((i) => i.updatedAt.getTime()))) / DAY),
        due, currency: r.currency,
        whatsapp: wa && `${wa}?text=${encodeURIComponent(text)}`,
        emailedAt: null,
      };
    })
    .filter((r) => r.due > 0 && r.waitingDays >= (r.daysToArrival !== null && r.daysToArrival <= SOON_DAYS ? 1 : LATE_AFTER_DAYS))
    .sort((a, b) => (a.day ?? "9999").localeCompare(b.day ?? "9999"));

  const reminded = await lastReminders(late.map((r) => r.id));
  return late.map((r) => ({ ...r, emailedAt: reminded.get(r.id) ?? null }));
}
