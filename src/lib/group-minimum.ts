/** Some activities are only sold online to groups: Activity.minAdults is the fewest adults
 *  a guest can book. The admin is not bound by it. Safe for the browser. */
const LABEL: Record<string, (min: number) => string> = {
  fr: (n) => `Réservé aux groupes · à partir de ${n} adultes`,
  en: (n) => `Groups only · from ${n} adults`,
  es: (n) => `Solo grupos · a partir de ${n} adultos`,
  it: (n) => `Solo gruppi · a partire da ${n} adulti`,
};

export const groupOnlyLabel = (lang: string, min: number) => (LABEL[lang] ?? LABEL.fr)(min);
