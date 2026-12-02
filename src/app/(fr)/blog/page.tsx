import { db } from "@/lib/db";
import { Navigation } from "@/components/arabian/Navigation";
import { Footer } from "@/components/arabian/Footer";
import { BlogContent } from "./BlogContent";
import { frAlternates } from "@/lib/seo/hreflang";

const OG_IMAGE = "https://pub-1d9eaf01e84e452a968f82e2aed10777.r2.dev/gallery/hero.png";

export const metadata = {
  title: "Blog | Arabian Desert Home — Désert Agafay, Marrakech",
  description: "Articles et inspirations sur le désert d'Agafay, le glamping de luxe, les activités et les secrets de Marrakech. Découvrez Arabian Desert Home à travers nos récits.",
  keywords: [
    "blog désert agafay", "agafay marrakech voyage", "glamping maroc blog",
    "bivouac luxe agafay", "activités marrakech désert", "séjour désert maroc",
  ],
  openGraph: {
    locale: "fr_FR",
    title: "Blog | Arabian Desert Home — Inspirations Désert Agafay",
    description: "Articles et récits sur le désert d'Agafay, les activités et la vie en bivouac de luxe à 30 min de Marrakech.",
    url: "https://www.arabiandeserthome.ma/blog",
    images: [{ url: OG_IMAGE, width: 1344, height: 768, alt: "Blog Arabian Desert Home — Désert Agafay" }],
  },
  twitter: {
    card: "summary_large_image" as const,
    title: "Blog | Arabian Desert Home",
    description: "Articles et inspirations sur le désert d'Agafay et le glamping de luxe à Marrakech.",
    images: [OG_IMAGE],
  },
  alternates: frAlternates("/blog"),
};

// Admin and the publishing API revalidate on change; this is only a safety net.
export const revalidate = 604800;

export default async function BlogPage() {
  const posts = await db.blogPost.findMany({ orderBy: { createdAt: "desc" }, select: { id: true, title: true, slug: true, excerpt: true, image: true, category: true, author: true, createdAt: true, titleEn: true, excerptEn: true, titleEs: true, excerptEs: true, titleIt: true, excerptIt: true } });

  const itemListSchema = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Blog Arabian Desert Home — Désert Agafay",
    itemListElement: posts.map((p, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: `https://www.arabiandeserthome.ma/blog/${p.slug}`,
      name: p.title,
    })),
  });

  return (
    <div className="min-h-screen flex flex-col">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: itemListSchema }} />
      <Navigation />
      <main className="flex-1">
        <BlogContent posts={posts} />
      </main>
      <Footer />
    </div>
  );
}
