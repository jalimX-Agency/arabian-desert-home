import { db } from "@/lib/db";
import { notFound } from "next/navigation";
import { Navigation } from "@/components/arabian/Navigation";
import { Footer } from "@/components/arabian/Footer";
import { TenteDetailContent } from "@/app/(fr)/les-tentes/[slug]/TenteDetailContent";
import { esAlternates } from "@/lib/seo/hreflang";
import { padDescription } from "@/lib/seo/description";

export const revalidate = 604800;

export async function generateStaticParams() {
  const suites = await db.suite.findMany({ select: { slug: true } });
  return suites.map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const suite = await db.suite.findUnique({
    where: { slug },
    select: { name: true, nameEs: true, description: true, descriptionEs: true, images: true, price: true },
  });
  if (!suite) return {};
  const name = suite.nameEs || suite.name;
  const description = padDescription(suite.descriptionEs || suite.description, "es");
  const image = suite.images?.split(",")[0]?.trim() || "https://pub-1d9eaf01e84e452a968f82e2aed10777.r2.dev/gallery/hero.png";
  return {
    title: `${name} — Jaima de Lujo Agafay | Arabian Desert Home`,
    description,
    keywords: [name, "bivouac de lujo agafay", "jaima de lujo desierto marrakech", "glamping agafay marruecos"],
    openGraph: {
    locale: "es_ES",
      title: `${name} | Arabian Desert Home — Desierto de Agafay`,
      description,
      url: `https://www.arabiandeserthome.ma/es/les-tentes/${slug}`,
      images: [{ url: image, width: 1200, height: 800, alt: name }],
    },
    twitter: { card: "summary_large_image" as const, title: name, description, images: [image] },
    alternates: esAlternates(`/les-tentes/${slug}`),
  };
}

export default async function SpanishTenteDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const suite = await db.suite.findUnique({ where: { slug } });
  if (!suite) notFound();

  const name = suite.nameEs || suite.name;
  const description = suite.descriptionEs || suite.description;
  const image = suite.images?.split(",")[0]?.trim() || "https://pub-1d9eaf01e84e452a968f82e2aed10777.r2.dev/gallery/hero.png";
  const productSchema = {
    "@context": "https://schema.org",
    "@type": "Product",
    name,
    description,
    image,
    brand: { "@type": "Brand", name: "Arabian Desert Home" },
    offers: {
      "@type": "AggregateOffer",
      url: `https://www.arabiandeserthome.ma/es/les-tentes/${slug}`,
      priceCurrency: "EUR",
      lowPrice: suite.price,
      offerCount: 1,
      availability: "https://schema.org/InStock",
      seller: { "@type": "Organization", name: "Arabian Desert Home" },
    },
  };

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Inicio", item: "https://www.arabiandeserthome.ma/es" },
      { "@type": "ListItem", position: 2, name: "Alojamiento", item: "https://www.arabiandeserthome.ma/es/les-tentes" },
      { "@type": "ListItem", position: 3, name, item: `https://www.arabiandeserthome.ma/es/les-tentes/${slug}` },
    ],
  };

  return (
    <div className="min-h-screen flex flex-col">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(productSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
      <Navigation />
      <main className="flex-1">
        <TenteDetailContent suite={suite} />
      </main>
      <Footer />
    </div>
  );
}
