"use client";

import { localDay } from "@/lib/calendar-day";
import { formatMoney } from "@/lib/money";
import { DayPlanCard } from "@/components/admin/DayPlanCard";
import { LateDepositsCard } from "@/components/admin/LateDepositsCard";
import type { LateDeposit } from "@/lib/late-deposits";
import { LeadSourcesCard } from "@/components/admin/LeadSourcesCard";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CalendarCheck, Hourglass, Mail, ReceiptText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/admin/PageHeader";
import { statusColors, statusLabel } from "./reservations/_lib/reservation-utils";
import { format } from "date-fns";
import { fr } from "date-fns/locale";

interface Stats {
  totalBookings: number;
  pendingBookings: number;
  toReviewBookings: number;
  awaitingBookings: number;
  confirmedBookings: number;
  unreadMessages: number;
  totalMessages: number;
  totalSuites: number;
  totalActivities: number;
  recentBookings: {
    id: string; firstName: string; lastName: string;
    serviceName: string; itemCount: number;
    checkIn: string | null; status: string; totalAmount: number; currency: string;
  }[];
  recentMessages: {
    id: string; name: string; email: string; subject: string; createdAt: string; read: boolean;
  }[];
  lateDeposits: LateDeposit[];
  error?: string;
}

const box = "bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-2xl";

/** Something that waits for the owner; opens the list already filtered. */
function TodoCard({ href, label, value, icon: Icon }: { href: string; label: string; value: number; icon: React.ElementType }) {
  const waiting = value > 0;
  return (
    <Link
      href={href}
      className={`${box} flex flex-col gap-2 p-4 sm:p-5 transition-colors hover:border-primary ${waiting ? "border-amber-300 dark:border-amber-500/40" : ""}`}
    >
      <span className="flex items-start justify-between gap-2 text-sm text-gray-600 dark:text-white/70">
        {label}
        <Icon className={`h-4 w-4 shrink-0 ${waiting ? "text-primary" : "text-gray-400"}`} />
      </span>
      <span className={`text-3xl font-semibold tabular-nums ${waiting ? "text-gray-900 dark:text-white" : "text-gray-400 dark:text-white/40"}`}>{value}</span>
    </Link>
  );
}

function ListCard({ title, href, link, empty, children }: { title: string; href: string; link: string; empty: string | null; children: React.ReactNode }) {
  return (
    <section className={`${box} overflow-hidden`}>
      <div className="flex items-center justify-between gap-3 border-b border-gray-100 dark:border-white/10 px-5 py-4">
        <h2 className="text-sm font-semibold text-gray-900 dark:text-white">{title}</h2>
        <Link href={href} className="text-sm text-amber-700 dark:text-amber-400 hover:underline underline-offset-2">{link}</Link>
      </div>
      {empty ? <p className="px-5 py-8 text-center text-sm text-gray-500">{empty}</p> : <div className="divide-y divide-gray-100 dark:divide-white/5">{children}</div>}
    </section>
  );
}

