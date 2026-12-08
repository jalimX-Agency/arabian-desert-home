/**
 * A reservation's notes can start with lines written by the site (the guest's consent to the
 * non-refundable advance). The guest edits only their own text; those lines are always kept.
 */
const SYSTEM = "[Réveillon 31/12]";

const isSystem = (line: string) => line.startsWith(SYSTEM);

/** What the guest sees and edits. */
export function guestNotes(text: string | null | undefined): string {
  return (text ?? "").split("\n").filter((l) => !isSystem(l)).join("\n").trim();
}

/** `text` with the system lines found in any earlier copy put back in front. */
export function keepSystemNotes(text: string | null | undefined, ...earlier: (string | null | undefined)[]): string | null {
  const system = [text, ...earlier].flatMap((t) => (t ?? "").split(/\r?\n/)).filter(isSystem);
  return [...new Set(system), guestNotes(text)].filter(Boolean).join("\n") || null;
}
