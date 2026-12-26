"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { toast } from "sonner";
import { ChevronDown, Inbox, Mail, MailOpen, MessageCircle, Phone, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { PageHeader } from "@/components/admin/PageHeader";
import { refreshAdminCounts } from "@/lib/admin-counts";
import { whatsappLink } from "@/lib/whatsapp-link";

interface Message {
  id: string;
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export default function MessagesPage() {
  return <Suspense><Messages /></Suspense>;
}

function Messages() {
  const linkedId = useSearchParams().get("id");
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [deleting, setDeleting] = useState<Message | null>(null);

  async function setRead(id: string, read: boolean) {
    const mark = (value: boolean) => setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, read: value } : m)));
    mark(read);
    const res = await fetch(`/api/admin/messages/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ read }),
    }).catch(() => null);
    if (res?.ok) refreshAdminCounts();
    else { mark(!read); toast.error("Le message n'a pas pu être mis à jour."); }
  }

  useEffect(() => {
    fetch("/api/admin/messages")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((list: Message[]) => {
        setMessages(list);
        const linked = list.find((m) => m.id === linkedId);
        if (linked) {
          setExpanded(linked.id);
          if (!linked.read) void setRead(linked.id, true);
          requestAnimationFrame(() => document.getElementById(`message-${linked.id}`)?.scrollIntoView({ block: "center" }));
        }
      })
      .catch(() => toast.error("Les messages n'ont pas pu être chargés. Rechargez la page."))
      .finally(() => setLoading(false));
  }, [linkedId]);

  async function handleDelete(m: Message) {
    const res = await fetch(`/api/admin/messages/${m.id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) { toast.error("La suppression a échoué."); return; }
    setMessages((prev) => prev.filter((x) => x.id !== m.id));
    toast.success("Message supprimé.");
    refreshAdminCounts();
  }

  function toggle(m: Message) {
    setExpanded(expanded === m.id ? null : m.id);
    if (!m.read) void setRead(m.id, true);
  }

  const unread = messages.filter((m) => !m.read).length;
  // The open message stays listed: opening it marks it read.
  const shown = unreadOnly ? messages.filter((m) => !m.read || m.id === expanded) : messages;
  const box = "bg-white dark:bg-white/5 border rounded-2xl";

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      <PageHeader title="Messages" description={loading ? undefined : unread > 0 ? `${unread} non lu${unread > 1 ? "s" : ""} sur ${messages.length}` : "Tout est lu"}>
        {messages.length > 0 && (
          <Button variant={unreadOnly ? "default" : "outline"} aria-pressed={unreadOnly} onClick={() => setUnreadOnly((v) => !v)} className="cursor-pointer">
            Non lus seulement
          </Button>
        )}
      </PageHeader>

      {loading ? (
        <div className="space-y-2" role="status" aria-label="Chargement des messages">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className={`${box} border-gray-200 dark:border-white/10 px-5 py-4`}>
              <div className="mb-2 h-4 w-32 rounded bg-gray-200 dark:bg-white/10 animate-pulse" />
              <div className="h-3 w-56 rounded bg-gray-100 dark:bg-white/5 animate-pulse" />
            </div>
          ))}
        </div>
      ) : shown.length === 0 ? (
        <div className={`${box} border-gray-200 dark:border-white/10 flex flex-col items-center gap-2 px-6 py-14 text-center text-sm text-gray-600 dark:text-white/70`}>
          <Inbox className="h-6 w-6 text-gray-400" />
          {unreadOnly ? "Aucun message non lu." : "Aucun message pour le moment."}
        </div>
      ) : (
        <ul className="space-y-2">
          {shown.map((m) => {
            const isOpen = expanded === m.id;
            const wa = whatsappLink(m.phone);
            return (
              <li key={m.id} id={`message-${m.id}`} className={`${box} overflow-hidden ${m.read ? "border-gray-200 dark:border-white/10" : "border-amber-300 dark:border-amber-500/40"}`}>
                <button
                  onClick={() => toggle(m)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center gap-3 px-4 sm:px-5 py-4 text-left hover:bg-gray-50 dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
                >
                  <span className={`h-2 w-2 shrink-0 rounded-full ${m.read ? "" : "bg-primary"}`} />
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-sm ${m.read ? "text-gray-700 dark:text-white/70" : "font-semibold text-gray-900 dark:text-white"}`}>
                      {m.name}{!m.read && <span className="sr-only"> (non lu)</span>}
                    </span>
                    <span className="block truncate text-sm text-gray-500 dark:text-white/50">
                      {m.subject}{!isOpen && ` : ${m.message}`}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-gray-500">{format(new Date(m.createdAt), "d MMM yyyy", { locale: fr })}</span>
                  <ChevronDown className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                </button>

                {isOpen && (
                  <div className="space-y-4 border-t border-gray-100 dark:border-white/5 px-4 sm:px-5 py-4">
                    <p className="text-sm text-gray-500 dark:text-white/60 break-words">{m.email}{m.phone && ` · ${m.phone}`}</p>
                    <p className="max-w-[70ch] whitespace-pre-wrap text-sm leading-relaxed text-gray-800 dark:text-white/80">{m.message}</p>
                    <div className="flex flex-wrap gap-2">
                      <Button asChild>
                        <a href={`mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.subject}`)}`}><Mail className="h-4 w-4" /> Répondre par email</a>
                      </Button>
                      {wa && <Button asChild variant="outline"><a href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle className="h-4 w-4" /> WhatsApp</a></Button>}
                      {m.phone && <Button asChild variant="outline"><a href={`tel:${m.phone}`}><Phone className="h-4 w-4" /> Appeler</a></Button>}
                      <Button variant="ghost" onClick={() => { setExpanded(null); void setRead(m.id, false); }} className="cursor-pointer">
                        <MailOpen className="h-4 w-4" /> Marquer non lu
                      </Button>
                      <Button variant="ghost" onClick={() => setDeleting(m)} className="text-red-600 hover:text-red-700 cursor-pointer">
                        <Trash2 className="h-4 w-4" /> Supprimer
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Supprimer ce message ?"
        description={deleting ? `Message de ${deleting.name}. Cette action est définitive.` : ""}
        confirmLabel="Supprimer"
        destructive
        onConfirm={() => deleting && void handleDelete(deleting)}
      />
    </div>
  );
}
