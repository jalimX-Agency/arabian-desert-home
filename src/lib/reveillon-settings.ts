import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { FIRST_REVEILLON_YEAR, SOIREE_PRICE_EUR, SOIREE_SEATS } from "@/lib/reveillon";

/** What the admin controls for one New Year's Eve, from /admin/reveillon. */
export interface ReveillonSettings {
  /** The whole night (soirée and tents) can be booked on the site. */
  onSale: boolean;
  /** Seats for the soirée alone. */
  seats: number;
  /** False stops selling the soirée alone: the site shows it as full. */
  soireeOpen: boolean;
  /** Price of the soirée alone, per adult. */
  priceEur: number;
}

const KEY = "reveillon";
/** 2026 keeps the key it was first saved under. */
const keyOf = (year: number) => (year === FIRST_REVEILLON_YEAR ? KEY : `${KEY}-${year}`);
export const MAX_SOIREE_SEATS = 500;
export const REVEILLON_SALE_TAG = "reveillon-sale";

const DEFAULTS: ReveillonSettings = { onSale: true, seats: SOIREE_SEATS, soireeOpen: true, priceEur: SOIREE_PRICE_EUR };

function clean(input: unknown): ReveillonSettings {
  const src = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const seats = Math.floor(Number(src.seats));
  const price = Math.round(Number(src.priceEur));
  return {
    onSale: src.onSale !== false,
    seats: Number.isFinite(seats) && seats >= 0 && src.seats != null ? Math.min(seats, MAX_SOIREE_SEATS) : SOIREE_SEATS,
    soireeOpen: src.soireeOpen !== false,
    priceEur: price > 0 ? price : SOIREE_PRICE_EUR,
  };
}

async function loadAll(): Promise<Map<number, ReveillonSettings>> {
  const rows = await db.siteSetting.findMany({ where: { key: { startsWith: KEY } } });
  const all = new Map<number, ReveillonSettings>([[FIRST_REVEILLON_YEAR, DEFAULTS]]);
  for (const row of rows) {
    const year = row.key === KEY ? FIRST_REVEILLON_YEAR : Number(row.key.slice(KEY.length + 1));
    if (!Number.isInteger(year)) continue;
    try { all.set(year, clean(JSON.parse(row.value))); } catch { /* unreadable: treated as not set */ }
  }
  return all;
}

/** The settings of one year. A year never saved proposes those of the last one, and is not on sale. */
export async function getReveillonSettings(year: number): Promise<{ settings: ReveillonSettings; saved: boolean }> {
  const all = await loadAll();
  const own = all.get(year);
  if (own) return { settings: own, saved: true };
  const last = Math.max(...[...all.keys()].filter((y) => y < year), FIRST_REVEILLON_YEAR);
  return { settings: { ...all.get(last)!, onSale: false, soireeOpen: true }, saved: false };
}

export async function saveReveillonSettings(year: number, input: ReveillonSettings, tx: Pick<typeof db, "siteSetting"> = db): Promise<void> {
  const key = keyOf(year);
  const value = JSON.stringify(clean(input));
  await tx.siteSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
}

/** Years on sale, for the promotion shown on every public page: cached until the admin changes one. */
export const getReveillonSaleYears = unstable_cache(
  async () => [...(await loadAll())].filter(([, s]) => s.onSale).map(([year]) => year),
  ["reveillon-sale-years"],
  { tags: [REVEILLON_SALE_TAG], revalidate: false },
);
