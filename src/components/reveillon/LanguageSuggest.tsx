"use client";

import { useEffect, useState } from "react";
import { Globe, X } from "lucide-react";
import { reveillonHref } from "@/lib/reveillon";

type Lang = "fr" | "en" | "es" | "it";
const LANGS: Lang[] = ["fr", "en", "es", "it"];

const COPY: Record<Lang, { text: string; action: string; close: string }> = {
  fr: { text: "Cette page existe en français", action: "Lire en français", close: "Fermer" },
  en: { text: "This page is available in English", action: "Read in English", close: "Close" },
  es: { text: "Esta página está disponible en español", action: "Leer en español", close: "Cerrar" },
  it: { text: "Questa pagina è disponibile in italiano", action: "Leggi in italiano", close: "Chiudi" },
};
const DISMISS_KEY = "adh-reveillon-lang-suggest-closed";
const REDIRECTED_KEY = "adh-reveillon-lang-redirected";
/** Google Ads click ids: present only when the visitor arrived from an ad. */
const AD_CLICK = /[?&](gclid|gbraid|wbraid)=/;

/** The visitor's preferred site language, from the browser's first language (null when not one of ours). */
function preferredLanguage(): Lang | null {
  const first = (navigator.languages?.[0] ?? navigator.language ?? "").slice(0, 2).toLowerCase();
  return (LANGS as string[]).includes(first) ? (first as Lang) : null;
}

/**
 * Ads sometimes send a visitor to the New Year's Eve page in another language than their own
 * (Italians on the French page). Offers the page in the browser's language, in that language,
 * keeping the query string so the ad click stays attributed. A visitor who just clicked an ad
 * is sent straight to their language (once per browsing session, so choosing another language
 * afterwards is respected); search engines never carry an ad click id, so they are not affected.
 */
export function LanguageSuggest({ lang }: { lang: Lang }) {
  const [target, setTarget] = useState<Lang | null>(null);

  useEffect(() => {
    let closed = false;
    try { closed = sessionStorage.getItem(DISMISS_KEY) === "1"; } catch { /* storage blocked: show it */ }
    const preferred = preferredLanguage();
    if (!preferred || preferred === lang) return;
    let redirected = true;
    try { redirected = sessionStorage.getItem(REDIRECTED_KEY) === "1"; } catch { /* storage blocked: never redirect */ }
    if (!redirected && AD_CLICK.test(window.location.search)) {
      try { sessionStorage.setItem(REDIRECTED_KEY, "1"); } catch { /* ignore */ }
      window.location.replace(`${reveillonHref(preferred)}${window.location.search}`);
      return;
    }
    if (!closed) setTarget(preferred);
  }, [lang]);

  if (!target) return null;
  const c = COPY[target];

  function close() {
    try { sessionStorage.setItem(DISMISS_KEY, "1"); } catch { /* ignore */ }
    setTarget(null);
  }

  return (
    <div lang={target} className="fixed top-24 left-1/2 -translate-x-1/2 z-[55] w-[calc(100vw-2rem)] max-w-md">
      <div className="flex items-center gap-3 rounded-2xl bg-[#0b1430]/95 text-white shadow-2xl ring-1 ring-amber/40 pl-4 pr-2 py-2.5 backdrop-blur">
        <Globe className="w-4 h-4 text-amber shrink-0" />
        <p className="text-sm flex-1 min-w-0">{c.text}</p>
        <a
          href={`${reveillonHref(target)}${window.location.search}`}
          className="shrink-0 rounded-full bg-amber px-3 py-1.5 text-xs font-semibold text-[#1a1209] hover:bg-amber/90"
        >
          {c.action}
        </a>
        <button type="button" onClick={close} aria-label={c.close} className="shrink-0 p-1.5 text-white/60 hover:text-white cursor-pointer">
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
