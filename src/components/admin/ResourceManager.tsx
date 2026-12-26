"use client";

import { useState, useEffect, useCallback, useId } from "react";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, Search, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog } from "./ConfirmDialog";
import { PageHeader } from "./PageHeader";
import { ImageUpload } from "./ImageUpload";
import { MultiImageUpload } from "./MultiImageUpload";
import { TagsInput } from "./TagsInput";

interface Field {
  key: string;
  label: string;
  type?: "text" | "number" | "textarea" | "checkbox" | "select" | "image" | "images" | "tags" | "toggleNumber";
  options?: string[];
  /** Display text for select options (the stored value stays the option itself). */
  optionLabels?: Record<string, string>;
  /** Value a new item starts with, instead of the type's empty value. */
  defaultValue?: unknown;
  required?: boolean;
  folder?: string;
}

interface Tab {
  label: string;
  fieldKeys: string[];
}

type Row = Record<string, unknown>;

interface ResourceManagerProps {
  title: string;
  /** One line under the title. */
  description?: React.ReactNode;
  apiPath: string;
  fields: Field[];
  columns: { key: string; label: string; render?: (val: unknown, row: Record<string, unknown>) => React.ReactNode }[];
  tabs?: Tab[];
  /** Shown inside a page that brings its own title and margins. */
  embedded?: boolean;
}

/** Lists longer than this get a search box. */
const SEARCH_FROM = 8;

const inputClass = "w-full bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-lg px-3 py-2.5 text-base sm:text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 aria-invalid:border-red-500";

const isEmpty = (v: unknown) => v === null || v === undefined || String(v).trim() === "";

/** The name of an item, for buttons and messages. */
const nameOf = (item: Row) => String(item.name ?? item.title ?? item.author ?? item.alt ?? "") || "cet élément";

function FieldInput({ field, id, value, invalid, onChange }: {
  field: Field;
  id: string;
  value: unknown;
  invalid: boolean;
  onChange: (val: unknown) => void;
}) {
  const common = { id, "aria-invalid": invalid || undefined, className: inputClass };

  switch (field.type) {
    case "toggleNumber": {
      const enabled = !isEmpty(value);
      return (
        <div className="flex items-center gap-3">
          <Switch id={id} checked={enabled} onCheckedChange={(on) => onChange(on ? 0 : null)} className="cursor-pointer" />
          {enabled && (
            <input
              type="number"
              inputMode="decimal"
              aria-label={field.label}
              value={String(value ?? "")}
              onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
              className={inputClass}
            />
          )}
        </div>
      );
    }
    case "image":
      return <ImageUpload value={String(value ?? "")} onChange={onChange} folder={field.folder} />;
    case "images":
      return <MultiImageUpload value={String(value ?? "")} onChange={onChange} folder={field.folder} />;
    case "tags":
      return <TagsInput value={String(value ?? "")} onChange={onChange} />;
    case "textarea": {
      // Long texts (articles) get room to be read; short ones stay compact.
      const length = String(value ?? "").length;
      return (
        <textarea
          {...common}
          value={String(value ?? "")}
          onChange={(e) => onChange(e.target.value)}
          rows={length > 1500 ? 16 : length > 300 ? 8 : 4}
          className={`${inputClass} resize-y`}
        />
      );
    }
    case "checkbox":
      return (
        <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
          <Switch id={id} checked={!!value} onCheckedChange={onChange} className="cursor-pointer" />
          {value ? "Oui" : "Non"}
        </div>
      );
    case "select":
      return (
        <select {...common} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)}>
          {field.options?.map((o) => <option key={o} value={o}>{field.optionLabels?.[o] ?? o}</option>)}
        </select>
      );
    default:
      return (
        <input
          {...common}
          type={field.type === "number" ? "number" : "text"}
          inputMode={field.type === "number" ? "decimal" : undefined}
          step={field.type === "number" ? "any" : undefined}
          value={String(value ?? "")}
          onChange={(e) => onChange(field.type === "number" && e.target.value !== "" ? Number(e.target.value) : e.target.value)}
        />
      );
  }
}

