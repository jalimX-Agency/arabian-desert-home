import { db } from "@/lib/db";

export const revalidate = 604800;
import { Navigation } from "@/components/arabian/Navigation";
import { Footer } from "@/components/arabian/Footer";
import { LesTentesContent } from "./LesTentesContent";
import { frAlternates } from "@/lib/seo/hreflang";

const OG_IMAGE = "https://pub-1d9eaf01e84e452a968f82e2aed10777.r2.dev/gallery/hero.png";

export const metadata = {
  title: "Hôtel & Tentes de Luxe au Désert d'Agafay | Arabian Desert Home",
  description: "Hôtel de charme sous tentes dans le désert d'Agafay : Tente Double à partir de 170 €, Tente Triple 190 €, Tente Familiale 220 €. Petit-déjeuner inclus, à 30 km de Marrakech.",
  keywords: [
    "hôtel agafay", "hôtel désert agafay", "bivouac luxe agafay", "glamping tente marrakech",
    "tente luxe désert agafay", "bivouac luxe agafay avec piscine",
    "luxury desert camp agafay marrakech", "glamping agafay morocco", "suite tente désert maroc",
  ],
  openGraph: {
    locale: "fr_FR",
    title: "Tentes & Suites de Luxe dans le Désert d'Agafay | Arabian Desert Home",
    description: "Dormez sous les étoiles dans nos suites-tentes exclusives à 30 km de Marrakech. À partir de 170 €/nuit, petit-déjeuner inclus.",
    url: "https://www.arabiandeserthome.ma/les-tentes",
    images: [{ url: OG_IMAGE, width: 1344, height: 768, alt: "Tentes de luxe Arabian Desert Home — Agafay" }],
  },
  twitter: {
    card: "summary_large_image" as const,
    title: "Tentes & Suites de Luxe | Arabian Desert Home — Agafay",
    description: "Dormez sous les étoiles dans nos suites-tentes exclusives à 30 km de Marrakech. À partir de 170 €/nuit.",
    images: [OG_IMAGE],
  },
  alternates: frAlternates("/les-tentes"),
};

export default async function LesTentesPage() {
  const suites = await db.suite.findMany({ orderBy: { order: "asc" } });

  return (
    <div className="min-h-screen flex flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "ItemList",
            itemListElement: suites.map((s, i) => ({
              "@type": "ListItem",
              position: i + 1,
              url: `https://www.arabiandeserthome.ma/les-tentes/${s.slug}`,
              item: {
                "@type": "Product",
                name: s.name || s.name,
                image: s.image,
                brand: { "@type": "Brand", name: "Arabian Desert Home" },
                offers: {
                  "@type": "AggregateOffer",
                  priceCurrency: s.currency,
                  lowPrice: s.price,
                  offerCount: 1,
                  availability: "https://schema.org/InStock",
                },
              },
            })),
          }),
        }}
      />
      <Navigation />
      <main className="flex-1">
        <LesTentesContent suites={suites} />
      </main>
      <Footer />
    </div>
  );
}
