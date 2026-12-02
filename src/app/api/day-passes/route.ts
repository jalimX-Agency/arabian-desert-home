import { db } from "@/lib/db";
export async function GET() {
  const data = await db.dayPass.findMany({ orderBy: { order: "asc" }, include: { seasonalPrices: true, closures: { select: { startDate: true, endDate: true } } } });
  return Response.json(data, { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120" } });
}
