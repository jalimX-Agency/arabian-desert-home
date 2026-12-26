/** International digits of a typed phone number. Local Moroccan numbers (06…) get 212. */
export function whatsappNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("00")) return digits.slice(2);
  if (digits.startsWith("0") && digits.length === 10) return `212${digits.slice(1)}`;
  return digits;
}

/** wa.me link for a typed phone number, or null without a usable one. */
export function whatsappLink(phone: string | null | undefined): string | null {
  const number = whatsappNumber(phone ?? "");
  return number.length < 8 ? null : `https://wa.me/${number}`;
}
