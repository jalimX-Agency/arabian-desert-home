"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { useTheme } from "next-themes";
import { onAdminCountsRefresh, type AdminCounts } from "@/lib/admin-counts";
import {
  LayoutDashboard, BedDouble, Zap, Sun, UtensilsCrossed,
  MessageSquareQuote, CalendarCheck, Mail, Settings, LogOut, Images, Moon, BookOpen, CalendarDays, FileText, Car,
  Menu, X, PartyPopper,
} from "lucide-react";

type BadgeKey = "reservations" | "messages";
interface NavLink { href: string; label: string; icon: React.ElementType; exact?: boolean; badge?: BadgeKey }

/** Daily work first (a quote sits next to the bookings it becomes), then what the site sells, then its content. */
const groups: { title?: string; links: NavLink[] }[] = [
  {
    title: "Au quotidien",
    links: [
      { href: "/admin", label: "Tableau de bord", icon: LayoutDashboard, exact: true },
      { href: "/admin/reservations", label: "Réservations", icon: CalendarCheck, badge: "reservations" },
      { href: "/admin/tarifs-saisonniers", label: "Calendrier & tarifs", icon: CalendarDays },
      { href: "/admin/devis", label: "Devis", icon: FileText },
      { href: "/admin/messages", label: "Messages", icon: Mail, badge: "messages" },
      { href: "/admin/reveillon", label: "Réveillon", icon: PartyPopper },
    ],
  },
  {
    title: "Offre",
    links: [
      { href: "/admin/hebergements", label: "Hébergements", icon: BedDouble },
      { href: "/admin/activites", label: "Activités", icon: Zap },
      { href: "/admin/day-pass", label: "Day Pass", icon: Sun },
      { href: "/admin/transport", label: "Transport", icon: Car },
      { href: "/admin/restaurant", label: "Restaurant & lieux", icon: UtensilsCrossed },
    ],
  },
  {
    title: "Contenu du site",
    links: [
      { href: "/admin/galerie", label: "Galerie", icon: Images },
      { href: "/admin/temoignages", label: "Témoignages", icon: MessageSquareQuote },
      { href: "/admin/blog", label: "Blog", icon: BookOpen },
    ],
  },
];
const settingsLink: NavLink = { href: "/admin/parametres", label: "Paramètres", icon: Settings };
const allLinks = [...groups.flatMap((g) => g.links), settingsLink];

const isActive = (l: NavLink, pathname: string) =>
  l.exact ? pathname === l.href : pathname === l.href || pathname.startsWith(`${l.href}/`);

const itemClass = "flex w-full items-center gap-3 px-3 min-h-11 lg:min-h-9 rounded-lg text-sm transition-colors cursor-pointer";
const idleClass = "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800";

function NavItem({ link, pathname, badge, onNavigate }: { link: NavLink; pathname: string; badge: number; onNavigate?: () => void }) {
  const active = isActive(link, pathname);
  const Icon = link.icon;
  return (
    <Link
      href={link.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={`${itemClass} ${active ? "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 font-medium" : idleClass}`}
    >
      <Icon className="w-4 h-4 shrink-0" />
      <span className="flex-1 truncate">{link.label}</span>
      {badge > 0 && (
        <span className="min-w-5 rounded-full bg-primary px-1.5 py-0.5 text-center text-[11px] font-semibold leading-none text-primary-foreground tabular-nums">
          {badge}<span className="sr-only"> à traiter</span>
        </span>
      )}
    </Link>
  );
}

function NavBody({ pathname, badges, onNavigate }: { pathname: string; badges: Record<BadgeKey, number>; onNavigate?: () => void }) {
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <>
      <div className="px-6 py-5 border-b border-gray-200 dark:border-gray-800">
        <p className="text-xs text-gray-400 uppercase tracking-widest mb-1">Admin</p>
        <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100 leading-tight">Arabian Desert Home</h2>
      </div>

      <nav aria-label="Administration" className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {groups.map((g, i) => (
          <div key={i} className="space-y-0.5">
            {g.title && <p className="px-3 pb-1 text-xs font-medium text-gray-400 dark:text-gray-500">{g.title}</p>}
            {g.links.map((l) => (
              <NavItem key={l.href} link={l} pathname={pathname} badge={l.badge ? badges[l.badge] : 0} onNavigate={onNavigate} />
            ))}
          </div>
        ))}
      </nav>

      <div className="px-3 py-3 border-t border-gray-200 dark:border-gray-800 space-y-0.5">
        <NavItem link={settingsLink} pathname={pathname} badge={0} onNavigate={onNavigate} />
        <button
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
          className={`${itemClass} ${idleClass}`}
        >
          <Moon className="w-4 h-4" />
          {/* Shown by CSS: the server does not know the theme. */}
          <span className="dark:hidden">Mode sombre</span>
          <span className="hidden dark:inline">Mode clair</span>
        </button>
        <button
          onClick={() => signOut({ callbackUrl: "/admin/login" })}
          className={`${itemClass} text-gray-600 dark:text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30`}
        >
          <LogOut className="w-4 h-4" />
          Déconnexion
        </button>
      </div>
    </>
  );
}

export function AdminNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [badges, setBadges] = useState<Record<BadgeKey, number>>({ reservations: 0, messages: 0 });

  // Once per visit, then only after an action that changes a badge.
  useEffect(() => {
    const load = () =>
      fetch("/api/admin/counts")
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((c: AdminCounts) => setBadges({ reservations: c.pending + c.toReview, messages: c.unread }))
        .catch(() => {});
    load();
    return onAdminCountsRefresh(load);
  }, []);

  // Navigating on a phone should close the drawer, never leave it covering the page.
  useEffect(() => { setOpen(false); }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  const current = allLinks.find((l) => isActive(l, pathname));

  return (
    <>
      {/* Mobile top bar — the sidebar is too wide to keep on a phone */}
      <header className="lg:hidden fixed top-0 inset-x-0 z-40 h-14 flex items-center gap-3 px-4 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800">
        <button
          onClick={() => setOpen(true)}
          aria-label="Ouvrir le menu"
          aria-expanded={open}
          className="relative p-3 -ml-3 rounded-lg text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
        >
          <Menu className="w-5 h-5" />
          {badges.reservations + badges.messages > 0 && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-primary" />}
        </button>
        <span className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">
          {current?.label ?? "Admin"}
        </span>
      </header>

      {/* Mobile drawer */}
      {open && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-[17rem] max-w-[85vw] bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800 flex flex-col h-full shadow-xl">
            <button
              onClick={() => setOpen(false)}
              aria-label="Fermer le menu"
              className="absolute top-4 right-3 p-2 rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <NavBody pathname={pathname} badges={badges} onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}

      {/* Desktop sidebar */}
      <aside className="hidden lg:flex w-60 shrink-0 bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800 flex-col h-screen sticky top-0">
        <NavBody pathname={pathname} badges={badges} />
      </aside>
    </>
  );
}
