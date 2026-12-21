import { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { isLeadKind, isLeadSource } from "@/lib/lead-source";
import { createRateCap } from "@/lib/rate-cap";
import { createEventBuffer } from "@/lib/event-buffer";
import { FUNNEL_KIND, isFunnelStep } from "@/lib/funnel";
import { countryFromHeader, deviceFromUserAgent } from "@/lib/visit";

export const dynamic = "force-dynamic";

const allow = createRateCap(120);
const buffer = createEventBuffer<Prisma.LeadEventCreateManyInput>((data) => db.leadEvent.createMany({ data }), {
  maxAgeMs: 15 * 60_000,
  maxItems: 30,
});

/**
 * Anonymous count of a lead action (WhatsApp tap, phone tap) or of a booking-form step. Stores the kind, the
 * source, the page path and the language: no cookie, no IP, no user agent, nothing that
 * identifies a visitor. Public by design; bounded input and a global rate cap keep it
 * from being used to flood the table.
 */
export async function POST(request: NextRequest) {
  let body: { kind?: unknown; source?: unknown; page?: unknown; lang?: unknown; step?: unknown };
  try {
    body = await request.json();
  } catch {
    return new Response(null, { status: 400 });
  }
  const isStep = body.kind === FUNNEL_KIND && isFunnelStep(body.step);
  if ((!isStep && !isLeadKind(body.kind)) || !isLeadSource(body.source)) return new Response(null, { status: 400 });
  // Only the form is recorded server-side, when the request is created.
  if (body.kind === "form") return new Response(null, { status: 400 });

  const path = typeof body.page === "string" ? body.page.split(/[?#]/)[0].slice(0, 100) : "";
  const page = isStep ? `${path}#${body.step}` : path;
  const lang = typeof body.lang === "string" && ["fr", "en", "es", "it"].includes(body.lang) ? body.lang : "fr";

  if (!allow()) return new Response(null, { status: 429 });

  await buffer({
    kind: isStep ? FUNNEL_KIND : (body.kind as string),
    source: body.source,
    page,
    lang,
    country: countryFromHeader(request.headers.get("x-vercel-ip-country")),
    device: deviceFromUserAgent(request.headers.get("user-agent")),
  });
  return new Response(null, { status: 204 });
}