const rowClass = "flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-gray-50 dark:hover:bg-white/[0.03] transition-colors";

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null);

  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    fetch("/api/admin/stats")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setStats)
      .catch(() => setFailed(true));
  }, []);
  useEffect(() => { load(); }, [load]);

  if (failed) return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-4">
      <PageHeader title="Tableau de bord" />
      <p role="alert" className="text-sm text-red-600 dark:text-red-400">Les données n&apos;ont pas pu être chargées.</p>
      <Button variant="outline" onClick={load} className="cursor-pointer">Réessayer</Button>
    </div>
  );

  if (!stats) return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-8">
      <div>
        <div className="h-7 bg-gray-200 dark:bg-white/10 rounded animate-pulse w-52 mb-2" />
        <div className="h-4 bg-gray-100 dark:bg-white/5 rounded animate-pulse w-72" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="h-3 bg-gray-200 dark:bg-white/10 rounded animate-pulse w-24" />
              <div className="h-4 w-4 bg-gray-200 dark:bg-white/10 rounded animate-pulse" />
            </div>
            <div className="h-9 bg-gray-200 dark:bg-white/10 rounded animate-pulse w-16 mb-1" />
            <div className="h-3 bg-gray-100 dark:bg-white/5 rounded animate-pulse w-32" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {Array.from({ length: 2 }).map((_, i) => (
          <div key={i} className="bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 dark:border-white/10">
              <div className="h-4 bg-gray-200 dark:bg-white/10 rounded animate-pulse w-40" />
            </div>
            <div className="divide-y divide-gray-100 dark:divide-white/5">
              {Array.from({ length: 4 }).map((_, j) => (
                <div key={j} className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="h-4 bg-gray-200 dark:bg-white/10 rounded animate-pulse w-32 mb-1.5" />
                    <div className="h-3 bg-gray-100 dark:bg-white/5 rounded animate-pulse w-48" />
                  </div>
                  <div className="h-5 bg-gray-200 dark:bg-white/10 rounded-full animate-pulse w-16 shrink-0" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  const todo = [
    { href: "/admin/reservations?status=pending", label: "Réservations à confirmer", value: stats.pendingBookings, icon: CalendarCheck },
    { href: "/admin/reservations?status=payment_review", label: "Paiements à vérifier", value: stats.toReviewBookings, icon: ReceiptText },
    { href: "/admin/reservations?status=awaiting_payment", label: "Acomptes attendus", value: stats.awaitingBookings, icon: Hourglass },
    { href: "/admin/messages", label: "Messages non lus", value: stats.unreadMessages, icon: Mail },
  ];

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      <PageHeader
        title="Tableau de bord"
        description={`${stats.totalBookings} réservations au total, dont ${stats.confirmedBookings} confirmées.`}
      />

      {stats.error && (
        <div role="alert" className="bg-yellow-50 dark:bg-yellow-500/10 border border-yellow-200 dark:border-yellow-500/20 text-yellow-800 dark:text-yellow-400 text-sm px-4 py-3 rounded-xl">
          {stats.error} : les données affichées peuvent être incomplètes.
        </div>
      )}

      <section aria-labelledby="todo" className="space-y-3">
        <h2 id="todo" className="text-sm font-semibold text-gray-900 dark:text-white">À traiter</h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {todo.map((t) => <TodoCard key={t.label} {...t} />)}
        </div>
      </section>

      <LateDepositsCard rows={stats.lateDeposits} onChanged={load} />

      <DayPlanCard />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <ListCard title="Dernières réservations" href="/admin/reservations" link="Toutes" empty={stats.recentBookings.length === 0 ? "Aucune réservation" : null}>
          {stats.recentBookings.map((b) => (
            <Link key={b.id} href={`/admin/reservations?id=${b.id}`} className={rowClass}>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-gray-900 dark:text-white">{b.firstName} {b.lastName}</span>
                <span className="block truncate text-xs text-gray-500 dark:text-white/60">
                  {b.serviceName}{b.itemCount > 1 && ` + ${b.itemCount - 1}`}{b.checkIn ? ` · ${format(localDay(b.checkIn), "d MMM yyyy", { locale: fr })}` : ""}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1">
                <span className="text-sm font-medium text-gray-900 dark:text-white tabular-nums">{formatMoney(b.totalAmount)} {b.currency}</span>
                <span className={`rounded-full border px-2 py-0.5 text-xs ${statusColors[b.status] ?? ""}`}>{statusLabel[b.status] ?? b.status}</span>
              </span>
            </Link>
          ))}
        </ListCard>

        <ListCard title="Derniers messages" href="/admin/messages" link="Tous" empty={stats.recentMessages.length === 0 ? "Aucun message" : null}>
          {stats.recentMessages.map((m) => (
            <Link key={m.id} href={`/admin/messages?id=${m.id}`} className={rowClass}>
              <span className="flex min-w-0 items-center gap-3">
                <span className={`h-2 w-2 shrink-0 rounded-full ${m.read ? "" : "bg-primary"}`} />
                <span className="min-w-0">
                  <span className={`block truncate text-sm ${m.read ? "text-gray-600 dark:text-white/60" : "font-medium text-gray-900 dark:text-white"}`}>
                    {m.name}{!m.read && <span className="sr-only"> (non lu)</span>}
                  </span>
                  <span className="block truncate text-xs text-gray-500 dark:text-white/60">{m.subject}</span>
                </span>
              </span>
              <span className="shrink-0 text-xs text-gray-500">{format(new Date(m.createdAt), "d MMM", { locale: fr })}</span>
            </Link>
          ))}
        </ListCard>
      </div>

      {/* Where the requests come from, counted without cookies */}
      <LeadSourcesCard />
    </div>
  );
}
