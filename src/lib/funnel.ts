/**
 * Anonymous steps of the New Year's Eve booking form, counted like lead actions (no cookie,
 * no identifier) so we can see where visitors stop. Stored as LeadEvent rows of kind "step",
 * the step written after a "#" in the page path.
 */
export const FUNNEL_KIND = "step";

export const FUNNEL_STEPS = ["seen", "2", "3", "4", "5", "sent", "error"] as const;
export type FunnelStep = (typeof FUNNEL_STEPS)[number];

export const FUNNEL_LABEL: Record<FunnelStep, string> = {
  seen: "Formulaire affiché",
  "2": "Étape 2 · personnes",
  "3": "Étape 3 · transfert",
  "4": "Étape 4 · coordonnées",
  "5": "Étape 5 · récapitulatif",
  sent: "Demande envoyée",
  error: "Envoi refusé (erreur)",
};

export function isFunnelStep(value: unknown): value is FunnelStep {
  return typeof value === "string" && (FUNNEL_STEPS as readonly string[]).includes(value);
}
