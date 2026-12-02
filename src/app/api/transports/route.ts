import { db } from "@/lib/db";

export async function GET() {
  const data = await db.transportOption.findMany({ where: { active: true }, orderBy: { order: "asc" } });
  return Response.json(data, { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120" } });
}
