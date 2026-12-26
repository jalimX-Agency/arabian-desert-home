/** Typing checks for the camp's bank details. They warn, never block: a foreign account has its own format. */

const compact = (v: string) => v.replace(/[\s.-]/g, "").toUpperCase();

function ibanIsValid(iban: string): boolean {
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  let rest = 0;
  for (const c of iban.slice(4) + iban.slice(0, 4)) {
    for (const d of String(parseInt(c, 36))) rest = (rest * 10 + Number(d)) % 97;
  }
  return rest === 1;
}

/** What looks wrong in each field, in plain words; an empty field is not an error. */
export function bankWarnings(b: { iban: string; rib: string; swift: string }): { iban?: string; rib?: string; swift?: string } {
  const iban = compact(b.iban), rib = compact(b.rib), swift = compact(b.swift);
  const out: ReturnType<typeof bankWarnings> = {};
  if (rib && !/^\d{24}$/.test(rib)) out.rib = `Un RIB marocain compte 24 chiffres ; ici ${rib.length} caractères.`;
  if (iban && !ibanIsValid(iban)) out.iban = "Cet IBAN semble incorrect : vérifiez chaque chiffre.";
  else if (iban.startsWith("MA") && rib && !out.rib && iban.slice(4) !== rib) out.iban = "L'IBAN et le RIB ne désignent pas le même compte.";
  if (swift && !/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(swift)) out.swift = "Un code SWIFT compte 8 ou 11 caractères.";
  return out;
}
