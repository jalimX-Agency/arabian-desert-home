import { NextRequest } from "next/server";
import { db } from "@/lib/db";

/** Public list for the booking form. The admin passes ?all=1 to also get hidden activities. */
export async function GET(req: NextRequest) {
  const all = req.nextUrl.searchParams.get("all") === "1";
  const data = await db.activity.findMany({
    where: all ? undefined : { published: true },
    orderBy: { order: "asc" },
    include: { seasonalPrices: true, closures: { select: { startDate: true, endDate: true } } },
  });
  // The admin list (?all=1) stays live.
  return Response.json(data, all ? undefined : { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120" } });
}
