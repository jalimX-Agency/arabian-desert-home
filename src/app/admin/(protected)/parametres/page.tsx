"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import { PageHeader } from "@/components/admin/PageHeader";
import { BankDetailsCard } from "./BankDetailsCard";

export default function ParametresPage() {
  const { data: session } = useSession();
  const [current, setCurrent] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");

  const inputClass = "w-full bg-gray-50 dark:bg-white/5 border border-gray-300 dark:border-white/10 rounded-lg px-3 py-2.5 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-amber-500/50";
  const labelClass = "block text-sm font-medium text-gray-700 dark:text-white/70 mb-1.5";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setSuccess("");
    if (newPwd !== confirm) return setError("Les mots de passe ne correspondent pas.");
    if (newPwd.length < 6) return setError("Le mot de passe doit contenir au moins 6 caractères.");

    setLoading(true);
    const res = await fetch("/api/admin/auth/password", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword: current, newPassword: newPwd }),
    });
    const data = await res.json();
    setLoading(false);

    if (res.ok) {
      setSuccess("Mot de passe mis à jour avec succès.");
      setCurrent(""); setNewPwd(""); setConfirm("");
    } else {
      setError(data.error ?? "Une erreur est survenue.");
    }
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      <PageHeader title="Paramètres" description={session?.user?.email ? `Connecté avec ${session.user.email}` : undefined} />

      <div className="grid items-start gap-6 xl:grid-cols-2">

      <BankDetailsCard inputClass={inputClass} labelClass={labelClass} />

      <div className="bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-2xl p-6">
        <h2 className="text-sm font-semibold text-gray-900 dark:text-white mb-6">Changer le mot de passe</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="current" className={labelClass}>Mot de passe actuel</label>
            <input id="current" autoComplete="current-password" type="password" value={current} onChange={(e) => setCurrent(e.target.value)} required className={inputClass} />
          </div>
          <div>
            <label htmlFor="newPwd" className={labelClass}>Nouveau mot de passe</label>
            <input id="newPwd" autoComplete="new-password" type="password" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} required className={inputClass} />
          </div>
          <div>
            <label htmlFor="confirm" className={labelClass}>Confirmer le mot de passe</label>
            <input id="confirm" autoComplete="new-password" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required className={inputClass} />
          </div>

          {error && <p role="alert" className="text-red-600 text-sm">{error}</p>}
          {success && <p role="status" className="text-green-700 dark:text-green-400 text-sm">{success}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-semibold py-2.5 rounded-lg text-sm transition-colors disabled:opacity-50"
          >
            {loading ? "Mise à jour…" : "Mettre à jour"}
          </button>
        </form>
      </div>
      </div>
    </div>
  );
}
