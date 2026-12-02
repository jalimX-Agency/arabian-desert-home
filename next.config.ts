import type { NextConfig } from "next";

/**
 * Blog posts merged into a stronger post targeting the exact same query
 * (Sep 2026 audit) — e.g. three separate "Marrakech -> Agafay" transport guides
 * were splitting Google's signals. Each old slug 301s to the post that had the
 * most search impressions. The removed rows are archived in
 * prisma/archive/blog-merged-2026-09.json. Posts on a related but distinct
 * angle were kept and given their own snippet in src/lib/seo/meta-overrides.ts.
 */
const MERGED_BLOG_POSTS: Record<string, string> = {
  // Transport
  "aller-au-desert-dagafay-depuis-marrakech-guide-transport": "comment-aller-desert-agafay-depuis-marrakech",
  "comment-aller-au-desert-dagafay-depuis-marrakech": "comment-aller-desert-agafay-depuis-marrakech",
  // Dinner
  "diner-sous-les-etoiles-a-agafay-la-gastronomie-du-glamping-de-luxe": "diner-sous-les-etoiles-la-gastronomie-du-desert-dagafay",
  // Glamping tips
  "7-conseils-essentiels-pour-un-sejour-glamping-reussi-a-agafay": "desert-dagafay-7-conseils-pour-un-sejour-glamping-reussi",
  // Budget
  "desert-dagafay-budget-et-conseils-pour-preparer-son-sejour": "prix-sejour-desert-agafay-guide-complet-budgets",
  // Copies the publisher minted and later deleted — Google still requests them (404s)
  "guide-des-meilleures-activites-a-vivre-dans-le-desert-dagafay-1": "guide-des-meilleures-activites-a-vivre-dans-le-desert-dagafay",
  "une-retraite-bien-etre-au-cur-du-desert-dagafay-marrakech": "une-retraite-bien-etre-au-cur-du-desert-dagafay-marrakech-3",
  "une-retraite-bien-etre-au-cur-du-desert-dagafay-marrakech-1": "une-retraite-bien-etre-au-cur-du-desert-dagafay-marrakech-3",
  "une-retraite-bien-etre-au-cur-du-desert-dagafay-marrakech-2": "une-retraite-bien-etre-au-cur-du-desert-dagafay-marrakech-3",
};

/** Test posts the publisher created and deleted; Google still requests them. */
const DELETED_TEST_POSTS = ["test", "probe"];

const LOCALE_PREFIXES = ["", "/en", "/es", "/it"];

function blogRedirects() {
  return LOCALE_PREFIXES.flatMap((prefix) => [
    ...Object.entries(MERGED_BLOG_POSTS).map(([from, to]) => ({
      source: `${prefix}/blog/${from}`,
      destination: `${prefix}/blog/${to}`,
      permanent: true,
    })),
    ...DELETED_TEST_POSTS.map((slug) => ({
      source: `${prefix}/blog/${slug}`,
      destination: `${prefix}/blog`,
      permanent: true,
    })),
  ]);
}

const nextConfig: NextConfig = {
  output: "standalone",
  // Let Next.js install these as plain node_modules for the serverless
  // function instead of bundling them with webpack — @sparticuz/chromium
  // ships a compressed Chromium binary it resolves at runtime relative to
  // its own package path, which webpack bundling breaks.
  serverExternalPackages: ["@sparticuz/chromium", "puppeteer-core"],
  // Vercel's own file tracer doesn't detect @sparticuz/chromium's brotli
  // binaries under bin/ since they're only referenced dynamically at
  // runtime, not via static import — force them into the function bundle.
  outputFileTracingIncludes: {
    // Every route that renders a PDF (fiche, devis, day plan, confirmations sent after a
    // payment, a discount or a validated advance) needs the binaries, not only this one.
    "/api/admin/**": ["./node_modules/@sparticuz/chromium/bin/**"],
    "/api/devis/**": ["./node_modules/@sparticuz/chromium/bin/**"],
  },
  images: {
    formats: ["image/webp"],
    deviceSizes: [640, 828, 1200, 1920],
    imageSizes: [96, 256, 384],
    minimumCacheTTL: 2_678_400,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "pub-1d9eaf01e84e452a968f82e2aed10777.r2.dev",
      },
    ],
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  allowedDevOrigins: [
    ".space-z.ai",
    "127.0.0.1",
    "localhost",
  ],
  async redirects() {
    // Legacy static suite pages — the suites they referenced (slugs
    // "suite-chorfa"/"suite-familiale"/"suite-junior") don't exist in the
    // database (real slugs are "suite"/"tente-familiale"/"tente-junior"),
    // so these routes rendered a "not found" empty state while returning
    // 200 OK — a soft-404 that actively hurts SEO. Redirect permanently to
    // the real, fully-optimized dynamic detail pages instead.
    return [
      { source: "/suite-chorfa", destination: "/les-tentes/suite", permanent: true },
      { source: "/suite-familiale", destination: "/les-tentes/tente-familiale", permanent: true },
      { source: "/suite-junior", destination: "/les-tentes/tente-junior", permanent: true },
      ...blogRedirects(),
    ];
  },
};

export default nextConfig;
