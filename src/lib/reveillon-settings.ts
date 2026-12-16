import { db } from "@/lib/db";
import { SOIREE_SEATS } from "@/lib/reveillon";

/** What the admin controls for New Year's Eve, from /admin/reveillon. */
export interface ReveillonSettings {
  /** Seats for the soirée alone. */
  seats: number;
  /** False stops selling the soirée: the site shows it as full. */
  soireeOpen: boolean;
}

const KEY = "reveillon";
export const MAX_SOIREE_SEATS = 500;

function clean(input: unknown): ReveillonSettings {
  const src = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const seats = Math.floor(Number(src.seats));
  return {
    seats: Number.isFinite(seats) && seats >= 0 ? Math.min(seats, MAX_SOIREE_SEATS) : SOIREE_SEATS,
    soireeOpen: src.soireeOpen !== false,
  };
}

export async function getReveillonSettings(): Promise<ReveillonSettings> {
  const row = await db.siteSetting.findUnique({ where: { key: KEY } });
  if (!row) return clean(null);
  try {
    return clean(JSON.parse(row.value));
  } catch {
    return clean(null);
  }
}

export async function saveReveillonSettings(input: unknown): Promise<ReveillonSettings> {
  const settings = clean(input);
  const value = JSON.stringify(settings);
  await db.siteSetting.upsert({ where: { key: KEY }, create: { key: KEY, value }, update: { value } });
  return settings;
}