export function ResourceManager({ title, description, apiPath, fields, columns, tabs, embedded }: ResourceManagerProps) {
  const uid = useId();
  const [items, setItems] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState<"create" | "edit" | null>(null);
  const [editing, setEditing] = useState<Row | null>(null);
  const [form, setForm] = useState<Row>({});
  const [initial, setInitial] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [invalid, setInvalid] = useState<Set<string>>(new Set());
  const [activeTab, setActiveTab] = useState(0);
  const [confirmClose, setConfirmClose] = useState(false);
  const [deleting, setDeleting] = useState<Row | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(apiPath).catch(() => null);
    if (res?.ok) setItems(await res.json());
    setLoadFailed(!res?.ok);
    setLoading(false);
  }, [apiPath]);

  useEffect(() => { load(); }, [load]);

  function open(mode: "create" | "edit", values: Row, item: Row | null) {
    setForm(values);
    setInitial(JSON.stringify(values));
    setEditing(item);
    setModal(mode);
    setActiveTab(0);
    setError("");
    setInvalid(new Set());
  }

  function openCreate() {
    const defaults: Row = {};
    fields.forEach((f) => {
      defaults[f.key] = f.defaultValue !== undefined ? f.defaultValue
        : f.type === "checkbox" ? false
        : f.type === "toggleNumber" ? null
        // A required number starts empty, so a price of 0 is never published by mistake.
        : f.type === "number" ? (f.required ? "" : 0)
        : f.type === "select" ? f.options?.[0] ?? ""
        : "";
    });
    open("create", defaults, null);
  }

  function requestClose() {
    if (saving) return;
    if (JSON.stringify(form) !== initial) setConfirmClose(true);
    else setModal(null);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const missing = fields.filter((f) => f.required && isEmpty(form[f.key]));
    if (missing.length > 0) {
      setInvalid(new Set(missing.map((f) => f.key)));
      setError(`À remplir : ${missing.map((f) => f.label).join(", ")}.`);
      const tab = tabs?.findIndex((t) => t.fieldKeys.includes(missing[0].key)) ?? -1;
      if (tab >= 0) setActiveTab(tab);
      return;
    }
    setSaving(true);
    setError("");
    const body = { ...form };
    fields.forEach((f) => { if (f.type === "number" && isEmpty(body[f.key])) body[f.key] = 0; });
    const res = await fetch(modal === "edit" ? `${apiPath}/${editing?.id}` : apiPath, {
      method: modal === "edit" ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    if (!res?.ok) {
      setSaving(false);
      const data = await res?.json().catch(() => null);
      setError(data?.error ?? (res ? "L'enregistrement a échoué." : "Erreur réseau : réessayez."));
      return;
    }
    toast.success(modal === "edit" ? "Modifications enregistrées." : "Élément ajouté.");
    // Refresh first: reopening the item at once must not show, and save back, its old values.
    await load();
    setSaving(false);
    setModal(null);
  }

  async function handleDelete(item: Row) {
    const res = await fetch(`${apiPath}/${item.id}`, { method: "DELETE" }).catch(() => null);
    if (res?.ok) toast.success(`« ${nameOf(item)} » supprimé.`);
    else {
      const data = await res?.json().catch(() => null);
      toast.error(data?.error ?? "La suppression a échoué. L'élément est peut-être utilisé par des réservations.");
    }
    await load();
  }

  const q = search.trim().toLowerCase();
  const shown = q
    ? items.filter((it) => columns.some((c) => typeof it[c.key] === "string" && String(it[c.key]).toLowerCase().includes(q)))
    : items;

  const activeFields = tabs ? fields.filter((f) => tabs[activeTab]?.fieldKeys.includes(f.key)) : fields;

  const cell = (col: ResourceManagerProps["columns"][number], item: Row) => {
    if (col.render) return col.render(item[col.key], item);
    const raw = String(item[col.key] ?? "—") || "—";
    return fields.find((f) => f.key === col.key)?.optionLabels?.[raw] ?? raw;
  };
  // On a phone the picture and the name lead, the rest follows as "label: value".
  const imageCol = columns.find((c) => c.key === "image" || c.key === "url");
  const titleCol = columns.find((c) => c !== imageCol)!;
  const otherCols = columns.filter((c) => c !== imageCol && c !== titleCol);

  const actions = (item: Row) => (
    <div className="flex items-center justify-end">
      <button onClick={(e) => { e.stopPropagation(); open("edit", { ...item }, item); }} aria-label={`Modifier ${nameOf(item)}`} title="Modifier" className="flex h-10 w-10 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-900 dark:hover:bg-gray-800 dark:hover:text-gray-100 transition-colors cursor-pointer">
        <Pencil className="w-4 h-4" />
      </button>
      <button onClick={(e) => { e.stopPropagation(); setDeleting(item); }} aria-label={`Supprimer ${nameOf(item)}`} title="Supprimer" className="flex h-10 w-10 items-center justify-center rounded-lg text-gray-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 transition-colors cursor-pointer">
        <Trash2 className="w-4 h-4" />
      </button>
    </div>
  );

  const box = "bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl";

  return (
    <div className={embedded ? "space-y-6" : "p-4 sm:p-6 lg:p-8 space-y-6"}>
      <PageHeader section={embedded} title={title} description={description}>
        <Button onClick={openCreate} className="cursor-pointer"><Plus className="w-4 h-4" /> Ajouter</Button>
      </PageHeader>

      {items.length > SEARCH_FROM && (
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher"
              aria-label={`Rechercher dans ${title}`}
              className="h-10 w-full rounded-lg border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 pl-9 pr-3 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
          <span className="text-sm text-gray-500" aria-live="polite">{shown.length} sur {items.length}</span>
        </div>
      )}

      {loading ? (
        <div className={`${box} divide-y divide-gray-100 dark:divide-gray-800`} role="status" aria-label="Chargement">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 px-5 py-4">
              <div className="h-10 w-14 rounded-lg bg-gray-200 dark:bg-gray-800 animate-pulse" />
              <div className="h-4 w-1/3 rounded bg-gray-200 dark:bg-gray-800 animate-pulse" />
            </div>
          ))}
        </div>
      ) : shown.length === 0 ? (
        <div className={`${box} flex flex-col items-center gap-3 px-6 py-14 text-center text-sm text-gray-600 dark:text-gray-400`}>
          {loadFailed ? (
            <><p>Le chargement a échoué.</p><Button variant="outline" size="sm" onClick={() => { setLoading(true); load(); }} className="cursor-pointer">Réessayer</Button></>
          ) : q ? (
            <><p>Aucun résultat pour « {search} ».</p><Button variant="outline" size="sm" onClick={() => setSearch("")} className="cursor-pointer">Effacer la recherche</Button></>
          ) : (
            <><p>Rien ici pour le moment.</p><Button size="sm" onClick={openCreate} className="cursor-pointer"><Plus className="w-4 h-4" /> Ajouter le premier</Button></>
          )}
        </div>
      ) : (
        <>
          <ul className={`${box} divide-y divide-gray-100 dark:divide-gray-800 md:hidden`}>
            {shown.map((item) => (
              <li key={String(item.id)} className="flex items-center gap-3 py-3 pl-4 pr-1">
                {imageCol && <div className="shrink-0">{cell(imageCol, item)}</div>}
                <button onClick={() => open("edit", { ...item }, item)} className="min-w-0 flex-1 text-left cursor-pointer">
                  <span className="block text-sm font-medium text-gray-900 dark:text-gray-100">{cell(titleCol, item)}</span>
                  <span className="mt-0.5 block text-xs text-gray-500 dark:text-gray-400 line-clamp-2">
                    {otherCols.filter((c) => cell(c, item) !== "—").map((c, i) => <span key={c.key}>{i > 0 && " · "}{c.label} : {cell(c, item)}</span>)}
                  </span>
                </button>
                {actions(item)}
              </li>
            ))}
          </ul>

          <div className={`${box} hidden overflow-x-auto md:block`}>
            <table className="w-full min-w-[46rem] text-sm">
              <thead>
                <tr className="border-b border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/50 text-left text-xs text-gray-500 dark:text-gray-400">
                  {columns.map((col) => <th key={col.key} className="px-5 py-3 font-medium">{col.label}</th>)}
                  <th className="px-5 py-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((item) => (
                  <tr key={String(item.id)} onClick={() => open("edit", { ...item }, item)} className="border-b border-gray-100 last:border-0 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors cursor-pointer">
                    {columns.map((col) => (
                      <td key={col.key} className={`px-5 py-3 ${col === titleCol ? "font-medium text-gray-900 dark:text-gray-100" : "text-gray-600 dark:text-gray-400"}`}>{cell(col, item)}</td>
                    ))}
                    <td className="px-3 py-3">{actions(item)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <Dialog open={modal !== null} onOpenChange={(o) => !o && requestClose()}>
        <DialogContent className="flex max-h-[92dvh] flex-col gap-0 p-0 sm:max-w-2xl">
          <DialogHeader className="border-b border-gray-200 dark:border-gray-800 px-6 py-4 pr-12 text-left">
            <DialogTitle className="truncate leading-normal">{modal === "edit" && editing ? nameOf(editing) : `Ajouter — ${title}`}</DialogTitle>
            <DialogDescription className="sr-only">Formulaire {title}</DialogDescription>
          </DialogHeader>

          {tabs && (
            <div role="tablist" className="flex shrink-0 overflow-x-auto border-b border-gray-200 dark:border-gray-800 px-3">
              {tabs.map((tab, i) => (
                <button
                  key={tab.label}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === i}
                  onClick={() => setActiveTab(i)}
                  className={`min-h-11 shrink-0 whitespace-nowrap border-b-2 px-3 text-sm transition-colors cursor-pointer ${
                    activeTab === i
                      ? "border-primary font-medium text-gray-900 dark:text-gray-100"
                      : "border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                  }`}
                >
                  {tab.label}
                  {tab.fieldKeys.some((k) => invalid.has(k)) && <span className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-red-500 align-middle" aria-label="à compléter" />}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={handleSave} noValidate className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
              {activeFields.map((field) => {
                const id = `${uid}-${field.key}`;
                const bad = invalid.has(field.key);
                return (
                  <div key={field.key}>
                    <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                      {field.label}{field.required && <span className="text-red-600"> *</span>}
                    </label>
                    <FieldInput
                      field={field}
                      id={id}
                      value={form[field.key]}
                      invalid={bad}
                      onChange={(val) => {
                        setForm((f) => ({ ...f, [field.key]: val }));
                        if (bad) setInvalid((prev) => { const next = new Set(prev); next.delete(field.key); return next; });
                      }}
                    />
                    {bad && <p className="mt-1 text-xs text-red-600 dark:text-red-400">Ce champ est obligatoire.</p>}
                  </div>
                );
              })}
            </div>
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-gray-200 dark:border-gray-800 px-6 py-4">
              {error && <p role="alert" className="mr-auto text-sm text-red-600 dark:text-red-400">{error}</p>}
              <Button type="button" variant="outline" onClick={requestClose} className="cursor-pointer">Annuler</Button>
              <Button type="submit" disabled={saving} className="cursor-pointer">
                {saving && <Loader2 className="h-4 w-4 animate-spin" />} Enregistrer
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmClose}
        onOpenChange={setConfirmClose}
        title="Quitter sans enregistrer ?"
        description="Vos modifications seront perdues."
        confirmLabel="Quitter sans enregistrer"
        cancelLabel="Continuer"
        destructive
        onConfirm={() => setModal(null)}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={deleting ? `Supprimer « ${nameOf(deleting)} » ?` : ""}
        description="L'élément disparaît du site. Cette action est définitive."
        confirmLabel="Supprimer"
        destructive
        onConfirm={() => deleting && void handleDelete(deleting)}
      />
    </div>
  );
}
