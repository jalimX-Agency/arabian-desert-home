import { db } from "@/lib/db";
import { Navigation } from "@/components/arabian/Navigation";
import { Footer } from "@/components/arabian/Footer";
import { LesTentesContent } from "@/app/(fr)/les-tentes/LesTentesContent";
import { esAlternates } from "@/lib/seo/hreflang";

export const revalidate = 604800;

const OG_IMAGE = "https://pub-1d9eaf01e84e452a968f82e2aed10777.r2.dev/gallery/hero.png";

export const metadata = {
  title: "Hotel y Jaimas de Lujo en el Desierto de Agafay | Arabian Desert Home",
  description: "Hotel boutique bajo lona en el desierto de Agafay: Tienda Doble desde 170€, Tienda Triple 190€, Tienda Familiar 220€. Desayuno incluido, a 30 km de Marrakech.",
  keywords: [
    "hotel agafay", "hotel desierto agafay", "bivouac de lujo agafay", "jaima glamping marrakech",
    "jaima de lujo desierto agafay", "bivouac de lujo agafay con piscina",
    "campamento de lujo agafay marrakech", "glamping agafay marruecos", "suite jaima desierto marruecos",
  ],
  openGraph: {
    locale: "es_ES",
    title: "Jaimas y Suites de Lujo en el Desierto de Agafay | Arabian Desert Home",
    description: "Duerme bajo las estrellas en nuestras exclusivas suites de jaimas, a 30 km de Marrakech. Desde 170€/noche, desayuno incluido.",
    url: "https://www.arabiandeserthome.ma/es/les-tentes",
    images: [{ url: OG_IMAGE, width: 1344, height: 768, alt: "Jaimas de lujo Arabian Desert Home — Agafay" }],
  },
  twitter: {
    card: "summary_large_image" as const,
    title: "Jaimas y Suites de Lujo | Arabian Desert Home — Agafay",
    description: "Duerme bajo las estrellas en nuestras exclusivas suites de jaimas, a 30 km de Marrakech. Desde 170€/noche.",
    images: [OG_IMAGE],
  },
  alternates: esAlternates("/les-tentes"),
};

export default async function SpanishLesTentesPage() {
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
              url: `https://www.arabiandeserthome.ma/es/les-tentes/${s.slug}`,
              item: {
                "@type": "Product",
                name: s.nameEs || s.name,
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
