"use client";

import { useState } from "react";
import { signOut, useSession } from "next-auth/react";
import { toast } from "sonner";
import { Check, Eye, EyeOff, Loader2, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { settingsCard, settingsInput, settingsLabel } from "../ui";

const MIN = 6;
const EMPTY = { current: "", next: "", confirm: "" };

/** Who is signed in, and changing the password. */
export default function SecuritySettingsPage() {
  const { data: session } = useSession();
  const [pwd, setPwd] = useState(EMPTY);
  const [visible, setVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const rules = [
    { ok: pwd.next.length >= MIN, text: `${MIN} caractères au minimum` },
    { ok: pwd.next !== "" && pwd.next === pwd.confirm, text: "Les deux saisies sont identiques" },
  ];
  const ready = pwd.current !== "" && rules.every((r) => r.ok);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setSaving(true);
    setError("");
    const res = await fetch("/api/admin/auth/password", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword: pwd.current, newPassword: pwd.next }),
    }).catch(() => null);
    setSaving(false);
    if (res?.ok) {
      setPwd(EMPTY);
      setVisible(false);
      toast.success("Mot de passe changé. Utilisez le nouveau à la prochaine connexion.");
    } else {
      const data = await res?.json().catch(() => null);
      setError(data?.error ?? (res ? "Le changement a échoué." : "Erreur réseau : vérifiez votre connexion et réessayez."));
    }
  }

  const field = (id: keyof typeof EMPTY, label: string, autoComplete: string) => (
    <div>
      <label htmlFor={id} className={settingsLabel}>{label}</label>
      <input id={id} type={visible ? "text" : "password"} autoComplete={autoComplete} required value={pwd[id]} onChange={(e) => { setPwd({ ...pwd, [id]: e.target.value }); setError(""); }} className={settingsInput} />
    </div>
  );

  return (
    <div className="max-w-2xl space-y-6">
      <section className={`${settingsCard} flex flex-wrap items-center justify-between gap-4`}>
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">Compte connecté</h2>
          <p className="mt-1 break-all text-sm text-gray-500 dark:text-gray-400">{session?.user?.email ?? "…"}</p>
        </div>
        <Button variant="outline" onClick={() => signOut({ callbackUrl: "/admin/login" })} className="min-h-11 cursor-pointer"><LogOut className="h-4 w-4" /> Se déconnecter</Button>
      </section>

      <form onSubmit={submit} className={settingsCard}>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">Mot de passe</h2>
          <Button type="button" variant="ghost" size="sm" aria-pressed={visible} onClick={() => setVisible(!visible)} className="min-h-10 cursor-pointer">
            {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />} {visible ? "Masquer" : "Afficher"}
          </Button>
        </div>
        <div className="space-y-5">
          {field("current", "Mot de passe actuel", "current-password")}
          {field("next", "Nouveau mot de passe", "new-password")}
          {field("confirm", "Répétez le nouveau mot de passe", "new-password")}
          <ul className="space-y-1.5 text-sm">
            {rules.map((r) => (
              <li key={r.text} className={`flex items-center gap-2 ${r.ok ? "text-green-700 dark:text-green-400" : "text-gray-500 dark:text-gray-400"}`}>
                {r.ok ? <Check className="h-4 w-4" /> : <span className="mx-[5px] h-1.5 w-1.5 rounded-full bg-current" />}{r.text}{r.ok && <span className="sr-only"> : oui</span>}
              </li>
            ))}
          </ul>
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-gray-100 dark:border-gray-800 pt-5">
          <Button type="submit" disabled={!ready || saving} className="min-h-11 cursor-pointer">{saving && <Loader2 className="h-4 w-4 animate-spin" />} Changer le mot de passe</Button>
          {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        </div>
      </form>
    </div>
  );
}
