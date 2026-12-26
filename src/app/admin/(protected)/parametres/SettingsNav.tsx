"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Car, Landmark, ShieldCheck } from "lucide-react";

const SECTIONS = [
  { href: "/admin/parametres", label: "Acompte", hint: "Compte bancaire des clients", icon: Landmark },
  { href: "/admin/parametres/transport", label: "Transport", hint: "Transferts et prix", icon: Car },
  { href: "/admin/parametres/securite", label: "Sécurité", hint: "Compte et mot de passe", icon: ShieldCheck },
];

export function SettingsNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Paramètres" className="grid grid-cols-3 gap-2 lg:sticky lg:top-8 lg:grid-cols-1 lg:gap-1">
      {SECTIONS.map(({ href, label, hint, icon: Icon }) => {
        const active = pathname === href;
        return (
          <Link
            key={href} href={href} aria-current={active ? "page" : undefined}
            className={`flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-center transition-colors lg:flex-row lg:gap-3 lg:px-3 lg:text-left ${active
              ? "border-gray-200 bg-white text-gray-900 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-100"
              : "border-transparent text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-900"}`}
          >
            <Icon className={`h-5 w-5 shrink-0 ${active ? "text-amber-700 dark:text-amber-400" : ""}`} />
            <span className="min-w-0">
              <span className="block text-sm font-medium">{label}</span>
              <span className="hidden text-xs text-gray-500 dark:text-gray-400 lg:block">{hint}</span>
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
