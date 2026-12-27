import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-auth";
import { SOIREE_LABEL, reveillonYear } from "@/lib/reveillon";
import { soireeSeatsTaken } from "@/lib/reveillon-offer";
import { getReveillonSettings } from "@/lib/reveillon-settings";

export const dynamic = "force-dynamic";

/** Soirée seats still free for one line: a saved line (?except=id) does not count against itself. */
export async function GET(req: NextRequest) {
  const deny = await requireAdmin();
  if (deny) return deny;
  const year = Number(req.nextUrl.searchParams.get("year")) || reveillonYear();
  const except = req.nextUrl.searchParams.get("except");
  const [{ settings }, taken, own] = await Promise.all([
    getReveillonSettings(year),
    soireeSeatsTaken(year),
    except ? db.booking.findUnique({ where: { id: except }, select: { label: true, status: true, guests: true, children: true } }) : null,
  ]);
  const mine = own?.label === SOIREE_LABEL && own.status !== "cancelled" ? own.guests + own.children : 0;
  return NextResponse.json({ seats: settings.seats, left: settings.seats - taken + mine });
}
