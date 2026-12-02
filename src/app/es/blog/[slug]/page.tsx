import { db } from "@/lib/db";
import { notFound } from "next/navigation";
import { Navigation } from "@/components/arabian/Navigation";
import { Footer } from "@/components/arabian/Footer";
import { BlogDetailContent } from "@/app/(fr)/blog/[slug]/BlogDetailContent";
import { esAlternates } from "@/lib/seo/hreflang";
import { blogMetaOverride } from "@/lib/seo/meta-overrides";
import { pickRelatedPosts } from "@/lib/blog-links";

export const revalidate = 604800;

export async function generateStaticParams() {
  const posts = await db.blogPost.findMany({ select: { slug: true } });
  return posts.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await db.blogPost.findUnique({
    where: { slug },
    select: { title: true, titleEs: true, excerpt: true, excerptEs: true, image: true },
  });
  if (!post) return {};
  const title = post.titleEs || post.title;
  const excerpt = post.excerptEs || post.excerpt;
  const image = post.image || "https://pub-1d9eaf01e84e452a968f82e2aed10777.r2.dev/gallery/hero.png";
  // Long editorial headlines are left bare so the <title> stays under ~60 chars;
  // only short ones get the brand suffix appended.
  const metaTitle = title.length <= 30 ? `${title} | Blog de Arabian Desert Home` : title;
  const override = blogMetaOverride(slug, "es");
  return {
    title: override?.title ?? metaTitle,
    description: override?.description ?? (excerpt || title),
    openGraph: {
    locale: "es_ES",
      title,
      description: excerpt || title,
      url: `https://www.arabiandeserthome.ma/es/blog/${slug}`,
      images: [{ url: image, width: 1200, height: 800, alt: title }],
    },
    twitter: { card: "summary_large_image" as const, title, description: excerpt || "", images: [image] },
    alternates: esAlternates(`/blog/${slug}`),
  };
}

export default async function SpanishBlogDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await db.blogPost.findUnique({ where: { slug } });
  if (!post) notFound();

  // Related articles: a ring through the post's category (see pickRelatedPosts)
  // so older posts get linked too, not only the three newest.
  const allPosts = await db.blogPost.findMany({
    select: { id: true, title: true, titleEn: true, titleEs: true, titleIt: true, slug: true, image: true, category: true, createdAt: true },
  });
  const relatedPosts = pickRelatedPosts(allPosts, post);

  const title = post.titleEs || post.title;
  const excerpt = post.excerptEs || post.excerpt;

  const articleSchema = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Article",
    headline: title,
    description: excerpt,
    image: post.image || undefined,
    author: { "@type": "Person", name: post.author || "Arabian Desert Home" },
    publisher: { "@type": "Organization", name: "Arabian Desert Home", url: "https://www.arabiandeserthome.ma" },
    datePublished: post.createdAt,
    dateModified: post.updatedAt,
    url: `https://www.arabiandeserthome.ma/es/blog/${slug}`,
  });

  const breadcrumbSchema = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Inicio", item: "https://www.arabiandeserthome.ma/es" },
      { "@type": "ListItem", position: 2, name: "Blog", item: "https://www.arabiandeserthome.ma/es/blog" },
      { "@type": "ListItem", position: 3, name: title, item: `https://www.arabiandeserthome.ma/es/blog/${slug}` },
    ],
  });

  return (
    <div className="min-h-screen flex flex-col">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: articleSchema }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: breadcrumbSchema }} />
      <Navigation />
      <main className="flex-1">
        <BlogDetailContent post={post} relatedPosts={relatedPosts} />
      </main>
      <Footer />
    </div>
  );
}
