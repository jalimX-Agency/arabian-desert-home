import { Users } from "lucide-react";
import { groupOnlyLabel } from "@/lib/group-minimum";

/** Shown on an activity that is only sold online to groups (Activity.minAdults > 1). */
export function GroupOnlyBadge({ lang, min, className = "" }: { lang: string; min?: number | null; className?: string }) {
  if (!min || min <= 1) return null;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border border-amber/30 bg-amber/10 px-3 py-1 text-xs text-amber body-editorial ${className}`}>
      <Users className="w-3 h-3 shrink-0" />
      {groupOnlyLabel(lang, min)}
    </span>
  );
}
