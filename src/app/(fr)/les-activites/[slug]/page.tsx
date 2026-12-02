import { db } from "@/lib/db";
import { notFound } from "next/navigation";
import { Navigation } from "@/components/arabian/Navigation";
import { Footer } from "@/components/arabian/Footer";
import { ActiviteDetailContent } from "./ActiviteDetailContent";
import { frAlternates } from "@/lib/seo/hreflang";
import { padDescription } from "@/lib/seo/description";

export const revalidate = 604800;

export async function generateStaticParams() {
  const activities = await db.activity.findMany({ where: { published: true }, select: { slug: true } });
  return activities.map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const activity = await db.activity.findUnique({ where: { slug, published: true }, select: { name: true, description: true, images: true, price: true } });
  if (!activity) return {};
  const description = padDescription(activity.description, "fr");
  const image = activity.images?.split(",")[0]?.trim() || "https://pub-1d9eaf01e84e452a968f82e2aed10777.r2.dev/gallery/hero.png";
  return {
    title: `${activity.name} | Arabian Desert Home`,
    description,
    keywords: [activity.name, "activités agafay", "activité désert marrakech", "agafay activities morocco"],
    openGraph: {
    locale: "fr_FR",
      title: `${activity.name} | Arabian Desert Home — Désert d'Agafay`,
      description,
      url: `https://www.arabiandeserthome.ma/les-activites/${slug}`,
      images: [{ url: image, width: 1200, height: 800, alt: activity.name }],
    },
    twitter: { card: "summary_large_image" as const, title: activity.name, description, images: [image] },
    alternates: frAlternates(`/les-activites/${slug}`),
  };
}

export default async function ActiviteDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const activity = await db.activity.findUnique({ where: { slug, published: true } });
  if (!activity) notFound();

  const image = activity.images?.split(",")[0]?.trim() || "https://pub-1d9eaf01e84e452a968f82e2aed10777.r2.dev/gallery/hero.png";
  const productSchema = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: activity.name,
    description: activity.description,
    image,
    brand: { "@type": "Brand", name: "Arabian Desert Home" },
    offers: {
      "@type": "Offer",
      url: `https://www.arabiandeserthome.ma/les-activites/${slug}`,
      priceCurrency: "MAD",
      price: activity.price,
      availability: "https://schema.org/InStock",
      seller: { "@type": "Organization", name: "Arabian Desert Home" },
    },
  };

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Accueil", item: "https://www.arabiandeserthome.ma" },
      { "@type": "ListItem", position: 2, name: "Activités", item: "https://www.arabiandeserthome.ma/les-activites" },
      { "@type": "ListItem", position: 3, name: activity.name, item: `https://www.arabiandeserthome.ma/les-activites/${slug}` },
    ],
  };

  return (
    <div className="min-h-screen flex flex-col">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(productSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
      <Navigation />
      <main className="flex-1">
        <ActiviteDetailContent activity={activity} />
      </main>
      <Footer />
    </div>
  );
}
